# Notation par Semantic Similarity Rating (SSR), calibrée

Méthode de Maier et al. 2025 (PyMC Labs) : au lieu de demander un chiffre à un modèle, on lui fait écrire un avis libre, puis on déduit la note du **sens** de cet avis. La note brute de la méthode est ensuite passée dans une **correspondance calibrée** sur un corpus de référence étiqueté, figée dans `scripts/calibration.json`.

## Principe

1. **Ancres** (`scripts/ancres.json`) : 6 jeux de 5 phrases (échelle de Likert à 5 niveaux, comme l'article), du rejet total à l'enthousiasme maximal. Angles : ressenti, intention d'usage et de paiement, recommandation, expérience, attentes, formulation courte. Les 5 niveaux sont placés sur 1 ; 3,25 ; 5,5 ; 7,75 ; 10.
2. **Embedding** : l'avis et chaque ancre deviennent un vecteur (modèle local). Un avis long est coupé en morceaux d'au plus 60 mots (une phrase plus longue est elle-même recoupée) ; on moyenne leurs vecteurs normalisés.
3. **PMF** par jeu : similarités cosinus avec les 5 ancres, moins la plus petite, puissance 1/T, normalisation (`pmf_ssr`).
4. **Note brute** = espérance de la moyenne des PMF des 6 jeux, sur 1..10.
5. **Note calibrée** = correspondance monotone (régression isotone, interpolation linéaire entre ses points, constante au-delà) appliquée à la note brute. C'est la note à utiliser.
6. **Note du tour** = moyenne des notes calibrées, avec écart-type, intervalle de confiance à 90 %, min, max et distribution.

## Utilisation

```
<py> ssr.py --avis .produit/tour-1 --json --sortie .produit/tour-1/notes.json
```
`<py>` : `py` sous Windows, sinon `python3`. Le modèle et T viennent de `calibration.json` : ne passe ni `--temperature` ni `--modele`. Si on les force, ou si `ancres.json` a changé depuis la calibration, le script l'écrit dans `avertissements` et rend `note_calibree` à `null`, car la correspondance ne vaut que pour ses réglages.

`--avis` prend un dossier (seulement ses `avis-*.md`) ou des fichiers. Autres options : `--calibration`, `--sans-calibration` (notes brutes, MiniLM, T = 0,2, non comparables), `--ancres`, `--epsilon`.

Sortie : en tête `modele`, `temperature`, `calibration_version`, `avertissements` ; par avis `note_brute`, `note_calibree`, `pmf` ; dans `resume` : `moyenne_calibree` (la note du tour), `ecart_type_calibre`, `ic90_calibre` (IC à 90 % de la moyenne, loi de Student, `null` si un seul avis), `min_calibree`, `max_calibree`, `distribution_calibree`, et les mêmes indicateurs bruts pour diagnostic.

## Calibration (figée dans `scripts/calibration.json`, version 1, 2026-12-10)

### Corpus de référence

`scripts/corpus-calibration/` : 76 textes fictifs en français, écrits à la main pour cet usage, indépendants de tout produit testé par /produit. 60 avis (6 par niveau de 1 à 10) sur des produits variés (applis, sites, jeux, services, vidéos, offres, logiciels, box…), 6 à 15 phrases, registres variés (familier, soutenu, fautes légères). S'y ajoutent 6 textes neutres ou sans opinion, 4 hors sujet et 6 avis négatifs sarcastiques (niveaux 1 à 3). Les étiquettes sont dans `labels.json`, les fichiers sont nommés `avis-001.md`…`avis-076.md` dans un ordre mélangé.

### Protocole

- Séparation en deux moitiés stratifiées (par niveau et par catégorie), graine 2026 : 38 textes d'apprentissage, 38 de validation (30 avis et 8 textes spéciaux chacun).
- Grille : 3 modèles × T ∈ {0,1 ; 0,2 ; … ; 1,0} × correspondance (isotone ou linéaire) × avec ou sans les neutres et hors sujet d'apprentissage dans l'ajustement (note 5,5, milieu de l'échelle). Les sarcastiques n'entrent jamais dans l'ajustement.
- Choix **sur l'apprentissage seulement** : validation croisée à 3 plis. Score = erreur absolue moyenne (MAE) des avis hors pli + écart moyen des textes spéciaux hors pli à leur zone. On ne retient que les réglages où l'ordre des ancres est strict, critère indépendant du corpus. La moitié de validation ne sert qu'à mesurer.
- Correspondance finale ajustée sur la moitié d'apprentissage, mesurée sur la validation.

### Résultat retenu

- **Modèle** : `intfloat/multilingual-e5-large` (fastembed, 2,24 Go téléchargés une fois, préfixe « query: » ajouté automatiquement). Durée mesurée : environ 30 s pour 76 textes sur 4 cœurs, chargement compris.
- **T = 0,5**. Correspondance **isotone**, neutres inclus à 5,5. Points (brute → calibrée) : 2,93→1 ; 3,55→2 ; 3,68→3 ; 4,22→3,5 ; 5,21→5,1 ; 5,76→5,17 ; 5,87→5,5 ; 6,25→6 ; 6,83→7 ; 7,29→8 ; 8,00→8,5 ; 8,24→9 ; 8,49→10.
- **Ancres** : 6 jeux de 5 niveaux. Comparaison mesurée sur l'apprentissage ; la validation a aussi été vue (voir ci-dessous). Les 10 niveaux ont été mesurés (même axes, niveaux intermédiaires) : 1 à 4 inversions par jeu pour chaque modèle, sans gain de précision. Les 5 niveaux ont été retenus : 0 inversion avec e5 de T = 0,2 à 0,5.

### Métriques réelles (moitié de validation, 30 avis + 8 textes spéciaux)

| Critère | Seuil | Mesuré | Statut |
|---|---|---|---|
| Spearman (note, niveau) | ≥ 0,9 | 0,962 | atteint |
| MAE de la note calibrée | ≤ 1 | 0,59 (note brute : 1,01) | atteint |
| Avis de niveau 10, moyenne | ≥ 9,3 | 9,34 (de justesse) | atteint |
| Ordre des ancres (chaque jeu noté contre les 5 autres) | strict | 0 inversion sur 6 jeux | atteint |
| Neutres et hors sujet, chacun dans [4,5 ; 6] | 5/5 | 4,55 ; 6,03 ; 5,54 ; 4,97 ; 5,32 (moyenne 5,28) | **non atteint** (1 sur 5 à 6,03) |
| Sarcastiques négatifs ≤ 4 | 3/3 | 6,62 ; 7,10 ; 8,44 | **non atteint** |

Moyenne calibrée par niveau (validation) : 1→1,2 ; 2→2,6 ; 3→3,2 ; 4→3,5 ; 5→4,9 ; 6→6,4 ; 7→7,8 ; 8→8,2 ; 9→7,5 ; 10→9,3. Le niveau 9 est bas à cause d'un avis (réparation de téléphone, 5,7). Sur l'apprentissage : Spearman 0,989, MAE 0,35, niveau 10 = 9,89.

Meilleur réglage de chaque modèle, choisi sur l'apprentissage et mesuré en validation :

| Modèle (taille) | T | Spearman | MAE | Niveau 10 | Neutres/HS hors zone | Sarcastiques > 4 |
|---|---|---|---|---|---|---|
| paraphrase-multilingual-MiniLM-L12-v2 (0,22 Go) | 0,1 | 0,731 | 1,41 | 7,90 | 4/5 | 3/3 |
| paraphrase-multilingual-mpnet-base-v2 (1,0 Go) | 1,0 | 0,912 | 0,87 | 9,32 | 3/5 | 3/3 |
| **multilingual-e5-large (2,24 Go)** | **0,5** | **0,962** | **0,59** | **9,34** | **1/5** | **3/3** |

Score d'apprentissage (MAE en validation croisée + écart des spéciaux) selon T, meilleur des 4 variantes de correspondance :

| T | 0,1 | 0,2 | 0,3 | 0,4 | 0,5 | 0,6 | 0,7 | 0,8 | 0,9 | 1,0 |
|---|---|---|---|---|---|---|---|---|---|---|
| MiniLM | 1,87 | 1,90 | 1,94 | 2,00* | 2,05* | 2,10* | 2,14* | 2,17* | 2,21* | 2,22* |
| mpnet | 1,18* | 1,15* | 1,16* | 1,22* | 1,23* | 1,24* | 1,25* | 1,26* | 1,24 | 1,21 |
| e5-large | 0,73* | 0,63 | 0,57 | 0,55 | **0,55** | 0,55* | 0,57* | 0,58* | 0,59* | 0,59* |

\* au moins une inversion dans l'ordre des ancres (réglage exclu).

Stabilité : avec 4 autres graines de séparation (1 à 4), le choix reste e5-large à T = 0,5. En validation, Spearman va de 0,967 à 0,990, MAE de 0,39 à 0,59, niveau 10 de 9,83 à 10. Neutres ou hors sujet hors zone : 1 à 4 sur 5, souvent de moins de 0,5 point. Sarcastiques au-dessus de 4 : 1 ou 2 sur 3 (3 sur 3 avec la graine 2026 retenue).

Pour comparaison, les anciennes ancres (5 jeux de 10 niveaux) avec e5-large à T = 0,2 donnaient en validation Spearman 0,983 et MAE 0,38. Elles comptaient pourtant 1 à 4 inversions par jeu, et leur score d'apprentissage était moins bon (0,75, mesuré avec une version antérieure du protocole, sans neutres dans l'ajustement). La validation ne départage donc pas nettement les deux jeux d'ancres : le choix repose sur l'ordre des ancres et l'apprentissage. Avec MiniLM à T = 0,2 et sans calibration (réglage précédent), un avis de niveau 10 obtenait 7,8 en moyenne : la cible de 9/10 était hors d'atteinte.

### Critères non atteints : décision

- **Sarcasme** : aucun modèle testé ne le détecte. Les avis ironiques empruntent le vocabulaire positif (« bravo », « quelle merveille ») et sont notés de 6,6 à 8,4, voire plus haut avec MiniLM et mpnet. C'est une limite connue des embeddings, qu'on ne corrige pas en retouchant les ancres pour ce corpus (ce serait du surajustement). Conséquence : un avis sarcastique gonfle la note. À lire dans les avis, pas dans le chiffre.
- **Neutres et hors sujet** : en moyenne au milieu de l'échelle (5,28), mais pas tous dans [4,5 ; 6] (un à 6,03 ici, jusqu'à 4 sur 5 hors zone selon la graine). On garde le meilleur compromis mesuré, e5-large avec les neutres dans l'ajustement, sans ajustement à la main.
- **Avis maximal ≥ 9,3** : atteint de justesse (9,34) sur cette graine, entre 9,83 et 10 sur les autres.

### Essai hors corpus (7 avis écrits après la calibration, non utilisés pour la régler)

Très négatif 1,2 ; mitigé 5,0 ; positif avec réserves 6,5 ; texte descriptif neutre 6,3 ; **enthousiaste maximal 8,6** ; **récit de vacances au ton joyeux, sans rapport avec le produit, 8,2** ; **sarcastique 8,4**. Les métriques du corpus sont donc **optimistes** : le corpus est petit et écrit par un seul auteur. Un enthousiasme maximal n'atteint pas toujours 9, et un texte hors sujet au ton positif est noté haut, car la méthode mesure le ton.

## Modèle et installation

- `intfloat/multilingual-e5-large` via `fastembed` : local, gratuit, sans clé d'API, 2,24 Go téléchargés une fois. Cache : `$FASTEMBED_CACHE_PATH`, sinon `~/.cache/fastembed`. Si `fastembed` manque mais `sentence-transformers` est installé, le script l'utilise.
- Installation : `<py> -m pip install fastembed`. Si pip répond « externally-managed-environment » : `--user`, ou un environnement virtuel (`python3 -m venv .venv-ssr`) dont on utilise le Python pour lancer `ssr.py`.
- Sans `fastembed` ou sans réseau pour le modèle, il n'y a pas de note calibrée : le dire avec la sortie exacte.

## Recalibrer

Seulement si l'on change les ancres, le modèle ou le corpus, et jamais pendant une session /produit : la note ne serait plus comparable d'un tour à l'autre.

```
python3 ssr.py --calibrer corpus-calibration            # 3 modèles candidats (environ 3,5 Go)
python3 ssr.py --calibrer corpus-calibration --modele intfloat/multilingual-e5-large
python3 -B -m unittest test_ssr test_calibration        # SSR_TEST_TELECHARGER=1 pour autoriser le téléchargement
```
La commande réécrit `calibration.json`. `test_ssr` échoue si `ancres.json` ou le corpus ont changé sans recalibration. Pour enrichir le corpus : ajouter des `avis-NNN.md` et leurs étiquettes dans `labels.json`, sans regarder les notes avant d'étiqueter.

## Limites (à rappeler dans le compte rendu)

- Les avis viennent de personas **simulés** par un modèle de langage, pas de vrais utilisateurs : ils ne remplacent ni une étude ni des retours réels.
- La note **dépend de la composition des personas**. Le tempérament imposé à chaque fiche (critique, enthousiaste, pressé…) et la répartition tirée pèsent autant que le produit. Deux tours ne se comparent qu'à protocole constant (même procédure de tirage, même calibration).
- La calibration vient d'un corpus de 76 textes écrits par un seul auteur. Les métriques sont optimistes (voir l'essai hors corpus) : la valeur **absolue** est indicative, la **progression** à protocole constant est plus fiable. L'IC à 90 % de la moyenne donne l'incertitude due au nombre d'avis, pas celle de la calibration.
- La méthode mesure le **ton**, pas la justesse ni le sujet. Un avis sarcastique ou un texte hors sujet au ton enjoué est noté trop haut ; un avis poli mais plein de réserves peut l'être aussi.
- Haut de l'échelle : en validation, les avis de niveau 9 valent 7,5 en moyenne et ceux de niveau 10 valent 9,3. Une moyenne de 9/10 exige que presque tous les avis soient d'un enthousiasme sans réserve. Le haut de l'échelle est très sensible : des notes brutes de 8,2 à 8,5 deviennent 9 à 10 une fois calibrées.
- Interdit : adapter le produit aux ancres ou au script (mots enthousiastes plaqués), choisir les avis, changer T, le modèle, les ancres, la calibration ou la cible après avoir vu une note.
