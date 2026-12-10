#!/usr/bin/env python3
"""Notation par Semantic Similarity Rating (SSR), avec calibration figée.

Méthode : Maier et al. 2025 (PyMC Labs). Chaque avis libre est comparé, par
similarité cosinus entre embeddings, à des phrases d'ancrage (une par niveau,
5 ou 10 niveaux répartis sur 1..10). On soustrait le minimum, on normalise
(avec une température T) pour obtenir une PMF, et la note brute est
l'espérance de cette PMF. Plusieurs jeux d'ancres sont moyennés.

La note brute est ensuite passée dans une correspondance monotone (note brute
-> note calibrée sur 1..10) apprise sur un corpus de référence étiqueté
(corpus-calibration/). Le modèle, T et la correspondance sont figés dans
calibration.json, appliqué automatiquement s'il existe.

Usage :
    py ssr.py --avis .produit/tour-1 [--json] [--sortie notes.json]
    py ssr.py --avis avis-P001.md avis-P002.md --json
    py ssr.py --calibrer corpus-calibration [--modele NOM ...]

Modèle d'embedding local et gratuit (fastembed). Aucune clé d'API.
Installation : py -m pip install fastembed   (ou python3 -m pip install fastembed)
"""

import argparse
import datetime
import hashlib
import json
import math
import os
import random
import re
import sys

DOSSIER = os.path.dirname(os.path.abspath(__file__))
MODELE_DEFAUT = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
TEMPERATURE_DEFAUT = 0.2
ANCRES_DEFAUT = os.path.join(DOSSIER, "ancres.json")
CALIBRATION_DEFAUT = os.path.join(DOSSIER, "calibration.json")
NOTES = list(range(1, 11))
MAX_MOTS_MORCEAU = 60
VERSION_CALIBRATION = 1
GRAINE_CALIBRATION = 2026
GRILLE_T = [round(0.1 * k, 1) for k in range(1, 11)]
NOTE_NEUTRE = 5.5  # milieu de l'échelle 1..10 : texte sans opinion

# Modèles candidats à la calibration (fastembed, multilingues) et taille du
# téléchargement en Go (TextEmbedding.list_supported_models(), fastembed 0.9).
MODELES_CANDIDATS = {
    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2": 0.22,
    "sentence-transformers/paraphrase-multilingual-mpnet-base-v2": 1.0,
    "intfloat/multilingual-e5-large": 2.24,
}
# Préfixe attendu par certains modèles pour une tâche de similarité symétrique.
PREFIXES = {
    "intfloat/multilingual-e5-large": "query: ",
    "google/embeddinggemma-300m": "task: sentence similarity | query: ",
}

# Critères d'acceptation de la calibration (mesurés sur la moitié de validation).
CRITERES = {
    "spearman_min": 0.9,
    "mae_max": 1.0,
    "neutre_min": 4.5,
    "neutre_max": 6.0,
    "sarcastique_max": 4.0,
    "niveau10_min": 9.3,
}

MESSAGE_INSTALL = (
    "Erreur : le module 'fastembed' est absent (outil de notation local et gratuit).\n"
    "Installe-le avec l'une de ces commandes :\n"
    "    py -m pip install fastembed\n"
    "    python3 -m pip install fastembed\n"
    "Si pip répond « externally-managed-environment » (Python du système) :\n"
    "    python3 -m pip install --user fastembed\n"
    "  ou, mieux, dans un environnement virtuel :\n"
    "    python3 -m venv .venv-ssr && .venv-ssr/bin/python -m pip install fastembed\n"
    "    (Windows : py -m venv .venv-ssr puis .venv-ssr\\Scripts\\python -m pip install fastembed)\n"
    "    puis lance ssr.py avec ce Python-là.\n"
    "Le premier lancement télécharge le modèle d'embedding (taille dans references/ssr.md)."
)


# --------------------------------------------------------------------------
# Partie pure (sans modèle) : testée par test_ssr.py
# --------------------------------------------------------------------------

def pmf_ssr(sims, temperature=1.0, epsilon=0.0):
    """PMF sur les niveaux 1..len(sims) à partir des similarités avec les ancres.

    sims : similarités cosinus avec l'ancre du niveau le plus bas, puis la
        suivante, etc.
    temperature : T > 0 ; p proportionnelle à s'**(1/T) (T grand : PMF plus
        plate ; T petit : PMF plus pointue). T = 0 : un seul pic sur la
        meilleure ancre (ex aequo : répartis à égalité).
    epsilon : petit terme ajouté aux ancres les moins similaires (ex aequo du
        minimum compris) après la soustraction du minimum, pour éviter une
        probabilité nulle (0 par défaut, comme dans la méthode d'origine).
    Cas d'égalité : si toutes les similarités sont égales, la PMF est uniforme.
    """
    sims = [float(s) for s in sims]
    n = len(sims)
    if n == 0:
        raise ValueError("sims est vide")
    if temperature < 0:
        raise ValueError("la température doit être positive ou nulle")
    if epsilon < 0:
        raise ValueError("epsilon doit être positif ou nul")
    mini = min(sims)
    maxi = max(sims)
    if temperature == 0:
        pics = [i for i, s in enumerate(sims) if s == maxi]
        return [1.0 / len(pics) if i in pics else 0.0 for i in range(n)]
    decalees = [(s - mini) + (epsilon if s == mini else 0.0) for s in sims]
    if all(d == 0.0 for d in decalees):
        return [1.0 / n] * n
    puissance = 1.0 / temperature
    try:
        poids = [d ** puissance if d > 0 else 0.0 for d in decalees]
    except OverflowError:
        poids = [math.inf]
    total = sum(poids)
    if total == 0.0 or math.isinf(total):
        # débordement numérique (T très petit) : on se rabat sur le pic
        return pmf_ssr(sims, 0.0, epsilon)
    return [p / total for p in poids]


def echelle(n):
    """Notes associées à n niveaux d'ancres, réparties sur 1..10.

    n = 10 : 1, 2, ..., 10. n = 5 (échelle de Likert de l'article) :
    1 ; 3,25 ; 5,5 ; 7,75 ; 10.
    """
    if n < 2:
        raise ValueError("au moins 2 niveaux d'ancres")
    return [1.0 + 9.0 * k / (n - 1) for k in range(n)]


def esperance(pmf, notes=None):
    """Espérance de la PMF ; notes = echelle(len(pmf)) par défaut."""
    if notes is None:
        notes = echelle(len(pmf))
    return sum(n * p for n, p in zip(notes, pmf))


def cosinus(a, b):
    """Similarité cosinus de deux vecteurs (listes de nombres)."""
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    if na == 0 or nb == 0:
        return 0.0
    return sum(x * y for x, y in zip(a, b)) / (na * nb)


def moyenne_pmf(pmfs):
    """Moyenne terme à terme de plusieurs PMF de même longueur."""
    if not pmfs:
        raise ValueError("aucune PMF")
    n = len(pmfs[0])
    return [sum(p[i] for p in pmfs) / len(pmfs) for i in range(n)]


def note_avis(vecteur_avis, jeux_vecteurs_ancres, temperature=1.0, epsilon=0.0):
    """Note brute d'un avis : PMF moyenne sur tous les jeux d'ancres, espérance.

    jeux_vecteurs_ancres : liste de jeux ; chaque jeu = liste de n vecteurs
    (n identique pour tous les jeux). Retourne (note sur 1..10, pmf_moyenne).
    """
    pmfs = []
    for jeu in jeux_vecteurs_ancres:
        sims = [cosinus(vecteur_avis, v) for v in jeu]
        pmfs.append(pmf_ssr(sims, temperature, epsilon))
    pmf = moyenne_pmf(pmfs)
    return esperance(pmf), pmf


def arrondi(x):
    """Arrondi au plus proche, demis vers le haut (pas d'arrondi pair) : floor(x + 0,5)."""
    return int(math.floor(x + 0.5))


def distribution(notes):
    """Effectif de chaque note arrondie (bornée à 1..10)."""
    d = {str(k): 0 for k in NOTES}
    for x in notes:
        d[str(min(10, max(1, arrondi(x))))] += 1
    return d


# Quantile 0,95 de la loi de Student (IC bilatéral à 90 %), ddl 1 à 30.
_T95 = [6.314, 2.920, 2.353, 2.132, 2.015, 1.943, 1.895, 1.860, 1.833, 1.812,
        1.796, 1.782, 1.771, 1.761, 1.753, 1.746, 1.740, 1.734, 1.729, 1.725,
        1.721, 1.717, 1.714, 1.711, 1.708, 1.706, 1.703, 1.701, 1.699, 1.697]


def quantile_student_95(ddl):
    """Quantile 0,95 de la loi de Student à ddl degrés de liberté."""
    if ddl < 1:
        raise ValueError("ddl >= 1")
    if ddl <= len(_T95):
        return _T95[ddl - 1]
    z = 1.6448536269514722
    return z + (z ** 3 + z) / (4 * ddl) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * ddl ** 2)


def stats(notes):
    """(moyenne, écart-type d'échantillon, IC à 90 % de la moyenne ou None).

    IC : moyenne ± t(0,95 ; n-1) × écart-type / racine(n) (loi de Student),
    borné à [1, 10] (une moyenne de notes ne sort pas de l'échelle).
    """
    n = len(notes)
    moy = sum(notes) / n
    if n < 2:
        return moy, 0.0, None
    ecart = math.sqrt(sum((x - moy) ** 2 for x in notes) / (n - 1))
    demi = quantile_student_95(n - 1) * ecart / math.sqrt(n)
    return moy, ecart, [max(1.0, moy - demi), min(10.0, moy + demi)]


def resume_notes(notes_brutes, notes_calibrees=None, pmfs=None):
    """Résumé du tour : n, moyennes, écarts-types, IC 90 %, distributions.

    Les champs calibrés valent None si aucune calibration n'est appliquée.
    """
    n = len(notes_brutes)
    if n == 0:
        raise ValueError("aucune note")
    moy_b, ec_b, ic_b = stats(notes_brutes)
    resume = {
        "n": n,
        "moyenne_brute": moy_b,
        "ecart_type_brut": ec_b,
        "ic90_brut": ic_b,
        "min_brute": min(notes_brutes),
        "max_brute": max(notes_brutes),
        "distribution_brute": distribution(notes_brutes),
        "moyenne_calibree": None,
        "ecart_type_calibre": None,
        "ic90_calibre": None,
        "min_calibree": None,
        "max_calibree": None,
        "distribution_calibree": None,
    }
    if notes_calibrees is not None:
        if len(notes_calibrees) != n:
            raise ValueError("autant de notes calibrées que de notes brutes")
        moy_c, ec_c, ic_c = stats(notes_calibrees)
        resume.update({
            "moyenne_calibree": moy_c,
            "ecart_type_calibre": ec_c,
            "ic90_calibre": ic_c,
            "min_calibree": min(notes_calibrees),
            "max_calibree": max(notes_calibrees),
            "distribution_calibree": distribution(notes_calibrees),
        })
    if pmfs:
        resume["pmf_moyenne"] = moyenne_pmf(pmfs)
    return resume


def decouper(texte, max_mots=MAX_MOTS_MORCEAU):
    """Découpe un texte en morceaux de phrases d'au plus max_mots mots.

    Les modèles d'embedding tronquent les textes longs ; un avis de 8 à 15
    phrases est donc embeddé par morceaux, dont on fait la moyenne. Une phrase
    de plus de max_mots mots est elle-même recoupée.
    """
    phrases = [p.strip() for p in re.split(r"(?<=[.!?…])\s+|\n+", texte) if p.strip()]
    unites = []
    for phrase in phrases:
        mots = phrase.split()
        if len(mots) > max_mots:
            for i in range(0, len(mots), max_mots):
                unites.append(" ".join(mots[i:i + max_mots]))
        else:
            unites.append(phrase)
    morceaux, courant, compte = [], [], 0
    for unite in unites:
        mots = len(unite.split())
        if courant and compte + mots > max_mots:
            morceaux.append(" ".join(courant))
            courant, compte = [], 0
        courant.append(unite)
        compte += mots
    if courant:
        morceaux.append(" ".join(courant))
    return morceaux or [texte.strip()]


def nettoyer_avis(texte):
    """Retire l'en-tête YAML et les titres Markdown d'un fichier d'avis."""
    texte = texte.replace("\r\n", "\n")
    if texte.startswith("---\n"):
        fin = texte.find("\n---", 4)
        if fin != -1:
            texte = texte[fin + 4:]
    lignes = [l for l in texte.split("\n") if not l.lstrip().startswith("#")]
    return "\n".join(lignes).strip()


def charger_ancres(chemin):
    """Lit ancres.json : {"jeux": [{"nom": ..., "phrases": [n phrases]}]}
    (ou directement une liste de listes). n = 5 ou 10, identique pour tous
    les jeux ; les phrases vont du niveau le plus bas au plus haut."""
    with open(chemin, encoding="utf-8") as f:
        data = json.load(f)
    jeux = data["jeux"] if isinstance(data, dict) else data
    resultat = []
    for i, jeu in enumerate(jeux):
        if isinstance(jeu, dict):
            nom, phrases = jeu.get("nom", "jeu%d" % (i + 1)), jeu["phrases"]
        else:
            nom, phrases = "jeu%d" % (i + 1), jeu
        if len(phrases) not in (5, 10):
            raise ValueError("le jeu d'ancres '%s' doit avoir 5 ou 10 phrases (en a %d)" % (nom, len(phrases)))
        if resultat and len(phrases) != len(resultat[0][1]):
            raise ValueError("tous les jeux d'ancres doivent avoir le même nombre de phrases")
        resultat.append((nom, list(phrases)))
    if not resultat:
        raise ValueError("aucun jeu d'ancres")
    return resultat


def empreinte_ancres(ancres):
    """Empreinte SHA-256 (16 caractères) des jeux d'ancres (noms et phrases)."""
    canon = json.dumps([[nom, phrases] for nom, phrases in ancres], ensure_ascii=False)
    return hashlib.sha256(canon.encode("utf-8")).hexdigest()[:16]


def lister_avis(chemins):
    """Fichiers d'avis : pour un dossier, seulement ses avis-*.md (pas les
    sous-dossiers ni les autres .md) ; un fichier donné explicitement est pris
    tel quel. Liste triée."""
    fichiers = []
    for c in chemins:
        if os.path.isdir(c):
            for nom in os.listdir(c):
                chemin = os.path.join(c, nom)
                if (nom.lower().startswith("avis-") and nom.lower().endswith(".md")
                        and os.path.isfile(chemin)):
                    fichiers.append(chemin)
        elif os.path.isfile(c):
            fichiers.append(c)
        else:
            raise FileNotFoundError("avis introuvable : %s" % c)
    return sorted(fichiers)


# ---- correspondance monotone note brute -> note calibrée -------------------

def ajuster_isotone(x, y):
    """Régression isotone (croissante) de y sur x, algorithme PAVA.

    Retourne les points [[x_bloc, y_bloc], ...] (x = moyenne des x du bloc,
    y = moyenne des y du bloc), x strictement croissants, y strictement
    croissants ; entre deux points on interpole linéairement.
    """
    if len(x) != len(y) or not x:
        raise ValueError("x et y doivent être non vides et de même longueur")
    paires = sorted(zip(map(float, x), map(float, y)))
    # blocs : [somme_x, somme_y, poids]
    blocs = []
    for xi, yi in paires:
        if blocs and blocs[-1][0] / blocs[-1][2] == xi:
            blocs[-1][0] += xi
            blocs[-1][1] += yi
            blocs[-1][2] += 1
        else:
            blocs.append([xi, yi, 1])
    pile = []
    for b in blocs:
        pile.append(list(b))
        while len(pile) > 1 and pile[-2][1] / pile[-2][2] >= pile[-1][1] / pile[-1][2]:
            sx, sy, w = pile.pop()
            pile[-1][0] += sx
            pile[-1][1] += sy
            pile[-1][2] += w
    return [[sx / w, sy / w] for sx, sy, w in pile]


def ajuster_lineaire(x, y):
    """Droite des moindres carrés y = a x + b, exprimée par ses points en
    x = 1 et x = 10 (domaine des notes brutes). Pente nulle si a <= 0."""
    if len(x) != len(y) or not x:
        raise ValueError("x et y doivent être non vides et de même longueur")
    n = len(x)
    mx, my = sum(x) / n, sum(y) / n
    sxx = sum((a - mx) ** 2 for a in x)
    a = sum((u - mx) * (v - my) for u, v in zip(x, y)) / sxx if sxx > 0 else 0.0
    if a <= 0:
        return [[1.0, my], [10.0, my]]
    b = my - a * mx
    return [[1.0, a + b], [10.0, 10 * a + b]]


def appliquer_correspondance(points, x):
    """Note calibrée : interpolation linéaire entre les points, constante
    au-delà des extrémités, bornée à [1, 10]."""
    if not points:
        raise ValueError("correspondance vide")
    if x <= points[0][0]:
        y = points[0][1]
    elif x >= points[-1][0]:
        y = points[-1][1]
    else:
        y = points[-1][1]
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            if x0 <= x <= x1:
                y = y0 if x1 == x0 else y0 + (y1 - y0) * (x - x0) / (x1 - x0)
                break
    return min(10.0, max(1.0, y))


def ajuster(methode, x, y):
    if methode == "isotone":
        return ajuster_isotone(x, y)
    if methode == "lineaire":
        return ajuster_lineaire(x, y)
    raise ValueError("méthode de correspondance inconnue : %s" % methode)


# ---- métriques --------------------------------------------------------------

def rangs(valeurs):
    """Rangs (1..n), ex aequo au rang moyen."""
    ordre = sorted(range(len(valeurs)), key=lambda i: valeurs[i])
    r = [0.0] * len(valeurs)
    i = 0
    while i < len(ordre):
        j = i
        while j + 1 < len(ordre) and valeurs[ordre[j + 1]] == valeurs[ordre[i]]:
            j += 1
        for k in range(i, j + 1):
            r[ordre[k]] = (i + j) / 2.0 + 1
        i = j + 1
    return r


def spearman(x, y):
    """Corrélation de Spearman (Pearson sur les rangs)."""
    rx, ry = rangs(x), rangs(y)
    n = len(x)
    mx, my = sum(rx) / n, sum(ry) / n
    num = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    den = math.sqrt(sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry))
    return num / den if den > 0 else 0.0


def mae(x, y):
    return sum(abs(a - b) for a, b in zip(x, y)) / len(x)


def separer(etiquettes, graine=GRAINE_CALIBRATION):
    """Sépare le corpus en deux moitiés stratifiées (par niveau pour les avis,
    par catégorie pour les autres textes), graine fixe.

    etiquettes : {nom: {"categorie": ..., "niveau": ...}}. Retourne
    (apprentissage, validation), listes triées de noms.
    """
    groupes = {}
    for nom, e in etiquettes.items():
        cle = (e["categorie"], e.get("niveau") if e["categorie"] == "avis" else None)
        groupes.setdefault(cle, []).append(nom)
    rng = random.Random(graine)
    app, val = [], []
    for cle in sorted(groupes, key=lambda c: (c[0], c[1] or 0)):
        noms = sorted(groupes[cle])
        rng.shuffle(noms)
        moitie = len(noms) // 2
        app += noms[:moitie]
        val += noms[moitie:]
    return sorted(app), sorted(val)


def plis(noms, etiquettes, k=3):
    """Répartit des noms en k plis stratifiés par catégorie et niveau (déterministe)."""
    groupes = {}
    for nom in sorted(noms):
        e = etiquettes[nom]
        groupes.setdefault((e["categorie"], e.get("niveau") or 0), []).append(nom)
    resultat = [[] for _ in range(k)]
    i = 0
    for cle in sorted(groupes):
        for nom in groupes[cle]:
            resultat[i % k].append(nom)
            i += 1
    return resultat


def donnees_ajustement(noms, etiquettes, brutes, neutres=False):
    """Couples (note brute, note attendue) servant à ajuster la correspondance :
    les avis (leur niveau) et, si neutres est vrai, les textes neutres et hors
    sujet (NOTE_NEUTRE, le milieu de l'échelle). Les sarcastiques n'y entrent
    jamais : ils restent un test de robustesse."""
    x, y = [], []
    for n in sorted(noms):
        e = etiquettes[n]
        if e["categorie"] == "avis":
            x.append(brutes[n])
            y.append(float(e["niveau"]))
        elif neutres and e["categorie"] in ("neutre", "hors-sujet"):
            x.append(brutes[n])
            y.append(NOTE_NEUTRE)
    return x, y


def evaluer(noms, etiquettes, brutes, points):
    """Métriques sur un ensemble de textes étiquetés.

    brutes : {nom: note brute} ; points : correspondance. Retourne un dict :
    spearman (avis), mae (avis), moyenne du niveau 10, notes des neutres /
    hors sujet / sarcastiques, et le respect de chaque critère.
    """
    cal = {nom: appliquer_correspondance(points, brutes[nom]) for nom in noms}
    avis = [n for n in noms if etiquettes[n]["categorie"] == "avis"]
    niveaux = [etiquettes[n]["niveau"] for n in avis]
    m = {"n_avis": len(avis)}
    if len(avis) >= 2:
        m["spearman"] = spearman([brutes[n] for n in avis], niveaux)
        m["spearman_calibre"] = spearman([cal[n] for n in avis], niveaux)
        m["mae"] = mae([cal[n] for n in avis], niveaux)
        m["mae_brute"] = mae([brutes[n] for n in avis], niveaux)
    par_niveau = {}
    for n in avis:
        par_niveau.setdefault(etiquettes[n]["niveau"], []).append(cal[n])
    m["moyenne_par_niveau"] = {str(k): sum(v) / len(v) for k, v in sorted(par_niveau.items())}
    m["niveau10"] = m["moyenne_par_niveau"].get("10")
    m["neutres"] = {n: cal[n] for n in noms if etiquettes[n]["categorie"] in ("neutre", "hors-sujet")}
    m["sarcastiques"] = {n: cal[n] for n in noms if etiquettes[n]["categorie"] == "sarcastique"}
    for cle in ("neutres", "sarcastiques"):
        vals = list(m[cle].values())
        m[cle + "_moyenne"] = sum(vals) / len(vals) if vals else None
    c = CRITERES
    m["criteres"] = {
        "spearman>=%.1f" % c["spearman_min"]: m.get("spearman", 0) >= c["spearman_min"],
        "mae<=%.1f" % c["mae_max"]: m.get("mae", 99) <= c["mae_max"],
        "neutres_hors_sujet_dans_[%.1f;%.1f]" % (c["neutre_min"], c["neutre_max"]):
            all(c["neutre_min"] <= v <= c["neutre_max"] for v in m["neutres"].values()),
        "sarcastiques<=%.1f" % c["sarcastique_max"]:
            all(v <= c["sarcastique_max"] for v in m["sarcastiques"].values()),
        "niveau10>=%.1f" % c["niveau10_min"]: (m["niveau10"] or 0) >= c["niveau10_min"],
    }
    return m


def ecart_special(categorie, note):
    """Distance d'un texte spécial à sa zone attendue (0 s'il y est) :
    [4,5 ; 6] pour neutre / hors sujet, <= 4 pour sarcastique."""
    if categorie in ("neutre", "hors-sujet"):
        return max(0.0, CRITERES["neutre_min"] - note, note - CRITERES["neutre_max"])
    if categorie == "sarcastique":
        return max(0.0, note - CRITERES["sarcastique_max"])
    return 0.0


def evaluer_apprentissage(app, etiquettes, brutes, methode, neutres=False, k=3):
    """Validation croisée à k plis sur la moitié d'apprentissage.

    Pour chaque pli : correspondance ajustée sur les autres plis, puis erreur
    absolue des avis du pli et écart des textes spéciaux du pli à leur zone.
    Retourne (score, détail) ; score = MAE en validation croisée + écart moyen
    des textes spéciaux (plus petit = meilleur).
    """
    erreurs, ecarts = [], []
    for pli in plis(app, etiquettes, k):
        reste = [n for n in app if n not in pli]
        pts = ajuster(methode, *donnees_ajustement(reste, etiquettes, brutes, neutres))
        for n in pli:
            e = etiquettes[n]
            v = appliquer_correspondance(pts, brutes[n])
            if e["categorie"] == "avis":
                erreurs.append(abs(v - e["niveau"]))
            else:
                ecarts.append(ecart_special(e["categorie"], v))
    mae_vc = sum(erreurs) / len(erreurs)
    pen = sum(ecarts) / len(ecarts) if ecarts else 0.0
    avis = [n for n in app if etiquettes[n]["categorie"] == "avis"]
    detail = {
        "spearman": spearman([brutes[n] for n in avis], [etiquettes[n]["niveau"] for n in avis]),
        "mae_vc": mae_vc,
        "penalite_speciaux": pen,
    }
    return mae_vc + pen, detail


def ordre_ancres(jeux_vecteurs, temperature, epsilon=0.0):
    """Note chaque phrase de chaque jeu contre les AUTRES jeux.

    Retourne {"notes": [[...] par jeu], "inversions": [nb par jeu],
    "strict": bool} ; inversion = note d'un niveau <= note du niveau précédent.
    """
    notes, inversions = [], []
    for j, jeu in enumerate(jeux_vecteurs):
        autres = [a for i, a in enumerate(jeux_vecteurs) if i != j]
        ligne = [note_avis(v, autres, temperature, epsilon)[0] for v in jeu]
        notes.append(ligne)
        inversions.append(sum(1 for a, b in zip(ligne, ligne[1:]) if b <= a))
    return {"notes": notes, "inversions": inversions, "strict": sum(inversions) == 0}


# ---- calibration figée -------------------------------------------------------

def charger_calibration(chemin):
    """Lit calibration.json ; None s'il n'existe pas."""
    if not chemin or not os.path.isfile(chemin):
        return None
    with open(chemin, encoding="utf-8") as f:
        cal = json.load(f)
    for cle in ("modele", "temperature", "correspondance", "ancres", "version"):
        if cle not in cal:
            raise ValueError("calibration.json incomplet : clé '%s' absente" % cle)
    return cal


def regler(calibration, ancres, modele=None, temperature=None, epsilon=None):
    """Choisit modèle, T, epsilon et dit si la calibration s'applique.

    Retourne (modele, temperature, epsilon, points ou None, avertissements).
    Sans calibration : MiniLM et T = 0,2 par défaut, pas de note calibrée.
    Avec calibration : ses réglages ; si l'utilisateur en force d'autres, ou
    si les ancres diffèrent, la calibration n'est pas appliquée (avertissement).
    """
    avert = []
    if calibration is None:
        return (modele or MODELE_DEFAUT,
                TEMPERATURE_DEFAUT if temperature is None else temperature,
                0.0 if epsilon is None else epsilon, None, avert)
    c_mod = calibration["modele"]
    c_t = float(calibration["temperature"])
    c_eps = float(calibration.get("epsilon", 0.0))
    valide = True
    if modele is not None and modele != c_mod:
        avert.append("modèle forcé (%s) différent de celui de la calibration (%s) : "
                     "note calibrée non calculée" % (modele, c_mod))
        valide = False
    if temperature is not None and abs(temperature - c_t) > 1e-9:
        avert.append("température forcée (%s) différente de celle de la calibration (%s) : "
                     "note calibrée non calculée" % (temperature, c_t))
        valide = False
    if epsilon is not None and abs(epsilon - c_eps) > 1e-12:
        avert.append("epsilon forcé (%s) différent de celui de la calibration (%s) : "
                     "note calibrée non calculée" % (epsilon, c_eps))
        valide = False
    attendu = calibration["ancres"].get("empreinte")
    if attendu and attendu != empreinte_ancres(ancres):
        avert.append("ancres différentes de celles de la calibration (empreinte %s au lieu de %s) : "
                     "note calibrée non calculée ; recalibrer (--calibrer)" % (empreinte_ancres(ancres), attendu))
        valide = False
    points = calibration["correspondance"]["points"] if valide else None
    return (modele or c_mod,
            c_t if temperature is None else temperature,
            c_eps if epsilon is None else epsilon,
            points, avert)


def construire_sortie(fichiers, notes_brutes, pmfs, modele, temperature, noms_jeux,
                      points=None, calibration_version=None, avertissements=()):
    """Assemble la sortie (JSON) à partir des notes brutes ; applique la
    correspondance si points est fourni."""
    calibrees = [appliquer_correspondance(points, x) for x in notes_brutes] if points else None
    avis = []
    for i, chemin in enumerate(fichiers):
        avis.append({
            "fichier": chemin,
            "note_brute": notes_brutes[i],
            "note_calibree": calibrees[i] if calibrees else None,
            "pmf": pmfs[i],
        })
    return {
        "modele": modele,
        "temperature": temperature,
        "calibration_version": calibration_version if points else None,
        "jeux_ancres": list(noms_jeux),
        "echelle_ancres": echelle(len(pmfs[0])) if pmfs else None,
        "avertissements": list(avertissements),
        "avis": avis,
        "resume": resume_notes(notes_brutes, calibrees, pmfs),
    }


# --------------------------------------------------------------------------
# Embedding (nécessite fastembed ou sentence-transformers)
# --------------------------------------------------------------------------

def dossier_cache():
    """Dossier du cache des modèles : $FASTEMBED_CACHE_PATH, sinon ~/.cache/fastembed."""
    return os.environ.get("FASTEMBED_CACHE_PATH") or os.path.join(
        os.path.expanduser("~"), ".cache", "fastembed")


def fabriquer_embedder(modele):
    """Retourne une fonction textes -> liste de vecteurs (listes de float)."""
    prefixe = PREFIXES.get(modele, "")
    try:
        from fastembed import TextEmbedding
    except ImportError:
        TextEmbedding = None
    if TextEmbedding is not None:
        try:
            moteur = TextEmbedding(model_name=modele, cache_dir=dossier_cache())
        except ValueError as e:
            raise SystemExit(
                "Erreur : modèle '%s' non géré par fastembed (%s).\n"
                "Modèles disponibles : python3 -c \"from fastembed import TextEmbedding; "
                "print([m['model'] for m in TextEmbedding.list_supported_models()])\"" % (modele, e))
        return lambda textes: [list(map(float, v)) for v in moteur.embed([prefixe + t for t in textes])]
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError:
        raise SystemExit(MESSAGE_INSTALL)
    moteur = SentenceTransformer(modele)
    return lambda textes: [list(map(float, v)) for v in moteur.encode([prefixe + t for t in textes])]


def vecteur_texte(texte, embedder):
    """Un vecteur par texte : moyenne des vecteurs normalisés de ses morceaux."""
    vecteurs = embedder(decouper(texte))
    dim = len(vecteurs[0])
    somme = [0.0] * dim
    for v in vecteurs:
        norme = math.sqrt(sum(x * x for x in v)) or 1.0
        for i in range(dim):
            somme[i] += v[i] / norme
    return somme


def lire_avis(chemin):
    with open(chemin, encoding="utf-8") as f:
        texte = nettoyer_avis(f.read())
    if not texte:
        raise ValueError("avis vide : %s" % chemin)
    return texte


def noter(fichiers, ancres, temperature, modele, epsilon=0.0, points=None,
          calibration_version=None, avertissements=()):
    embedder = fabriquer_embedder(modele)
    jeux = [[vecteur_texte(p, embedder) for p in phrases] for _, phrases in ancres]
    brutes, pmfs = [], []
    for chemin in fichiers:
        note, pmf = note_avis(vecteur_texte(lire_avis(chemin), embedder), jeux, temperature, epsilon)
        brutes.append(note)
        pmfs.append(pmf)
    return construire_sortie(fichiers, brutes, pmfs, modele, temperature,
                             [nom for nom, _ in ancres], points, calibration_version,
                             avertissements)


def _f(x):
    return "—" if x is None else "%.2f" % x


def afficher(sortie):
    print("Modèle : %s | température : %s | calibration : %s | jeux d'ancres : %s" % (
        sortie["modele"], sortie["temperature"],
        sortie["calibration_version"] if sortie["calibration_version"] is not None else "aucune",
        ", ".join(sortie["jeux_ancres"])))
    for a in sortie["avertissements"]:
        print("Avertissement : %s" % a)
    print("brute  calibrée  fichier")
    for r in sortie["avis"]:
        print("%5.2f  %8s  %s" % (r["note_brute"], _f(r["note_calibree"]), r["fichier"]))
    s = sortie["resume"]
    print("-" * 40)
    print("Avis notés : %d" % s["n"])
    print("Note moyenne brute : %.2f / 10 (écart-type %.2f)" % (s["moyenne_brute"], s["ecart_type_brut"]))
    if s["moyenne_calibree"] is not None:
        ic = s["ic90_calibre"]
        print("Note moyenne calibrée : %.2f / 10 (écart-type %.2f, min %.2f, max %.2f, IC 90 %% %s)" % (
            s["moyenne_calibree"], s["ecart_type_calibre"], s["min_calibree"], s["max_calibree"],
            "[%.2f ; %.2f]" % tuple(ic) if ic else "—"))
        dist, titre = s["distribution_calibree"], "calibrées"
    else:
        print("Note calibrée : non calculée (pas de calibration applicable)")
        dist, titre = s["distribution_brute"], "brutes"
    print("Distribution des notes %s arrondies :" % titre)
    for k in NOTES:
        c = dist[str(k)]
        print("  %2d : %s %d" % (k, "#" * c, c))


# --------------------------------------------------------------------------
# Calibration (--calibrer)
# --------------------------------------------------------------------------

def charger_corpus(dossier):
    """Lit labels.json et les textes du corpus ; retourne (etiquettes, textes)."""
    with open(os.path.join(dossier, "labels.json"), encoding="utf-8") as f:
        etiquettes = json.load(f)["avis"]
    textes = {}
    for nom in etiquettes:
        textes[nom] = lire_avis(os.path.join(dossier, nom))
    return etiquettes, textes


def empreinte_corpus(etiquettes, textes):
    canon = json.dumps([[n, etiquettes[n], textes[n]] for n in sorted(textes)], ensure_ascii=False,
                       sort_keys=True)
    return hashlib.sha256(canon.encode("utf-8")).hexdigest()[:16]


def calibrer(dossier, ancres, modeles, chemin_sortie, graine=GRAINE_CALIBRATION,
             epsilon=0.0, journal=print):
    """Choisit modèle, T et correspondance sur la moitié d'apprentissage,
    valide sur l'autre moitié, écrit calibration.json. Retourne le dict écrit."""
    etiquettes, textes = charger_corpus(dossier)
    app, val = separer(etiquettes, graine)
    journal("Corpus : %d textes (apprentissage %d, validation %d), graine %d" % (
        len(textes), len(app), len(val), graine))
    grille, essais = [], {}
    for modele in modeles:
        journal("Modèle %s : embeddings..." % modele)
        try:
            embedder = fabriquer_embedder(modele)
            jeux = [[vecteur_texte(p, embedder) for p in phrases] for _, phrases in ancres]
            vecteurs = {n: vecteur_texte(t, embedder) for n, t in textes.items()}
        except (SystemExit, Exception) as e:  # modèle indisponible : on le note et on continue
            journal("  indisponible : %s" % str(e).splitlines()[0][:200])
            grille.append({"modele": modele, "indisponible": str(e)[:300]})
            continue
        for t in GRILLE_T:
            brutes = {n: note_avis(v, jeux, t, epsilon)[0] for n, v in vecteurs.items()}
            inversions = sum(ordre_ancres(jeux, t, epsilon)["inversions"])
            essais[(modele, t)] = (brutes, jeux)
            for methode in ("isotone", "lineaire"):
                for neutres in (False, True):
                    score, detail = evaluer_apprentissage(app, etiquettes, brutes, methode, neutres)
                    grille.append(dict(modele=modele, temperature=t, methode=methode, neutres=neutres,
                                       score=score, inversions_ancres=inversions, **detail))
                    journal("  T=%.1f %-8s neutres %-3s  spearman %.3f  MAE(vc) %.2f  écart spéciaux %.2f"
                            "  score %.2f  inversions d'ancres %d" % (
                                t, methode, "oui" if neutres else "non", detail["spearman"],
                                detail["mae_vc"], detail["penalite_speciaux"], score, inversions))
    valides = [g for g in grille if "score" in g]
    if not valides:
        raise SystemExit("Erreur : aucun modèle n'a pu être chargé ; calibration impossible.")
    # Règle de choix (apprentissage seulement) : parmi les réglages où l'ordre
    # des ancres est strict (s'il y en a), le plus petit score.
    stricts = [g for g in valides if g["inversions_ancres"] == 0]
    candidats = stricts or valides

    def fit(g):
        brutes = essais[(g["modele"], g["temperature"])][0]
        return brutes, ajuster(g["methode"], *donnees_ajustement(app, etiquettes, brutes, g["neutres"]))

    # validation du meilleur réglage de chaque modèle (information) ...
    par_modele = {}
    for modele in modeles:
        lignes = [g for g in valides if g["modele"] == modele]
        lignes = [g for g in lignes if g["inversions_ancres"] == 0] or lignes
        if not lignes:
            continue
        meil = min(lignes, key=lambda g: g["score"])
        brutes, pts = fit(meil)
        mv = evaluer(val, etiquettes, brutes, pts)
        mv["inversions_ancres"] = meil["inversions_ancres"]
        par_modele[modele] = {"temperature": meil["temperature"], "methode": meil["methode"],
                              "neutres_dans_ajustement": meil["neutres"],
                              "score_apprentissage": meil["score"], "validation": _resume_val(mv)}
    # ... mais le choix final ne regarde que l'apprentissage.
    choix = min(candidats, key=lambda g: g["score"])
    modele, t, methode = choix["modele"], choix["temperature"], choix["methode"]
    brutes, pts = fit(choix)
    m_val = evaluer(val, etiquettes, brutes, pts)
    m_app = evaluer(app, etiquettes, brutes, pts)
    oa = ordre_ancres(essais[(modele, t)][1], t, epsilon)
    oa_cal = [[appliquer_correspondance(pts, x) for x in ligne] for ligne in oa["notes"]]
    m_val["criteres"]["ordre_ancres_strict"] = oa["strict"]
    resultat = {
        "version": VERSION_CALIBRATION,
        "date": datetime.date.today().isoformat(),
        "modele": modele,
        "taille_modele_go": MODELES_CANDIDATS.get(modele),
        "prefixe": PREFIXES.get(modele, ""),
        "temperature": t,
        "epsilon": epsilon,
        "ancres": {
            "fichier": os.path.basename(ANCRES_DEFAUT),
            "empreinte": empreinte_ancres(ancres),
            "jeux": [nom for nom, _ in ancres],
            "niveaux": len(ancres[0][1]),
        },
        "correspondance": {
            "methode": methode,
            "neutres_dans_ajustement": choix["neutres"],
            "note_neutre": NOTE_NEUTRE if choix["neutres"] else None,
            "points": [[round(x, 4), round(y, 4)] for x, y in pts],
            "domaine": "note brute (espérance SSR, 1..10) -> note calibrée (1..10) ; "
                       "interpolation linéaire, constante au-delà des extrémités",
        },
        "corpus": {
            "dossier": os.path.basename(os.path.normpath(dossier)),
            "empreinte": empreinte_corpus(etiquettes, textes),
            "graine": graine,
            "apprentissage": app,
            "validation": val,
        },
        "criteres_seuils": CRITERES,
        "metriques_validation": _resume_val(m_val),
        "metriques_apprentissage": _resume_val(m_app),
        "ordre_ancres": {
            "inversions_par_jeu": dict(zip([nom for nom, _ in ancres], oa["inversions"])),
            "notes_brutes": dict(zip([nom for nom, _ in ancres],
                                     [[round(x, 2) for x in l] for l in oa["notes"]])),
            "notes_calibrees": dict(zip([nom for nom, _ in ancres],
                                        [[round(x, 2) for x in l] for l in oa_cal])),
        },
        "meilleur_par_modele": par_modele,
        "grille_apprentissage": [_arrondir(g) for g in grille],
    }
    with open(chemin_sortie, "w", encoding="utf-8", newline="\n") as f:
        json.dump(resultat, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return resultat


def _arrondir(d, k=4):
    if isinstance(d, float):
        return round(d, k)
    if isinstance(d, dict):
        return {a: _arrondir(b, k) for a, b in d.items()}
    if isinstance(d, list):
        return [_arrondir(b, k) for b in d]
    return d


def _resume_val(m):
    return _arrondir(m, 3)


def afficher_calibration(res):
    v = res["metriques_validation"]
    print("=" * 60)
    print("Choix : %s (%s Go), T = %s, correspondance %s%s" % (
        res["modele"], res["taille_modele_go"], res["temperature"], res["correspondance"]["methode"],
        " (+ neutres à %.1f)" % NOTE_NEUTRE if res["correspondance"]["neutres_dans_ajustement"] else ""))
    print("Validation (%d avis + textes spéciaux) :" % v["n_avis"])
    print("  Spearman %.3f | MAE %.2f (brute %.2f) | niveau 10 moyen %.2f" % (
        v["spearman"], v["mae"], v["mae_brute"], v["niveau10"] or 0))
    print("  moyennes par niveau : %s" % ", ".join("%s:%.1f" % kv for kv in v["moyenne_par_niveau"].items()))
    print("  neutres/hors sujet : %s" % ", ".join("%.2f" % x for x in v["neutres"].values()))
    print("  sarcastiques       : %s" % ", ".join("%.2f" % x for x in v["sarcastiques"].values()))
    print("  ordre des ancres (inversions par jeu) : %s" % res["ordre_ancres"]["inversions_par_jeu"])
    print("Critères :")
    for nom, ok in v["criteres"].items():
        print("  %-40s %s" % (nom, "OK" if ok else "NON ATTEINT"))
    print("Meilleur réglage de chaque modèle (choisi sur l'apprentissage, mesuré en validation) :")
    for mod, d in res["meilleur_par_modele"].items():
        vv = d["validation"]
        print("  %-60s T=%.1f %-8s neutres %-3s Spearman %.3f MAE %.2f niv10 %.2f "
              "neutres/HS hors zone %d/%d sarcastiques > 4 : %d/%d" % (
                  mod, d["temperature"], d["methode"], "oui" if d["neutres_dans_ajustement"] else "non",
                  vv["spearman"], vv["mae"], vv["niveau10"] or 0,
                  sum(1 for x in vv["neutres"].values() if not 4.5 <= x <= 6.0), len(vv["neutres"]),
                  sum(1 for x in vv["sarcastiques"].values() if x > 4.0), len(vv["sarcastiques"])))


# --------------------------------------------------------------------------

def main(argv=None):
    p = argparse.ArgumentParser(description="Note des avis libres par Semantic Similarity Rating (SSR).")
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--avis", nargs="+", help="dossier(s) (leurs avis-*.md) ou fichier(s) .md d'avis")
    mode.add_argument("--calibrer", metavar="CORPUS",
                      help="dossier du corpus de référence (fichiers .md + labels.json)")
    p.add_argument("--ancres", default=ANCRES_DEFAUT, help="fichier JSON des jeux d'ancres")
    p.add_argument("--calibration", default=CALIBRATION_DEFAUT,
                   help="fichier de calibration lu (ou écrit avec --calibrer) (défaut : %(default)s)")
    p.add_argument("--sans-calibration", action="store_true", help="ignorer calibration.json")
    p.add_argument("--temperature", type=float, default=None,
                   help="température T (défaut : celle de la calibration, sinon %s)" % TEMPERATURE_DEFAUT)
    p.add_argument("--epsilon", type=float, default=None, help="epsilon de la PMF (défaut 0)")
    p.add_argument("--modele", nargs="+", default=None,
                   help="modèle d'embedding (défaut : celui de la calibration, sinon %s) ; "
                        "avec --calibrer : modèles candidats" % MODELE_DEFAUT)
    p.add_argument("--graine", type=int, default=GRAINE_CALIBRATION, help="graine de la séparation (--calibrer)")
    p.add_argument("--json", action="store_true", help="sortie JSON sur la sortie standard")
    p.add_argument("--sortie", help="écrit aussi la sortie JSON dans ce fichier (UTF-8)")
    args = p.parse_args(argv)

    try:
        ancres = charger_ancres(args.ancres)
        if args.calibrer:
            modeles = args.modele or list(MODELES_CANDIDATS)
            res = calibrer(args.calibrer, ancres, modeles, args.calibration, args.graine,
                           args.epsilon or 0.0)
            afficher_calibration(res)
            print("Calibration écrite : %s" % args.calibration)
            return 0
        if args.modele and len(args.modele) > 1:
            print("Erreur : un seul --modele pour noter des avis.", file=sys.stderr)
            return 2
        fichiers = lister_avis(args.avis)
        if not fichiers:
            print("Erreur : aucun fichier avis-*.md trouvé.", file=sys.stderr)
            return 2
        calibration = None if args.sans_calibration else charger_calibration(args.calibration)
        modele, t, eps, points, avert = regler(
            calibration, ancres, args.modele[0] if args.modele else None, args.temperature, args.epsilon)
        for a in avert:
            print("Avertissement : %s" % a, file=sys.stderr)
        sortie = noter(fichiers, ancres, t, modele, eps, points,
                       calibration["version"] if calibration else None, avert)
    except (OSError, ValueError, KeyError) as e:
        print("Erreur : %s" % e, file=sys.stderr)
        return 2
    if args.sortie:
        with open(args.sortie, "w", encoding="utf-8", newline="\n") as f:
            json.dump(sortie, f, ensure_ascii=False, indent=2)
            f.write("\n")
    if args.json:
        print(json.dumps(sortie, ensure_ascii=False, indent=2))
    else:
        afficher(sortie)
    return 0


if __name__ == "__main__":
    sys.exit(main())
