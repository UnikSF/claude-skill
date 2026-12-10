#!/usr/bin/env python3
"""Création des 200 personas d'une session /produit.

Trois commandes :

  quotas     génère les fiches de cadrage (quotas de diversité) des générateurs
             py personas.py quotas --cible .produit/cible.json --graine 42 \
                                   --sortie .produit/personas-quotas
             py personas.py quotas --completer --sortie .produit/personas-quotas
             (complément : régénère exactement les fiches que la dernière fusion
             a rejetées ou n'a pas reçues, dans de nouveaux fichiers quotas-Gxx.json ;
             ne touche ni aux autres fichiers ni à resume.json)
  fusionner  assemble les fichiers des générateurs (lus un par un, blocs ```json
             tolérés), contrôle chaque persona comme `valider`, renumérote P001..P200,
             écarte les doublons, les fiches invalides et celles qui ne respectent
             pas leurs quotas, puis écrit <quotas>/a-completer.json
             py personas.py fusionner --entrees .produit/personas-brut \
                                      --quotas .produit/personas-quotas \
                                      --sortie .produit/personas.json
  valider    contrôle le schéma, affiche la répartition, échoue si un quota
             de diversité n'est pas tenu
             py personas.py valider --personas .produit/personas.json

Les générateurs ne reçoivent que la description de la cible et leurs fiches de
cadrage : jamais le produit, son auteur ni la note visée.

Fichier de cible (JSON, tout est facultatif sauf "description") :
    {
      "description": "Parents de jeunes enfants, urbains, achetant en ligne",
      "age_min": 25, "age_max": 50,
      "age_tranches": {"25-34": 0.4, "35-50": 0.6},
      "genre": {"femme": 0.6, "homme": 0.4},
      "pays": {"France": 0.9, "Belgique": 0.1},
      "ville_type": {...}, "revenu": {...}, "aisance_numerique": {...},
      "temperament": {...}, "attitude_achat": {...}
    }
Les poids sont relatifs (pas besoin de sommer à 1). Sans poids, la répartition
par défaut est proche d'une population francophone adulte.
"""

import argparse
import glob
import json
import math
import os
import random
import re
import sys
import unicodedata

N_TOTAL = 200
N_GENERATEURS = 10

CHAMPS = [
    "id", "prenom", "age", "genre", "pays", "region", "ville_type", "metier",
    "revenu", "foyer", "aisance_numerique", "appareils", "centres_interet",
    "valeurs", "frustrations", "attitude_achat", "temperament", "langue",
    "accessibilite", "contexte",
]
CHAMPS_TEXTE = ["prenom", "pays", "region", "metier", "foyer", "langue", "contexte"]
CHAMPS_LISTE = ["appareils", "centres_interet", "valeurs", "frustrations"]

ENUMS = {
    "genre": ["femme", "homme", "non binaire"],
    "ville_type": ["grande ville", "ville moyenne", "rural"],
    "revenu": ["faible", "moyen", "élevé"],
    "aisance_numerique": ["faible", "moyenne", "forte"],
    "attitude_achat": ["économe", "impulsif", "sceptique", "fidèle", "comparateur", "exigeant"],
    "temperament": ["bavard", "laconique", "critique", "bienveillant", "méfiant", "pressé"],
}

POIDS_DEFAUT = {
    "age_tranches": {"18-24": 0.14, "25-34": 0.20, "35-44": 0.20, "45-54": 0.17,
                     "55-64": 0.15, "65-80": 0.14},
    "genre": {"femme": 0.49, "homme": 0.49, "non binaire": 0.02},
    "pays": {"France": 0.80, "Belgique": 0.05, "Suisse": 0.04, "Canada": 0.04,
             "Sénégal": 0.03, "Maroc": 0.02, "Côte d'Ivoire": 0.02},
    "ville_type": {"grande ville": 0.40, "ville moyenne": 0.35, "rural": 0.25},
    "revenu": {"faible": 0.25, "moyen": 0.50, "élevé": 0.25},
    "aisance_numerique": {"faible": 0.25, "moyenne": 0.40, "forte": 0.35},
    "temperament": {"bavard": 0.20, "laconique": 0.17, "critique": 0.10,
                    "bienveillant": 0.28, "méfiant": 0.10, "pressé": 0.15},
    "attitude_achat": {"économe": 0.22, "impulsif": 0.22, "sceptique": 0.08,
                       "fidèle": 0.18, "comparateur": 0.22, "exigeant": 0.08},
}

BESOINS_ACCESSIBILITE = [
    "daltonisme", "dyslexie", "malvoyance (grossissement nécessaire)", "mobilité réduite",
    "tremblements des mains", "malentendance", "fatigue visuelle", "TDAH",
    "autisme (besoin de repères stables)", "peu à l'aise avec la lecture à l'écran",
]

# Quotas de diversité contrôlés par `valider`
PART_CRITIQUES_MIN = 0.30   # critique ou méfiant (tempérament), sceptique ou exigeant (attitude)
PART_CRITIQUES_VISEE = 0.33
PART_ACCESSIBILITE_MIN = 0.08
PART_ACCESSIBILITE_MAX = 0.14
PART_ACCESSIBILITE_VISEE = 0.10
PART_PRENOM_MAX = 0.05      # un même prénom : 5 % au plus

TEMPERAMENTS_CRITIQUES = ("critique", "méfiant")
ATTITUDES_CRITIQUES = ("sceptique", "exigeant")


# --------------------------------------------------------------------------
# Outils
# --------------------------------------------------------------------------

def normaliser(texte):
    t = unicodedata.normalize("NFD", str(texte).lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn").strip()


def est_critique(persona):
    """Persona critique, méfiant, sceptique ou exigeant."""
    return (persona.get("temperament") in TEMPERAMENTS_CRITIQUES
            or persona.get("attitude_achat") in ATTITUDES_CRITIQUES)


def repartir(poids, n, rng):
    """Liste de n clés mélangées, effectifs par plus grands restes (exacts)."""
    cles = list(poids)
    total = float(sum(poids.values()))
    if n < 0 or total <= 0 or any(v < 0 for v in poids.values()):
        raise ValueError("poids invalides : %r" % (poids,))
    exact = {k: poids[k] / total * n for k in cles}
    base = {k: int(math.floor(exact[k])) for k in cles}
    reste = n - sum(base.values())
    ordre = sorted(cles, key=lambda k: (-(exact[k] - base[k]), cles.index(k)))
    for k in ordre[:reste]:
        base[k] += 1
    liste = [k for k in cles for _ in range(base[k])]
    rng.shuffle(liste)
    return liste


def tranches_age(cible):
    """Poids des tranches d'âge, restreints par age_min / age_max si présents."""
    poids = dict(cible.get("age_tranches") or POIDS_DEFAUT["age_tranches"])
    age_min = cible.get("age_min")
    age_max = cible.get("age_max")
    resultat = {}
    for nom, w in poids.items():
        m = re.fullmatch(r"(\d+)-(\d+)", nom)
        if not m:
            raise ValueError("tranche d'âge invalide : %r (attendu '25-34')" % nom)
        bas, haut = int(m.group(1)), int(m.group(2))
        if age_min is not None:
            bas = max(bas, age_min)
        if age_max is not None:
            haut = min(haut, age_max)
        if haut < bas:
            continue
        largeur = haut - bas + 1
        original = int(m.group(2)) - int(m.group(1)) + 1
        resultat[(bas, haut)] = w * largeur / original
    if not resultat:
        raise ValueError("aucune tranche d'âge compatible avec age_min / age_max")
    return resultat


def poids_dimension(cible, nom):
    poids = cible.get(nom) or POIDS_DEFAUT[nom]
    if nom in ENUMS:
        inconnus = [k for k in poids if k not in ENUMS[nom]]
        if inconnus:
            raise ValueError("valeurs inconnues pour %s : %s (permises : %s)" % (
                nom, inconnus, ENUMS[nom]))
    return poids


# --------------------------------------------------------------------------
# quotas
# --------------------------------------------------------------------------

def construire_fiches(cible, n=N_TOTAL, graine=0):
    """n fiches de cadrage dont chaque dimension suit exactement la répartition visée."""
    rng = random.Random(graine)
    colonnes = {}
    ages = tranches_age(cible)
    cles_ages = list(ages)
    colonnes["age_tranche"] = [list(t) for t in repartir({k: ages[k] for k in cles_ages}, n, rng)]
    for nom in ("genre", "pays", "ville_type", "revenu", "aisance_numerique",
                "temperament", "attitude_achat"):
        colonnes[nom] = repartir(poids_dimension(cible, nom), n, rng)
    fiches = [{nom: colonnes[nom][i] for nom in colonnes} for i in range(n)]

    # Part minimale de profils critiques (le plancher contrôlé est 30 %)
    cible_critiques = int(math.ceil(PART_CRITIQUES_VISEE * n))
    manquants = cible_critiques - sum(1 for f in fiches if est_critique(f))
    candidats = [f for f in fiches if not est_critique(f)]
    rng.shuffle(candidats)
    for i, f in enumerate(candidats[:max(0, manquants)]):
        f["temperament"] = TEMPERAMENTS_CRITIQUES[i % 2]

    # Accessibilité : environ 10 %, besoins variés
    nb_acc = int(round(PART_ACCESSIBILITE_VISEE * n))
    indices = list(range(n))
    rng.shuffle(indices)
    besoins = list(BESOINS_ACCESSIBILITE)
    rng.shuffle(besoins)
    for rang, i in enumerate(indices[:nb_acc]):
        fiches[i]["accessibilite"] = besoins[rang % len(besoins)]
    for f in fiches:
        f.setdefault("accessibilite", "")
    return fiches


def repartir_en_generateurs(fiches, nb_generateurs=N_GENERATEURS, premier=1):
    """Découpe les fiches en lots contigus (déjà mélangées) : dict id_générateur -> fiches."""
    n = len(fiches)
    base, reste = divmod(n, nb_generateurs)
    lots, debut = {}, 0
    for g in range(nb_generateurs):
        taille = base + (1 if g < reste else 0)
        gid = "G%02d" % (premier + g)
        lot = []
        for k, f in enumerate(fiches[debut:debut + taille], start=1):
            fiche = dict(f)
            fiche["id_provisoire"] = "%s-%02d" % (gid, k)
            lot.append(fiche)
        lots[gid] = lot
        debut += taille
    return lots


def resume_fiches(fiches):
    resume = {}
    for nom in ("genre", "pays", "ville_type", "revenu", "aisance_numerique",
                "temperament", "attitude_achat"):
        compte = {}
        for f in fiches:
            compte[f[nom]] = compte.get(f[nom], 0) + 1
        resume[nom] = compte
    resume["critiques"] = sum(1 for f in fiches if est_critique(f))
    resume["accessibilite"] = sum(1 for f in fiches if f["accessibilite"])
    return resume


def cmd_completer(args):
    """Régénère exactement les fiches listées par la dernière fusion (a-completer.json)."""
    try:
        with open(os.path.join(args.sortie, "a-completer.json"), encoding="utf-8") as f:
            ids = json.load(f)["ids"]
        fiches = _charger_fiches(args.sortie)
    except (OSError, ValueError, KeyError) as e:
        print("Erreur : %s (lance d'abord `fusionner --quotas %s`)" % (e, args.sortie), file=sys.stderr)
        return 2
    if not ids:
        print("Rien à compléter : toutes les fiches sont retenues.")
        return 0
    inconnues = [i for i in ids if i not in fiches]
    if inconnues:
        print("Erreur : fiches introuvables dans %s : %s" % (args.sortie, inconnues), file=sys.stderr)
        return 2
    existants = []
    for c in glob.glob(os.path.join(args.sortie, "quotas-G*.json")):
        m = re.fullmatch(r"quotas-G(\d+)\.json", os.path.basename(c))
        if m:
            existants.append(int(m.group(1)))
    premier = args.premier_generateur or (max(existants) + 1 if existants else 1)
    description = ""
    for c in sorted(glob.glob(os.path.join(args.sortie, "quotas-G*.json"))):
        with open(c, encoding="utf-8") as f:
            description = json.load(f).get("description_cible", "")
        break
    lots = [ids[i:i + 20] for i in range(0, len(ids), 20)]
    for k, lot in enumerate(lots):
        gid = "G%02d" % (premier + k)
        contenu = {
            "generateur": gid,
            "complement": True,
            "description_cible": description,
            "fiches": [fiches[i] for i in lot],
        }
        with open(os.path.join(args.sortie, "quotas-%s.json" % gid), "w", encoding="utf-8") as f:
            json.dump(contenu, f, ensure_ascii=False, indent=2)
            f.write("\n")
    print("%d fiches à régénérer (mêmes fiches, mêmes id) : générateurs %s à G%02d dans %s" % (
        len(ids), "G%02d" % premier, premier + len(lots) - 1, args.sortie))
    return 0


def cmd_quotas(args):
    if args.completer:
        return cmd_completer(args)
    if not args.cible or args.graine is None:
        print("Erreur : --cible et --graine sont obligatoires (sauf avec --completer).", file=sys.stderr)
        return 2
    with open(args.cible, encoding="utf-8") as f:
        cible = json.load(f)
    if not str(cible.get("description", "")).strip():
        print("Erreur : le fichier de cible doit avoir une \"description\".", file=sys.stderr)
        return 2
    fiches = construire_fiches(cible, args.total, args.graine)
    lots = repartir_en_generateurs(fiches, args.generateurs, args.premier_generateur or 1)
    os.makedirs(args.sortie, exist_ok=True)
    for gid, lot in lots.items():
        contenu = {
            "generateur": gid,
            "graine": args.graine,
            "description_cible": cible["description"],
            "fiches": lot,
        }
        with open(os.path.join(args.sortie, "quotas-%s.json" % gid), "w", encoding="utf-8") as f:
            json.dump(contenu, f, ensure_ascii=False, indent=2)
            f.write("\n")
    resume = resume_fiches(fiches)
    resume["graine"] = args.graine
    resume["total"] = len(fiches)
    with open(os.path.join(args.sortie, "resume.json"), "w", encoding="utf-8") as f:
        json.dump(resume, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("%d fiches de cadrage pour %d générateurs (%s à %s), graine %d -> %s" % (
        len(fiches), len(lots), next(iter(lots)), list(lots)[-1], args.graine, args.sortie))
    print("Profils critiques : %d, accessibilité : %d" % (resume["critiques"], resume["accessibilite"]))
    return 0


# --------------------------------------------------------------------------
# fusionner
# --------------------------------------------------------------------------

def _tokens(persona):
    texte = normaliser(" ".join([str(persona.get("metier", "")), str(persona.get("contexte", ""))]))
    return {t for t in re.findall(r"[a-z0-9]+", texte) if len(t) >= 4}


def trop_proches(a, b, seuil_jaccard=0.7):
    """Deux personas trop proches : même prénom, genre, pays et âge à 3 ans, ou
    profil (métier et contexte) presque identique."""
    if (normaliser(a.get("prenom", "")) == normaliser(b.get("prenom", ""))
            and a.get("genre") == b.get("genre") and a.get("pays") == b.get("pays")
            and isinstance(a.get("age"), int) and isinstance(b.get("age"), int)
            and abs(a["age"] - b["age"]) <= 3):
        return True
    ta, tb = _tokens(a), _tokens(b)
    if ta and tb and len(ta & tb) / float(len(ta | tb)) >= seuil_jaccard:
        return True
    return False


def ecarts_fiche(persona, fiche):
    """Liste des champs imposés par la fiche que le persona ne respecte pas."""
    ecarts = []
    for nom in ("genre", "pays", "ville_type", "revenu", "aisance_numerique",
                "temperament", "attitude_achat"):
        if persona.get(nom) != fiche.get(nom):
            ecarts.append("%s=%r au lieu de %r" % (nom, persona.get(nom), fiche.get(nom)))
    bas, haut = fiche["age_tranche"]
    age = persona.get("age")
    if not isinstance(age, int) or not bas <= age <= haut:
        ecarts.append("age=%r hors de %d-%d" % (age, bas, haut))
    acc = persona.get("accessibilite", "")
    if bool(str(acc).strip()) != bool(fiche.get("accessibilite")):
        ecarts.append("accessibilite=%r (fiche : %r)" % (acc, fiche.get("accessibilite")))
    return ecarts


def fusionner_listes(listes, n=N_TOTAL, fiches_par_id=None):
    """Assemble des listes de personas (ordre = ordre des listes).

    - ignore les éléments qui ne sont pas des objets (avertissement) ;
    - retire `id_provisoire` et `age_tranche` (champs de la fiche recopiés par erreur) ;
    - écarte les personas qui ne passent pas le contrôle de schéma de `valider`
      (champs manquants ou inconnus, types, énumérations) : ils comptent pour le complément ;
    - écarte ceux dont l'id provisoire n'a pas de fiche ou qui ne respectent pas leur
      fiche (si fiches_par_id est fourni), et les ids déjà retenus ;
    - écarte les doublons (trop proches d'un persona déjà retenu) ;
    - garde les n premiers et les renumérote P001..Pnnn.
    Retourne (personas, rapport) ; rapport["manquants"] = n - retenus ;
    rapport["ids_retenus"] = ids d'origine des personas gardés.
    """
    retenus, rejets, avertissements, ids_vus = [], [], [], set()
    for liste in listes:
        for rang, p in enumerate(liste, start=1):
            if not isinstance(p, dict):
                avertissements.append("élément n°%d ignoré : ce n'est pas un objet (%s)" % (
                    rang, type(p).__name__))
                continue
            p = {k: v for k, v in p.items() if k not in ("id_provisoire", "age_tranche")}
            pid = p.get("id", "?")
            erreurs = erreurs_persona(p, pid, controler_id=False)
            if erreurs:
                rejets.append((pid, "schéma invalide : " + " ; ".join(erreurs)))
                continue
            if fiches_par_id is not None:
                fiche = fiches_par_id.get(pid)
                if fiche is None:
                    rejets.append((pid, "aucune fiche de cadrage pour cet id"))
                    continue
                ecarts = ecarts_fiche(p, fiche)
                if ecarts:
                    rejets.append((pid, "quota non respecté : " + "; ".join(ecarts)))
                    continue
            if pid in ids_vus:
                rejets.append((pid, "id déjà retenu"))
                continue
            proche = next((q for q in retenus if trop_proches(p, q)), None)
            if proche is not None:
                rejets.append((pid, "trop proche de %s" % proche.get("id", "?")))
                continue
            retenus.append(p)
            ids_vus.add(pid)
    en_trop = retenus[n:]
    retenus = retenus[:n]
    personas = []
    for i, p in enumerate(retenus, start=1):
        copie = {"id": "P%03d" % i}
        copie.update({k: v for k, v in p.items() if k != "id"})
        personas.append(copie)
    rapport = {
        "retenus": len(personas),
        "rejets": rejets,
        "avertissements": avertissements,
        "en_trop": len(en_trop),
        "manquants": max(0, n - len(personas)),
        "ids_retenus": [p.get("id", "?") for p in retenus],
    }
    return personas, rapport


def _fichiers(entrees):
    fichiers = []
    for e in entrees:
        if os.path.isdir(e):
            fichiers.extend(sorted(glob.glob(os.path.join(e, "*.json"))))
        else:
            trouves = sorted(glob.glob(e))
            fichiers.extend(trouves if trouves else [e])
    return fichiers


def _lire_liste(chemin):
    with open(chemin, encoding="utf-8") as f:
        data = json.load(f)
    if isinstance(data, dict):
        data = data.get("personas", [])
    if not isinstance(data, list):
        raise ValueError("%s : une liste de personas est attendue" % chemin)
    return data


def _lire_liste_tolerante(chemin):
    """Lit un fichier de générateur : JSON simple, ou JSON dans un bloc ```json.

    Lève ValueError (avec le nom du fichier) s'il est illisible.
    """
    nom = os.path.basename(chemin)
    gen = re.match(r"(G\d+)", nom)
    conseil = "relance ce générateur%s pour qu'il réécrive son fichier" % (
        " (%s)" % gen.group(1) if gen else "")
    try:
        with open(chemin, encoding="utf-8-sig") as f:
            texte = f.read()
    except (OSError, UnicodeDecodeError) as e:
        raise ValueError("fichier rejeté %s : illisible (%s) ; %s" % (chemin, e, conseil))
    candidats = [texte.strip()]
    bloc = re.search(r"```[A-Za-z]*[ \t]*\r?\n(.*?)```", texte, re.S)
    if bloc:
        candidats.append(bloc.group(1).strip())
    data, derniere = None, None
    for c in candidats:
        try:
            data = json.loads(c)
            break
        except ValueError as e:
            derniere = e
    else:
        raise ValueError("fichier rejeté %s : JSON invalide (%s) ; %s" % (chemin, derniere, conseil))
    if isinstance(data, dict):
        data = data.get("personas", [])
    if not isinstance(data, list):
        raise ValueError("fichier rejeté %s : une liste de personas est attendue ; %s" % (chemin, conseil))
    return data


def _commande_complement(quotas):
    return '<py> "%s" quotas --completer --sortie "%s"' % (os.path.abspath(__file__), quotas)


def _charger_fiches(dossier):
    fiches = {}
    for c in sorted(glob.glob(os.path.join(dossier, "quotas-*.json"))):
        with open(c, encoding="utf-8") as f:
            for fiche in json.load(f)["fiches"]:
                fiches[fiche["id_provisoire"]] = fiche
    return fiches


def cmd_fusionner(args):
    listes, fichiers_rejetes = [], []
    for chemin in _fichiers(args.entrees):
        try:
            listes.append(_lire_liste_tolerante(chemin))
        except ValueError as e:
            fichiers_rejetes.append(chemin)
            print("Attention : %s" % e, file=sys.stderr)
    fiches = None
    if args.quotas:
        try:
            fiches = _charger_fiches(args.quotas)
        except (OSError, ValueError, KeyError) as e:
            print("Erreur : %s" % e, file=sys.stderr)
            return 2
        if not fiches:
            print("Erreur : aucun fichier quotas-*.json dans %s" % args.quotas, file=sys.stderr)
            return 2
    elif not listes:
        print("Erreur : aucun fichier de générateur lisible dans %s" % args.entrees, file=sys.stderr)
        return 2
    personas, rapport = fusionner_listes(listes, args.n, fiches)
    for avert in rapport["avertissements"]:
        print("Attention : " + avert, file=sys.stderr)
    for pid, raison in rapport["rejets"]:
        print("Écarté %s : %s" % (pid, raison))
    if fichiers_rejetes:
        print("%d fichier(s) de générateur rejeté(s) en entier : %s" % (
            len(fichiers_rejetes), ", ".join(fichiers_rejetes)))
    if fiches is not None:
        retenus = set(rapport["ids_retenus"])
        a_completer = [i for i in fiches if i not in retenus] if rapport["manquants"] else []
        os.makedirs(args.quotas, exist_ok=True)
        with open(os.path.join(args.quotas, "a-completer.json"), "w", encoding="utf-8") as f:
            json.dump({"ids": a_completer}, f, ensure_ascii=False, indent=2)
            f.write("\n")
    if rapport["manquants"]:
        print("Il manque %d personas pour atteindre %d (%d retenus)." % (
            rapport["manquants"], args.n, rapport["retenus"]))
        if fichiers_rejetes:
            print("Relance les générateurs dont le fichier est rejeté (même fiche de cadrage), ou génère un complément.")
        if args.quotas:
            print("Complément (régénère exactement les fiches rejetées ou absentes, mêmes quotas, "
                  "sans toucher à resume.json) :\n  %s\n"
                  "puis un générateur par nouveau fichier quotas-Gxx.json, puis relance `fusionner` "
                  "avec les mêmes arguments." % _commande_complement(args.quotas))
    if rapport["en_trop"]:
        print("%d personas en trop ignorés (les premiers sont gardés)." % rapport["en_trop"])
    sortie_dir = os.path.dirname(os.path.abspath(args.sortie))
    os.makedirs(sortie_dir, exist_ok=True)
    with open(args.sortie, "w", encoding="utf-8") as f:
        json.dump(personas, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("%d personas écrits dans %s" % (len(personas), args.sortie))
    return 1 if rapport["manquants"] else 0


# --------------------------------------------------------------------------
# valider
# --------------------------------------------------------------------------

def erreurs_persona(p, pid, controler_id=True):
    """Contrôle de schéma d'un persona (dict) : liste de messages, vide si valide.

    controler_id=False : l'id (provisoire, avant renumérotation) n'est pas exigé.
    """
    erreurs = []
    manquants = [c for c in CHAMPS if c not in p and (controler_id or c != "id")]
    en_plus = [c for c in p if c not in CHAMPS]
    if manquants:
        erreurs.append("%s : champs manquants %s" % (pid, manquants))
    if en_plus:
        erreurs.append("%s : champs inconnus %s" % (pid, en_plus))
    age = p.get("age")
    if isinstance(age, bool) or not isinstance(age, int) or not 5 <= age <= 100:
        erreurs.append("%s : age invalide %r" % (pid, age))
    for c in CHAMPS_TEXTE:
        if c in p and not (isinstance(p[c], str) and p[c].strip()):
            erreurs.append("%s : %s doit être un texte non vide" % (pid, c))
    for c in CHAMPS_LISTE:
        v = p.get(c)
        if c in p and not (isinstance(v, list) and v and all(isinstance(x, str) and x.strip() for x in v)):
            erreurs.append("%s : %s doit être une liste non vide de textes" % (pid, c))
    if "accessibilite" in p and not isinstance(p["accessibilite"], str):
        erreurs.append("%s : accessibilite doit être un texte (vide si aucun besoin)" % pid)
    for c, permis in ENUMS.items():
        if c in p and p[c] not in permis:
            erreurs.append("%s : %s=%r hors de %s" % (pid, c, p[c], permis))
    return erreurs


def valider_personas(personas, n=N_TOTAL):
    """Retourne (erreurs, repartition). erreurs vide = valide."""
    erreurs = []
    if not isinstance(personas, list):
        return ["le fichier doit contenir une liste de personas"], {}
    if len(personas) != n:
        erreurs.append("%d personas au lieu de %d" % (len(personas), n))
    ids = set()
    for i, p in enumerate(personas, start=1):
        pid = p.get("id", "#%d" % i) if isinstance(p, dict) else "#%d" % i
        if not isinstance(p, dict):
            erreurs.append("%s : doit être un objet" % pid)
            continue
        if not re.fullmatch(r"P\d{3,}", str(p.get("id", ""))):
            erreurs.append("%s : id invalide (attendu P001)" % pid)
        if pid in ids:
            erreurs.append("%s : id en double" % pid)
        ids.add(pid)
        erreurs.extend(erreurs_persona(p, pid))

    valides = [p for p in personas if isinstance(p, dict)]
    total = len(valides) or 1
    repartition = {}
    for c in ENUMS:
        compte = {}
        for p in valides:
            compte[str(p.get(c))] = compte.get(str(p.get(c)), 0) + 1
        repartition[c] = compte
    pays = {}
    prenoms = {}
    tranches = {}
    for p in valides:
        pays[str(p.get("pays"))] = pays.get(str(p.get("pays")), 0) + 1
        k = normaliser(p.get("prenom", ""))
        prenoms[k] = prenoms.get(k, 0) + 1
        a = p.get("age")
        if isinstance(a, int):
            t = "%d-%d" % ((a // 10) * 10, (a // 10) * 10 + 9)
            tranches[t] = tranches.get(t, 0) + 1
    repartition["pays"] = pays
    repartition["age (par décennie)"] = dict(sorted(tranches.items()))
    critiques = sum(1 for p in valides if est_critique(p))
    acc = sum(1 for p in valides if str(p.get("accessibilite", "")).strip())
    repartition["critiques (critique, méfiant, sceptique, exigeant)"] = critiques
    repartition["accessibilité (besoin déclaré)"] = acc

    if critiques < math.ceil(PART_CRITIQUES_MIN * total - 1e-9):
        erreurs.append("quota de diversité non tenu : %d profils critiques/méfiants/sceptiques/exigeants "
                       "sur %d (minimum %d %%)" % (critiques, total, int(PART_CRITIQUES_MIN * 100)))
    bas = int(math.ceil(PART_ACCESSIBILITE_MIN * total - 1e-9))
    haut = int(math.floor(PART_ACCESSIBILITE_MAX * total + 1e-9))
    if not bas <= acc <= haut:
        erreurs.append("quota de diversité non tenu : %d personas avec un besoin d'accessibilité "
                       "sur %d (attendu entre %d et %d, soit environ 10 %%)" % (acc, total, bas, haut))
    plafond_prenom = max(2, int(math.floor(PART_PRENOM_MAX * total + 1e-9)))
    for prenom, c in sorted(prenoms.items()):
        if c > plafond_prenom:
            erreurs.append("prénom %r présent %d fois (maximum %d)" % (prenom, c, plafond_prenom))
    return erreurs, repartition


def afficher_repartition(repartition, total):
    for nom, valeur in repartition.items():
        if isinstance(valeur, dict):
            print("%s :" % nom)
            for k, c in sorted(valeur.items(), key=lambda kv: (-kv[1], kv[0])):
                print("  %-28s %3d  (%d %%)" % (k, c, round(100.0 * c / (total or 1))))
        else:
            print("%s : %d (%d %%)" % (nom, valeur, round(100.0 * valeur / (total or 1))))


def cmd_valider(args):
    try:
        personas = _lire_liste(args.personas)
    except (OSError, ValueError) as e:
        print("Erreur : %s" % e, file=sys.stderr)
        return 2
    erreurs, repartition = valider_personas(personas, args.n)
    afficher_repartition(repartition, len(personas))
    if erreurs:
        print("\nÉCHEC : %d problème(s)" % len(erreurs))
        for e in erreurs[:50]:
            print("  - " + e)
        if len(erreurs) > 50:
            print("  ... et %d autres" % (len(erreurs) - 50))
        return 1
    print("\nOK : %d personas valides, quotas de diversité tenus." % len(personas))
    return 0


# --------------------------------------------------------------------------

def main(argv=None):
    p = argparse.ArgumentParser(description="Création des 200 personas d'une session /produit.")
    sous = p.add_subparsers(dest="commande", required=True)

    q = sous.add_parser("quotas", help="génère les fiches de cadrage des générateurs")
    q.add_argument("--cible", help="fichier JSON de la cible (voir l'en-tête du script)")
    q.add_argument("--graine", type=int, help="graine (notée dans l'état)")
    q.add_argument("--completer", action="store_true",
                   help="régénère exactement les fiches rejetées par la dernière fusion "
                        "(lit <sortie>/a-completer.json ; n'écrase pas resume.json)")
    q.add_argument("--sortie", required=True, help="dossier des fichiers quotas-Gxx.json")
    q.add_argument("--total", type=int, default=N_TOTAL, help="nombre de personas (défaut 200)")
    q.add_argument("--generateurs", type=int, default=N_GENERATEURS, help="nombre de générateurs (défaut 10)")
    q.add_argument("--premier-generateur", type=int, default=None,
                   help="numéro du premier générateur (défaut 1 ; avec --completer : le premier libre)")
    q.set_defaults(fonction=cmd_quotas)

    f = sous.add_parser("fusionner", help="assemble, renumérote et déduplique")
    f.add_argument("--entrees", nargs="+", required=True, help="dossier(s) ou fichiers JSON des générateurs")
    f.add_argument("--quotas", help="dossier des quotas : écarte les fiches non conformes")
    f.add_argument("--sortie", required=True, help="fichier personas.json de la session")
    f.add_argument("--n", type=int, default=N_TOTAL, help="nombre de personas voulu (défaut 200)")
    f.set_defaults(fonction=cmd_fusionner)

    v = sous.add_parser("valider", help="contrôle le schéma et les quotas de diversité")
    v.add_argument("--personas", required=True, help="fichier personas.json")
    v.add_argument("--n", type=int, default=N_TOTAL, help="nombre attendu (défaut 200)")
    v.set_defaults(fonction=cmd_valider)

    args = p.parse_args(argv)
    return args.fonction(args)


if __name__ == "__main__":
    sys.exit(main())
