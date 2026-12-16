# Règles d'interface (à lire pour une tâche d'interface seulement)

Référence unique pour tout ce qui s'affiche : application, site, composant. Les autres fichiers renvoient ici (règle 6 de `contexte.md`). Au-delà de 200 lignes, couper en `regles-ui.md` et `site-livre.md`.

Origine : veille Instagram de décembre 2026. Chaque règle donne son statut et sa source (identifiant de fiche, dans `veille-reels/.projet/comptes/<compte>/<id>.md`). **Vérifié** : confronté à un calcul, une doc ou une norme (le 2026-12-16 ou dans la fiche). **À vérifier** : conseil plausible d'une vidéo ; l'appliquer s'il aide, ne pas le citer comme un fait. **Ajout du rédacteur** : idée courante, sans fiche, à juger à l'usage. Les chiffres de vues, les noms de styles d'affiches et les schémas manipulateurs sont écartés.

## Outil et contrôle
- Le plugin officiel `frontend-design` est présent dans `claude-plugins-official` (**vérifié** le 2026-12-16 ; 0xloucash `Dd2HjeRoGXM`). Non activé : c'est la décision de l'utilisateur ; sans lui, ces règles suffisent.
- Après avoir généré une interface, lire l'arbre d'accessibilité (`read_page`) pour vérifier qu'un contrôle a le bon rôle et un nom parlant ; vérifier aussi que les marges d'une icône près d'un coin arrondi sont égales des deux côtés. Méthode reproductible (ariakitjs `DfvCqx0CtHO`).

## Forme et espacement
- Rayons concentriques : rayon intérieur = rayon extérieur − bordure − marge ; deux coins de même rayon décalés de 4 px laissent un vide d'environ 5,66 px dans le coin. **Vérifié par calcul** (ariakitjs `DgVq7kDSK1N`, `DgQKpAKllsN`).
- Rembourrage d'un bouton : côtés = haut/bas + (hauteur de ligne − hauteur de capitale) / 2 (`padding-inline = padding-block + (1lh - 1cap) / 2`), pour que le texte paraisse centré ; arithmétique vérifiée, unités `lh` et `cap` récentes, support à vérifier (ariakitjs `DgbZ9n4ResX`, `DgDQ5J-iddN`).
- Icône à côté d'un texte sur plusieurs lignes : centrée sur la première ligne (`margin-block: calc((1lh - taille) / 2)`), pas au milieu du bloc ; raisonnement vérifié par la géométrie (ariakitjs `DgJCtjkCLIQ`).
- Pas de zone morte : l'espace d'un `gap` ou d'une marge entre deux liens n'est pas cliquable ; agrandir la zone du lien (pseudo-élément `::before` décalé de l'espace) plutôt que d'y renoncer (ariakitjs `DgpxtjKIS_q`, méthode vérifiée).
- Tolérance au survol : un sous-menu ne se ferme pas quand le pointeur passe de son parent à lui ; technique du triangle de sécurité (un délai fixe retarde aussi les fermetures voulues) (ariakitjs `DgdtYwuCZlV`).
- Listes défilantes : bords en fondu (`mask-image`), `scroll-padding` pour que l'élément focalisé ne passe pas sous le fondu ; animations pilotées par le défilement (`animation-timeline`) au support inégal, à vérifier avant usage (ariakitjs `Df0BXjQi2MW`, `DgX5GxIFg6V`).
- Espacements, échelle typographique et rayons suivent une échelle fixe du produit, pas des valeurs au cas par cas (aiwithremy `DeO1JDpx2Lc`, à vérifier). Valeurs de l'échelle : ajout du rédacteur, à décider par produit.

## Interaction et états
- Actions destructives (fermer, supprimer) visibles en permanence, jamais seulement au survol (pas de survol au doigt ; `@media (hover: hover)` distingue) ; largeur minimale pour que l'étiquette ne bouge pas quand la croix apparaît (ariakitjs `DgNkLyhvAyp`, raisonnement vérifié).
- Un seul style d'action principale : l'accent est réservé à l'action principale et aux éléments cliquables (ayoships `Dd-o8qwRHYh`, **à vérifier** ; à contrôler aussi dans le design système d'Ugreen, non fait ici).
- État actif d'un menu à deux signaux (forme ou barre en plus de la couleur), avec `aria-current="page"` (la partie ARIA est un ajout de la fiche) ; état sélectionné jamais par la couleur seule, par exemple une coche (ariakitjs `Df5keXnClXV`, `DUYGM6cgn6v` ; WCAG 1.4.1, **à vérifier** sur w3.org).
- Infobulles : un bouton sans texte visible a aussi un nom accessible (`aria-label`, WCAG 4.1.2) ; le contenu au survol ou au focus se masque par Échap et reste affiché quand le pointeur passe dessus (WCAG 1.4.13) (ariakitjs `De-LUhlilOq`, **à vérifier**).
- Messages d'erreur : sous le champ, disent quoi corriger et donnent un exemple de format valide ; reliés au champ par `aria-describedby` et `aria-invalid` (ariakitjs `De5-5CbiOaq`, **à vérifier**).
- Focus visible : jamais `outline: none` sans repli (`:focus-visible`) ; ajout du rédacteur appuyé sur le détail « polish » de charles `Dg2mDu4Rx75` (**à vérifier**).
- Animation : respecter `@media (prefers-reduced-motion: reduce)` ; nombres animés en `font-variant-numeric: tabular-nums` (ariakitjs `Dg2_u4BIeNN`, charles `DgQVS1SR235`, `Df2jIVJxcTM`, **à vérifier** ; ces deux fonctionnalités CSS existent, vérifié par la fiche).

## Contraste et couleur
- Bord d'une case à cocher ou d'un contrôle : au moins 3:1 contre la surface voisine, à mesurer sur chaque surface (claire, sombre, danger) (WCAG 1.4.11, **vérifié** ; ariakitjs `DfUSlPFiE8y`).
- Palette : fond 60 %, secondaire 30 %, accent 10 % réservé à l'action principale ; contraste WCAG contrôlé (charles `DgA1lE8xWcG`, `DfsTwyAxO_N`, `DfuhfgpRQxa`, `DfzqwB3y0vS`, **à vérifier** : repère de départ, pas une règle).

## CSS à surveiller
- Hauteur plein écran : `100svh` ou `100dvh` plutôt que `100vh` (conventions notées vérifiées par la synthèse de charles `Dg2mDu4Rx75`).
- Pas de défilement horizontal de page ; chercher l'élément qui déborde (même source, **à vérifier**).
- Propriété CSS récente (`corner-shape`, `border-shape`, `contrast-color()`, `lh`, `cap`, `interpolate-size`, absent de Firefox selon charles) : prévoir un repli et vérifier la prise en charge sur MDN avant usage (ariakitjs `DUCrke2AgAl`).
- Autres détails « polish » : la synthèse en annonce vingt (charles `Dg2mDu4Rx75`) ; seuls ceux ci-dessus sont repris. Lire la fiche pour le reste.

## Vocabulaire des effets (pour demander précisément à un agent ; définitions du rédacteur)
- Typographie : crénage (espace entre deux lettres), interligne, hauteur d'x, zone de sécurité, veuve (ligne orpheline en fin de bloc) (charles `Dfh24cUh4KF`).
- Verre cannelé (fond à rainures verticales, `DffEWqKhKWo`) ; verre liquide, dont la variante « texte lisible d'abord » à flou léger (`Dgfx4aiRZ6m`).
- Micro-interactions : squelette de chargement, secousse d'erreur, coche de succès, confettis (`Dg0WMxQxsHx`) ; parallaxe, compte progressif, machine à écrire (`DgYO7KYRrdQ`).
- Ne rien copier de sites existants ; un effet expérimental (HTML-in-Canvas : Chrome seulement) ne va pas en production.

## Polices et bibliothèques
- Polices libres dont la licence commerciale a été lue (Google Fonts, Fontshare, Font Squirrel), deux au plus, une pour les titres et une pour le texte (emilie_rouchy `Dfgp8QNMfU1`, **à vérifier** pour chaque police).
- Bibliothèque ou effet : lire la licence ; par exemple « Pokémon Cards CSS » est en GPL-3.0 (charles `DgAxaTNR1QZ`, `Df7mTtgxcId`, **à vérifier**) ; un composant expérimental n'est pas livré tel quel.

## Liste « site livré » (avant de dire qu'un site est fini)
- Aucun faux avis ni faux chiffre ; domaine et favicon ; page de confidentialité, conditions, cookies seulement si le site collecte (0xloucash `Dd2HjeRoGXM`, `DdeUqM6oXri`). Textes légaux « à faire valider par un professionnel » ; les mentions légales propres à la France sont un ajout du rédacteur, sans fiche.
- Visibilité : Search Console (compte de l'utilisateur) et plan de site, noms de fichiers et `alt` des images (seth `Dgbo6WGMYLS`) ; `robots.txt` et contenu lisible sans JavaScript (aiwithremy `DeMoc7MxFPx`).
- Accessibilité : textes alternatifs, contrastes (0xloucash `DdeUqM6oXri`).
- HTTPS, titre et description par page : ajout du rédacteur.

## Défauts d'une interface sans choix (aiwithremy `DeO1JDpx2Lc`, chrome `DfKJlcQxc5c`, **à vérifier** : opinions, sans mesure)
Dégradé violet-bleu, cartes imbriquées, police par défaut, serif italique par défaut, espacement et échelle typographique non réglés, couleurs trop nombreuses. Remède : donner à l'agent une police, des jetons de couleur et des captures de référence, puis s'y tenir.

Écartés : tri des avis par note, FOMO, récompense variable, difficulté truquée, effet Zeigarnik, noms de styles d'affiches (E19, E20, E26).
