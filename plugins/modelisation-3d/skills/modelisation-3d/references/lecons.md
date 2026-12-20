# Leçons des échecs passés (projet Pulsar Libre, véhicules 3D, décembre 2026)

Trois designers ont été renvoyés pour ces erreurs. Chacune est devenue une règle.

1. **Coque d'un seul tenant.** Une carrosserie monobloc ne se règle ni ne se répare. Règle : chaque pièce (capot,
   pare-chocs, portière, vitre, aile, roue) est un objet séparé, origine au point d'attache, taille (x, y, z) et rotation
   réglables ; les voisines se recalent par un graphe d'attaches.
2. **Changer une pièce casse le véhicule.** Règle : un test agrandit et tourne une pièce par objet et mesure sur la
   géométrie (pas sur une copie des données) : jeu de 2 cm au plus, rien de flottant, rien de traversant, roues dans
   leur passage, rien sous le sol.
3. **« Boîte posée ».** Cabines et camions cubiques, panneau plaqué sur un flanc. Règle : chaque panneau suit la courbe
   de la carrosserie voisine ; silhouette d'abord (ombres de profil comparées entre modèles, 15 % d'écart au moins).
4. **Proportions et bugs grossiers.** Nez sous le bas de caisse, pneus hors de l'aile, roues trop grandes, réservoir
   massif. Règle : contrôle automatique des cotes et vue de profil regardée à chaque passe.
5. **Détail mal placé.** Des centaines de vis invisibles mais 1 000 triangles pour la carrosserie. Règle : le budget va
   d'abord à la silhouette ; le détail vient de vraies pièces lisibles (moteur, intérieur, charnières) et des
   matériaux (normales, usure), jamais de micro-vis.
6. **Montré sans comparaison.** Règle : avant de montrer, planche des nouveaux rendus à côté des rendus refusés.
7. **Outil imposé ignoré.** Si Maxime choisit un outil (Unreal, Blender…), on l'utilise ; si c'est impossible, on le dit.
8. **Noms en double.** Deux pièces de même nom (« Echappement ») ont fait reprendre les mêmes sous-pièces deux fois.
   Règle : noms uniques vérifiés par le test, erreur claire sinon.
9. **Test qui ne prouve rien.** Un test qui compare une donnée à sa propre copie reste vert sur un modèle faux. Règle :
   chaque contrôle mesure le maillage produit ; essayer de le faire échouer avec un défaut volontaire.
10. **Rendu de présentation jugé par son auteur** (essai de la tasse, 2026-12-20). Le Claude qui modélise trouvait
    ses rendus « propres » ; un DA neuf a mis 4/10 (mug générique, soucoupe en palet, cuillère en barre), puis 5/10.
    Règle : le jugement vient toujours d'un sous-agent neuf avec la grille de `directeur-artistique.md`.
11. **Héros trop petit** : deux verdicts de suite ont reproché un produit petit, collé en haut, noyé dans le décor.
    Règle : `rendu_vitrine.py --cadrer "<objets héros>"` dès qu'il y a un support ou un décor.
12. **Pièce fine cachée** : la cuillère de la tasse passait sous la soucoupe, seul le cuilleron se voyait. Règle :
    vérifier dans le rendu de présentation que chaque pièce nommée est lisible, pas seulement dans les 4 vues.
