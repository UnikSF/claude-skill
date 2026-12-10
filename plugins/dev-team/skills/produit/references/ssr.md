# Notation par Semantic Similarity Rating (SSR)

Méthode de Maier et al. 2025 (PyMC Labs) : au lieu de demander un chiffre à un modèle, on lui fait écrire un avis libre, puis on déduit la note du **sens** de cet avis. Les avis sont plus naturels, et la note a une distribution, pas seulement une valeur.

## Principe

1. **Ancres** : 10 phrases par jeu, de « 1 = rejet total » à « 10 = j'adore, j'achète, je recommande sans hésiter » (`scripts/ancres.json`, 5 jeux).
2. **Embedding** : l'avis et chaque ancre deviennent un vecteur (modèle local).
3. **Similarité** : cosinus entre l'avis et chacune des 10 ancres d'un jeu.
4. **PMF** : on soustrait la plus petite similarité, on met à la puissance 1/T, on normalise. Résultat : une probabilité par note de 1 à 10 (`pmf_ssr` dans `ssr.py`).
5. **Note de l'avis** = espérance de la PMF (moyenne des notes pondérée par les probabilités). Les PMF des 5 jeux d'ancres sont moyennées avant l'espérance.
6. **Note du tour** = moyenne des notes des avis, avec écart-type, min, max et distribution des notes arrondies.

Un avis plus long que le modèle ne lit est coupé en morceaux d'environ 60 mots ; on moyenne leurs vecteurs (sinon la fin de l'avis serait perdue).

## Commande

```
py ssr.py --avis .produit/tour-1 --temperature 0.2 --json
```
`python3` à la place de `py` hors Windows. `--avis` accepte un dossier (tous les `.md`) ou des fichiers. Autres options : `--ancres autre.json`, `--modele`, `--epsilon`. Sortie : une note par avis, puis moyenne, écart-type et distribution.

## Température T

`p ∝ (similarité − minimum)^(1/T)`. T grand : PMF plate, notes tassées vers 5,5. T petit : PMF pointue, notes plus étalées. T = 0 : un pic sur l'ancre la plus proche. Valeur d'origine de la méthode : 1.

Constat fait avec le modèle local léger (MiniLM) sur trois avis fictifs (très négatif, neutre, enthousiaste), mêmes ancres : à T = 1, les notes sont 4,1 / 5,8 / 7,3 (ordre juste, mais tassé ; une cible de 9/10 serait presque inatteignable) ; à T = 0,2 : 2,9 / 5,5 / 8,6. Le skill utilise donc **T = 0,2**, **le même à tous les tours et noté dans l'état** : on ne change jamais T en cours de route pour atteindre la cible.

## Modèle d'embedding

- Défaut : `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` via `fastembed` (local, gratuit, environ 220 Mo téléchargés une fois, aucune clé d'API). Nom vérifié dans `TextEmbedding.list_supported_models()` de fastembed 0.9.
- Plus fin mais plus lourd : `sentence-transformers/paraphrase-multilingual-mpnet-base-v2` (environ 1 Go). Changer de modèle change l'échelle des notes : le même modèle pour tous les tours.
- Repli : si `fastembed` est absent mais `sentence-transformers` installé, le script l'utilise.
- Jamais d'API payante.

## Installation

```
py -m pip install fastembed
python3 -m pip install fastembed
```
Sans `fastembed`, `ssr.py` s'arrête avec un message d'installation. Si le réseau empêche le téléchargement du modèle : le dire, avec la sortie exacte, et conclure NON VERT « outil de notation indisponible ».

## Limites (à rappeler dans le compte rendu)

- Les avis viennent de personas **simulés** par un modèle de langage, pas de vrais utilisateurs : ils ne remplacent ni une étude ni des retours réels.
- La valeur **absolue** de la note est indicative (elle dépend du modèle d'embedding, des ancres et de T). La **progression** d'un tour à l'autre, à protocole constant, est plus fiable.
- 20 avis par tour : l'écart-type dit la dispersion. Une différence de quelques dixièmes entre deux tours peut venir du tirage.
- La méthode mesure le ton de l'avis, pas sa justesse : un avis poli mais plein de réserves peut être noté trop haut.
- Interdit : adapter le produit aux ancres ou au script (mots enthousiastes plaqués), choisir les avis, changer T, les ancres ou la cible après avoir vu une note.
