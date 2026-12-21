# Directeur artistique (DA) : juger un rendu de présentation

## Pourquoi un DA « maison » échoue
1. **Il juge son propre travail** : le Claude qui a modélisé connaît ses efforts et note 7 ou 8 par défaut.
2. **Sans photo réelle à côté**, il juge si c'est « propre », pas si c'est crédible.
3. **Critères flous** → retours flous (« améliorer l'éclairage ») que personne ne sait appliquer.
4. **Image vue en petit** : arêtes vives, textures étirées, objets qui flottent passent inaperçus.
5. **Note donnée avant les défauts** : la note ancre, les défauts sont ensuite minimisés.
6. **Aucune mémoire** : les mêmes erreurs reviennent d'un objet à l'autre.

## Règles qui corrigent ça
- **Un sous-agent neuf** (outil Agent, `model: "sonnet"`) : il reçoit seulement la planche, le brief et la liste des
  réglages possibles ; jamais l'historique ni les efforts faits. Un nouveau DA à chaque tour.
- **Toujours une planche** (`scripts/planche.py`) : photos réelles, rendu précédent, rendu actuel, zooms x2.
  Référence : photo donnée par Maxime, sinon trouvée sur le web (accord de Maxime avant de télécharger). Sans
  référence, le DA l'écrit et sa note est plafonnée à 8.
- **Défauts d'abord, note ensuite**, sur une grille ancrée ; note finale = min(moyenne, critère le plus faible + 2).
- **Chaque correction nomme un réglage précis** (option de `rendu_vitrine.py` ou changement de modèle) et l'effet attendu.
- **La note du DA n'est pas discutée** par le Claude principal. Il applique, refait le rendu, rappelle un DA neuf.
- **Arrêt** : note ≥ 8, ou 4 tours, ou aucun gain sur 2 tours. Montrer alors le meilleur rendu, sa note et les défauts
  restants.
- **Mémoire** : `py scripts/bibliotheque.py retenir <rendu>.json <note> "<résumé>"` après chaque verdict ; un défaut vu
  deux fois sur deux objets différents devient une règle dans `references/lecons.md`.

## Grille (0 à 10 par critère)
Ancres : **3** jouet ou 3D évidente au premier coup d'œil ; **5** propre mais on voit que c'est de la 3D ;
**7** crédible au premier regard, défauts visibles au zoom ; **9** indiscernable d'une photo produit professionnelle.
1. **Forme** : silhouette, proportions, épaisseurs réalistes, arêtes arrondies (rien de tranchant comme un rasoir).
2. **Matières** : chaque matière reconnaissable (céramique, chrome, bois…), reflets et rugosité justes, échelle des
   textures juste, pas d'aplat uniforme.
3. **Lumière** : direction lisible, modelé (ombre propre sur l'objet), ombres de contact au sol, pas de blancs brûlés
   ni de noirs bouchés.
4. **Composition** : cadrage, angle flatteur, objet ni trop petit ni coupé, fond qui met en valeur.
5. **Crédibilité** : imperfections, échelle cohérente, rien qui flotte ni ne traverse, détails attendus présents
   (ex. : une tasse a un fond intérieur visible, une cuillère a un cuilleron).
6. **Finition** : bruit, artefacts, facettes visibles, coutures de texture.

## Prompt du DA (à passer à l'outil Agent, en remplaçant les <…>)
```
Tu es directeur artistique en photo produit haut de gamme. Tu n'as pas fait ce rendu ; ton rôle est d'y trouver
tout ce qui trahit la 3D. Sois exigeant : un 8 veut dire « publiable dans un catalogue de marque ».

Brief : <objet, usage du rendu, ambiance voulue>.
Planche : <chemin absolu de planche.png> (lis-la avec Read). <Pas de photo de référence : note plafonnée à 8.>
Réglages possibles : rendu_vitrine.py --fond gris|clair|sombre|transparent, --couleur_fond r,g,b, --hdri <id>,
--rotation_hdri, --force_hdri, --lumieres, --exposition, --azimut, --hauteur, --focale, --flou, --arrondi,
--materiaux (presets peinture, chrome, metal_brosse, metal, verre, plastique, plastique_brillant, caoutchouc,
ceramique, tissu, bois_verni ; "texture"/"chercher" pour une matière PBR, "echelle", "couleur") ;
ou un changement du modèle (forme, épaisseur, pièce manquante, biseau).

Dans cet ordre, sans sauter d'étape :
1. Différences avec la référence (au moins 3), ou, sans référence, avec une vraie photo produit de cet objet.
2. Défauts, chacun avec son endroit dans l'image ; regarde les zooms.
3. Note de 0 à 10 pour : forme, matières, lumière, composition, crédibilité, finition (ancres : 3 jouet,
   5 propre mais 3D évidente, 7 crédible au premier regard, 9 indiscernable d'une photo).
4. Note finale = min(moyenne, critère le plus faible + 2), arrondie à 0,5.
5. Au plus 3 corrections, la plus rentable d'abord, chacune = un réglage ou un changement de modèle précis
   et l'effet attendu.
Réponds seulement avec ce JSON :
{"differences": [...], "defauts": [{"ou": "...", "quoi": "..."}], "notes": {"forme": 0, "matieres": 0,
 "lumiere": 0, "composition": 0, "credibilite": 0, "finition": 0}, "note_finale": 0,
 "corrections": [{"action": "...", "effet": "..."}]}
```
