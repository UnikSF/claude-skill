#!/usr/bin/env python3
"""Notation par Semantic Similarity Rating (SSR).

Méthode : Maier et al. 2025 (PyMC Labs). Chaque avis libre est comparé, par
similarité cosinus entre embeddings, à des phrases d'ancrage (une par note de
1 à 10). On soustrait le minimum, on normalise (avec une température T) pour
obtenir une PMF sur 1..10, et la note est l'espérance de cette PMF. Plusieurs
jeux d'ancres sont moyennés.

Usage :
    py ssr.py --avis .produit/tour-1 [--ancres ancres.json] [--temperature 1.0]
              [--modele NOM] [--json]
    py ssr.py --avis avis-P001.md avis-P002.md --json

Modèle d'embedding local et gratuit (fastembed). Aucune clé d'API.
Installation : py -m pip install fastembed   (ou python3 -m pip install fastembed)
"""

import argparse
import json
import math
import os
import re
import sys

MODELE_DEFAUT = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
ANCRES_DEFAUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ancres.json")
NOTES = list(range(1, 11))
MAX_MOTS_MORCEAU = 60

MESSAGE_INSTALL = (
    "Erreur : le module 'fastembed' est absent (outil de notation local et gratuit).\n"
    "Installe-le avec l'une de ces commandes :\n"
    "    py -m pip install fastembed\n"
    "    python3 -m pip install fastembed\n"
    "Le premier lancement télécharge le modèle d'embedding (environ 220 Mo)."
)


# --------------------------------------------------------------------------
# Partie pure (sans modèle) : testée par test_ssr.py
# --------------------------------------------------------------------------

def pmf_ssr(sims, temperature=1.0, epsilon=0.0):
    """PMF sur les notes 1..len(sims) à partir des similarités avec les ancres.

    sims : similarités cosinus avec l'ancre de la note 1, puis 2, etc.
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
    poids = [d ** puissance if d > 0 else 0.0 for d in decalees]
    total = sum(poids)
    if total == 0.0 or math.isinf(total):
        # débordement numérique (T très petit) : on se rabat sur le pic
        return pmf_ssr(sims, 0.0, epsilon)
    return [p / total for p in poids]


def esperance(pmf, notes=None):
    """Espérance de la PMF sur les notes (1..n par défaut)."""
    if notes is None:
        notes = list(range(1, len(pmf) + 1))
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
    """Note d'un avis : PMF moyenne sur tous les jeux d'ancres et espérance.

    jeux_vecteurs_ancres : liste de jeux ; chaque jeu = liste de 10 vecteurs.
    Retourne (note, pmf_moyenne).
    """
    pmfs = []
    for jeu in jeux_vecteurs_ancres:
        sims = [cosinus(vecteur_avis, v) for v in jeu]
        pmfs.append(pmf_ssr(sims, temperature, epsilon))
    pmf = moyenne_pmf(pmfs)
    return esperance(pmf), pmf


def resume_notes(notes, pmfs=None):
    """Moyenne, écart-type (échantillon, 0 si un seul avis), min, max, distribution."""
    n = len(notes)
    if n == 0:
        raise ValueError("aucune note")
    moy = sum(notes) / n
    ecart = math.sqrt(sum((x - moy) ** 2 for x in notes) / (n - 1)) if n > 1 else 0.0
    distribution = {str(k): 0 for k in NOTES}
    for x in notes:
        distribution[str(min(10, max(1, int(round(x)))))] += 1
    resume = {
        "n": n,
        "moyenne": moy,
        "ecart_type": ecart,
        "min": min(notes),
        "max": max(notes),
        "distribution_notes_arrondies": distribution,
    }
    if pmfs:
        resume["pmf_moyenne"] = moyenne_pmf(pmfs)
    return resume


def decouper(texte, max_mots=MAX_MOTS_MORCEAU):
    """Découpe un texte en morceaux de phrases d'au plus max_mots mots.

    Les modèles d'embedding tronquent les textes longs ; un avis de 8 à 15
    phrases est donc embeddé par morceaux, dont on fait la moyenne.
    """
    phrases = [p.strip() for p in re.split(r"(?<=[.!?…])\s+|\n+", texte) if p.strip()]
    morceaux, courant, compte = [], [], 0
    for phrase in phrases:
        mots = len(phrase.split())
        if courant and compte + mots > max_mots:
            morceaux.append(" ".join(courant))
            courant, compte = [], 0
        courant.append(phrase)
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
    """Lit ancres.json : {"jeux": [{"nom": ..., "phrases": [10 phrases]}]}
    (ou directement une liste de listes de 10 phrases)."""
    with open(chemin, encoding="utf-8") as f:
        data = json.load(f)
    jeux = data["jeux"] if isinstance(data, dict) else data
    resultat = []
    for i, jeu in enumerate(jeux):
        if isinstance(jeu, dict):
            nom, phrases = jeu.get("nom", "jeu%d" % (i + 1)), jeu["phrases"]
        else:
            nom, phrases = "jeu%d" % (i + 1), jeu
        if len(phrases) != 10:
            raise ValueError("le jeu d'ancres '%s' doit avoir 10 phrases (en a %d)" % (nom, len(phrases)))
        resultat.append((nom, phrases))
    if not resultat:
        raise ValueError("aucun jeu d'ancres")
    return resultat


def lister_avis(chemins):
    """Développe dossiers et fichiers en liste triée de fichiers .md."""
    fichiers = []
    for c in chemins:
        if os.path.isdir(c):
            for racine, _, noms in os.walk(c):
                for nom in noms:
                    if nom.lower().endswith(".md"):
                        fichiers.append(os.path.join(racine, nom))
        elif os.path.isfile(c):
            fichiers.append(c)
        else:
            raise FileNotFoundError("avis introuvable : %s" % c)
    return sorted(fichiers)


# --------------------------------------------------------------------------
# Embedding (nécessite fastembed ou sentence-transformers)
# --------------------------------------------------------------------------

def fabriquer_embedder(modele):
    """Retourne une fonction textes -> liste de vecteurs (listes de float)."""
    try:
        from fastembed import TextEmbedding
    except ImportError:
        TextEmbedding = None
    if TextEmbedding is not None:
        try:
            moteur = TextEmbedding(model_name=modele)
        except ValueError as e:
            raise SystemExit(
                "Erreur : modèle '%s' non géré par fastembed (%s).\n"
                "Modèles disponibles : python3 -c \"from fastembed import TextEmbedding; "
                "print([m['model'] for m in TextEmbedding.list_supported_models()])\"" % (modele, e))
        return lambda textes: [list(map(float, v)) for v in moteur.embed(list(textes))]
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError:
        raise SystemExit(MESSAGE_INSTALL)
    moteur = SentenceTransformer(modele)
    return lambda textes: [list(map(float, v)) for v in moteur.encode(list(textes))]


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


def noter(fichiers, ancres, temperature, modele, epsilon=0.0):
    embedder = fabriquer_embedder(modele)
    jeux = [[vecteur_texte(p, embedder) for p in phrases] for _, phrases in ancres]
    resultats, pmfs = [], []
    for chemin in fichiers:
        with open(chemin, encoding="utf-8") as f:
            texte = nettoyer_avis(f.read())
        if not texte:
            raise ValueError("avis vide : %s" % chemin)
        note, pmf = note_avis(vecteur_texte(texte, embedder), jeux, temperature, epsilon)
        resultats.append({"fichier": chemin, "note": note, "pmf": pmf})
        pmfs.append(pmf)
    resume = resume_notes([r["note"] for r in resultats], pmfs)
    return {
        "modele": modele,
        "temperature": temperature,
        "jeux_ancres": [nom for nom, _ in ancres],
        "avis": resultats,
        "resume": resume,
    }


def afficher(sortie):
    print("Modèle : %s | température : %s | jeux d'ancres : %s" % (
        sortie["modele"], sortie["temperature"], ", ".join(sortie["jeux_ancres"])))
    for r in sortie["avis"]:
        print("%5.2f  %s" % (r["note"], r["fichier"]))
    s = sortie["resume"]
    print("-" * 40)
    print("Avis notés : %d" % s["n"])
    print("Note moyenne : %.2f / 10" % s["moyenne"])
    print("Écart-type : %.2f (min %.2f, max %.2f)" % (s["ecart_type"], s["min"], s["max"]))
    print("Distribution des notes arrondies :")
    for k in NOTES:
        c = s["distribution_notes_arrondies"][str(k)]
        print("  %2d : %s %d" % (k, "#" * c, c))


def main(argv=None):
    p = argparse.ArgumentParser(description="Note des avis libres par Semantic Similarity Rating (SSR).")
    p.add_argument("--avis", nargs="+", required=True,
                   help="dossier(s) ou fichier(s) .md d'avis")
    p.add_argument("--ancres", default=ANCRES_DEFAUT, help="fichier JSON des jeux d'ancres")
    p.add_argument("--temperature", type=float, default=1.0, help="température T (défaut 1.0)")
    p.add_argument("--epsilon", type=float, default=0.0, help="epsilon de la PMF (défaut 0)")
    p.add_argument("--modele", default=MODELE_DEFAUT, help="modèle d'embedding (défaut : %(default)s)")
    p.add_argument("--json", action="store_true", help="sortie JSON")
    args = p.parse_args(argv)

    try:
        fichiers = lister_avis(args.avis)
        if not fichiers:
            print("Erreur : aucun fichier .md d'avis trouvé.", file=sys.stderr)
            return 2
        ancres = charger_ancres(args.ancres)
        sortie = noter(fichiers, ancres, args.temperature, args.modele, args.epsilon)
    except (OSError, ValueError, KeyError) as e:
        print("Erreur : %s" % e, file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(sortie, ensure_ascii=False, indent=2))
    else:
        afficher(sortie)
    return 0


if __name__ == "__main__":
    sys.exit(main())
