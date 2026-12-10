#!/usr/bin/env python3
"""Tirage au sort de personas pour un tour d'enquête.

Usage :
    py tirage.py --personas .produit/personas.json --n 20 \
                 --precedent .produit/tour-1/tirage.json --max-repris 0.3 \
                 --graine 123 --sortie .produit/tour-2/tirage.json [--force]
    py tirage.py --personas personas.json --filtre filtre.json --compter

Les personas d'une session /produit sont créés pour la cible (scripts/personas.py) :
ils sont donc tous dans la cible et le filtre est facultatif. Il reste utile pour
restreindre un fichier de personas plus large.

Règles :
- le filtre (facultatif) restreint la cible (voir ci-dessous) ; absent : tous les personas ;
- le tirage est déterministe pour une graine donnée ;
- tirage vraiment aléatoire : n personas sont tirés uniformément dans toute la
  cible, personas du tour précédent compris : on peut donc retomber sur des
  personas déjà vus ;
- plafond strict de floor(n * max_repris) repris (20 -> 6) : s'il y en a plus,
  les repris en trop sont retirés au hasard et remplacés par des nouveaux tirés
  au hasard ;
- si la cible est trop petite pour tirer n personas sans dépasser le plafond,
  le tirage est plus court que n, le champ "complet" vaut false et un
  avertissement est écrit (il faut alors compléter la liste de personas) ;
- le dossier de sortie est créé ; un tirage existant n'est jamais écrasé sans
  --force (un tirage fait fait foi).

Format du filtre (JSON, tous les critères sont combinés par ET) :
    {
      "age_min": 25, "age_max": 45,
      "pays": ["France", "Belgique"],          # égalité (sans accent ni casse)
      "genre": ["femme"],
      "ville_type": ["grande ville"],
      "revenu": ["moyen", "élevé"],
      "aisance_numerique": ["faible"],
      "centres_interet": ["jeu vidéo", "cuisine"],   # champ liste : au moins un
      "metier_contient": ["infirm", "enseign"],       # sous-chaîne, au moins une
      "mots_cles": ["télétravail"],            # dans tout le texte du persona
      "exclure_mots_cles": ["retraité"],
      "exclure_ids": ["P004"]
    }
Toute clé NOM_contient fait une recherche par sous-chaîne dans le champ NOM.
Toute autre clé est le nom d'un champ du persona (égalité, ou intersection si
le champ est une liste). Un filtre vide ou absent retient tout le monde.
"""

import argparse
import json
import math
import os
import random
import sys
import unicodedata


def normaliser(valeur):
    """Minuscules sans accents, pour comparer des textes."""
    texte = unicodedata.normalize("NFD", str(valeur).lower())
    return "".join(c for c in texte if unicodedata.category(c) != "Mn").strip()


def _en_liste(valeur):
    if valeur is None:
        return []
    if isinstance(valeur, (list, tuple, set)):
        return [normaliser(v) for v in valeur]
    return [normaliser(valeur)]


def _texte_complet(persona):
    parts = []
    for v in persona.values():
        if isinstance(v, (list, tuple)):
            parts.extend(str(x) for x in v)
        else:
            parts.append(str(v))
    return normaliser(" ".join(parts))


def correspond(persona, filtre):
    """Vrai si le persona satisfait tous les critères du filtre."""
    for cle, attendu in (filtre or {}).items():
        if cle == "age_min":
            age = persona.get("age")
            if not isinstance(age, (int, float)) or age < attendu:
                return False
        elif cle == "age_max":
            age = persona.get("age")
            if not isinstance(age, (int, float)) or age > attendu:
                return False
        elif cle == "mots_cles":
            texte = _texte_complet(persona)
            if not any(normaliser(m) in texte for m in _en_liste(attendu)):
                return False
        elif cle == "exclure_mots_cles":
            texte = _texte_complet(persona)
            if any(normaliser(m) in texte for m in _en_liste(attendu)):
                return False
        elif cle == "exclure_ids":
            if persona.get("id") in set(attendu):
                return False
        elif cle.endswith("_contient"):
            valeurs = _en_liste(persona.get(cle[: -len("_contient")]))
            if not any(a in v for a in _en_liste(attendu) for v in valeurs):
                return False
        else:
            valeurs = set(_en_liste(persona.get(cle)))
            if not valeurs.intersection(_en_liste(attendu)):
                return False
    return True


def filtrer(personas, filtre):
    return [p for p in personas if correspond(p, filtre)]


def plafond_repris(n, max_repris):
    """Nombre maximal de personas repris : floor(n * max_repris)."""
    return int(math.floor(n * max_repris + 1e-9))


def tirer(cible, n, precedents, max_repris, graine):
    """Tire au plus n ids dans la cible, uniformément, avec plafond de repris.

    cible : liste de personas (dicts avec "id") ; precedents : ids du tour
    précédent. Tirage uniforme de n ids dans toute la cible (les personas déjà
    vus peuvent donc revenir) ; si plus de floor(n * max_repris) sont repris,
    les repris en trop sont retirés au hasard et remplacés par des nouveaux
    tirés au hasard. Retourne un dict avec ids, nouveaux, repris, complet,
    avertissements.
    """
    rng = random.Random(graine)
    ids_cible = sorted({p["id"] for p in cible})
    deja = set(precedents or [])
    anciens = [i for i in ids_cible if i in deja]
    max_repris_n = plafond_repris(n, max_repris)

    tires = rng.sample(ids_cible, min(n, len(ids_cible)))
    repris = [i for i in tires if i in deja]
    retires = []
    if len(repris) > max_repris_n:
        retires = rng.sample(sorted(repris), len(repris) - max_repris_n)
        gardes = [i for i in tires if i not in set(retires)]
        candidats = [i for i in ids_cible if i not in deja and i not in set(gardes)]
        gardes += rng.sample(candidats, min(len(retires), len(candidats)))
        tires = gardes

    ids = sorted(tires)
    repris = sorted(i for i in ids if i in deja)
    nouveaux = sorted(i for i in ids if i not in deja)

    avertissements = []
    complet = len(ids) == n
    if not complet:
        avertissements.append(
            "Cible trop petite : %d personas tirés au lieu de %d (cible : %d, dont %d "
            "déjà vus au tour précédent ; plafond de repris : %d). Complète la liste de "
            "personas puis relance le tirage." % (len(ids), n, len(ids_cible), len(anciens), max_repris_n))
    return {
        "n_demande": n,
        "ids": ids,
        "nouveaux": nouveaux,
        "repris": repris,
        "repris_retires_au_hasard": sorted(retires),
        "plafond_repris": max_repris_n,
        "taille_cible": len(ids_cible),
        "complet": complet,
        "avertissements": avertissements,
    }


def lire_personas(chemin):
    with open(chemin, encoding="utf-8") as f:
        data = json.load(f)
    if isinstance(data, dict):
        data = data.get("personas", [])
    if not isinstance(data, list):
        raise ValueError("personas.json doit contenir une liste de personas")
    for p in data:
        if "id" not in p:
            raise ValueError("un persona n'a pas d'id : %r" % (p,))
    return data


def lire_precedent(chemin):
    if not chemin:
        return []
    with open(chemin, encoding="utf-8") as f:
        data = json.load(f)
    return data["ids"] if isinstance(data, dict) else list(data)


def main(argv=None):
    p = argparse.ArgumentParser(description="Tire des personas au hasard dans la cible, avec plafond de repris.")
    p.add_argument("--personas", required=True, help="fichier des personas de la session (.produit/personas.json)")
    p.add_argument("--filtre", help="fichier JSON du filtre de cible (absent : tous)")
    p.add_argument("--n", type=int, default=20, help="nombre de personas à tirer (défaut 20)")
    p.add_argument("--precedent", help="fichier JSON du tour précédent (champ ids)")
    p.add_argument("--max-repris", type=float, default=0.3, help="part maximale de repris (défaut 0.3)")
    p.add_argument("--graine", type=int, help="graine du tirage (défaut : aléatoire, notée dans la sortie)")
    p.add_argument("--sortie", help="fichier JSON de sortie (sinon : affichage)")
    p.add_argument("--force", action="store_true", help="écrase un tirage existant (à ne jamais faire pour un tour déjà tiré)")
    p.add_argument("--compter", action="store_true", help="affiche seulement le nombre de personas de la cible")
    args = p.parse_args(argv)

    if not 0 <= args.max_repris <= 1:
        print("Erreur : --max-repris doit être entre 0 et 1.", file=sys.stderr)
        return 2
    if args.n <= 0:
        print("Erreur : --n doit être positif.", file=sys.stderr)
        return 2
    try:
        personas = lire_personas(args.personas)
        filtre = {}
        if args.filtre:
            with open(args.filtre, encoding="utf-8") as f:
                filtre = json.load(f)
        precedents = lire_precedent(args.precedent)
    except (OSError, ValueError) as e:
        print("Erreur : %s" % e, file=sys.stderr)
        return 2

    cible = filtrer(personas, filtre)
    if args.compter:
        print(len(cible))
        return 0

    if args.sortie and os.path.exists(args.sortie) and not args.force:
        print("Erreur : %s existe déjà : un tirage fait fait foi et n'est pas refait. "
              "Relis-le, ou ajoute --force pour l'écraser." % args.sortie, file=sys.stderr)
        return 2

    graine = args.graine if args.graine is not None else random.SystemRandom().randrange(1, 10 ** 9)
    resultat = tirer(cible, args.n, precedents, args.max_repris, graine)
    resultat["graine"] = graine
    resultat["max_repris"] = args.max_repris
    resultat["filtre"] = filtre
    resultat["total_personas"] = len(personas)

    for avert in resultat["avertissements"]:
        print("Attention : " + avert, file=sys.stderr)
    texte = json.dumps(resultat, ensure_ascii=False, indent=2)
    if args.sortie:
        dossier = os.path.dirname(os.path.abspath(args.sortie))
        os.makedirs(dossier, exist_ok=True)
        with open(args.sortie, "w", encoding="utf-8") as f:
            f.write(texte + "\n")
        print("%d personas tirés (%d nouveaux, %d repris), graine %d -> %s" % (
            len(resultat["ids"]), len(resultat["nouveaux"]), len(resultat["repris"]), graine, args.sortie))
    else:
        print(texte)
    return 0


if __name__ == "__main__":
    sys.exit(main())
