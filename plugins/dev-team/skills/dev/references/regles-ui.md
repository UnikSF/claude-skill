# Règles d'interface (à lire pour une tâche d'interface seulement)

Référence unique pour tout ce qui s'affiche : application, site, composant. Les autres fichiers renvoient ici (règle 6 de `contexte.md` : une règle à un seul endroit). Au-delà de 200 lignes, couper en `regles-ui.md` et `site-livre.md`.

Origine : veille Instagram de décembre 2026 (comptes de développeurs et de designers). Chaque règle porte son statut : **vérifié** (confronté à une doc ou à une norme le 2026-12-16) ou **à vérifier** (conseil plausible d'une vidéo ; l'appliquer s'il aide, ne pas le citer comme un fait ; contrôler dans la doc MDN ou WCAG avant de s'en servir comme argument). Les citations de chiffres, de noms de styles et de bibliothèques sont écartées.

## Outil et contrôle
- Le plugin officiel `frontend-design` existe dans `claude-plugins-official` (**vérifié** : présent le 2026-12-16). Il n'est pas activé ; l'activer est la décision de l'utilisateur. Sans lui, ces règles suffisent.
- Après avoir généré ou modifié une interface, lire l'arbre d'accessibilité de la page (`read_page` du navigateur, ou `find`) pour voir ce qu'un lecteur d'écran et un agent voient : noms des boutons, états, titres. Une icône sans nom, un bouton qui n'est qu'un `div` ou un état invisible dans l'arbre sont des défauts. (**à vérifier** comme méthode ; l'arbre lui-même est vérifiable à chaque fois.)

## Forme et espacement
- Rayons concentriques : le rayon d'un élément posé dans un autre = rayon du parent moins le rembourrage entre les deux, sinon les coins semblent décalés. (**à vérifier**)
- Rembourrage cohérent : une petite échelle d'espacements (4, 8, 12, 16, 24, 32 px) plutôt que des valeurs au cas par cas. (**à vérifier**)
- Icône à côté d'un texte sur plusieurs lignes : aligner l'icône sur la première ligne, pas au centre du bloc. (**à vérifier**)
- Pas de zone morte : l'espace entre deux éléments d'une liste ou d'un menu reste cliquable (le rembourrage appartient à l'élément, pas à l'écart entre eux). (**à vérifier**)
- Tolérance au survol : entre un déclencheur et son infobulle ou son menu, pas d'écart qui ferme l'élément quand la souris le traverse (pont de survol ou délai court). (**à vérifier**)
- Listes défilantes : le défilement reste dans la liste (`overscroll-behavior: contain`) et on voit qu'il y a une suite (ombre ou bord coupé). (**à vérifier**)

## Interaction et états
- Actions destructives (supprimer, écraser) visibles et nommées, jamais cachées derrière un survol, avec confirmation ou annulation possible. (**à vérifier**)
- Un seul style d'action principale : une couleur d'action pour tout le produit, réservée à l'action principale de l'écran. À contrôler aussi dans le design système d'Ugreen (non fait ici, dépôt hors périmètre). (**à vérifier**)
- État actif d'un menu ou d'un onglet à deux signaux (forme ou graisse en plus de la couleur) et exposé par `aria-current` ou `aria-selected`. (**à vérifier** ; principe « jamais la couleur seule » = WCAG, critère à relire)
- Jamais l'information par la couleur seule (erreur, succès, statut, graphique) : ajouter un texte, une icône ou un motif. (**à vérifier**, critère WCAG « utilisation de la couleur »)
- Infobulles et messages d'erreur accessibles : relier le message au champ par `aria-describedby`, marquer le champ `aria-invalid`, annoncer l'erreur (`role="alert"`) ; l'infobulle se lit aussi au clavier (focus). (**à vérifier**)
- Focus visible : ne jamais écrire `outline: none` sans repli visible (`:focus-visible` avec un contour net). (**à vérifier**, critère WCAG « focus visible »)
- Animation : respecter `prefers-reduced-motion` (supprimer ou réduire le mouvement) ; nombres qui changent ou s'animent en `font-variant-numeric: tabular-nums` pour que la largeur ne bouge pas. (**à vérifier**)

## Contraste et couleur
- Bord d'une case à cocher, d'un champ ou d'un bouton : contraste d'au moins 3:1 avec le fond (WCAG 1.4.11, **vérifié**).
- Texte : au moins 4,5:1 (3:1 pour un grand texte) ; mesurer avec un outil, ne pas estimer à l'œil. (**à vérifier**, WCAG 1.4.3)
- Palette 60/30/10 : environ 60 % de neutre, 30 % de couleur secondaire, 10 % d'accent réservé à l'action principale. Repère de départ, pas une règle. (**à vérifier**)

## CSS à surveiller
- Hauteur plein écran : `100svh` (ou `dvh`) plutôt que `100vh`, que les barres du navigateur mobile faussent. (**à vérifier** sur MDN)
- Pas de défilement horizontal de page : chercher quel élément déborde plutôt que d'ajouter `overflow-x: hidden` sur le corps. (**à vérifier**)
- Propriété CSS récente : prévoir un repli (`@supports`) et vérifier la prise en charge sur MDN avant de s'y fier. (**à vérifier**)
- Détails de finition (« polish ») : une vingtaine existent dans les vidéos (états survolé, actif, désactivé, vide, chargement, erreur ; cible tactile d'au moins 44 px ; sélection du texte ; sauts de mise en page) ; vérifier chaque état sur l'écran réel plutôt que de dérouler une liste. (**à vérifier**)

## Glossaire des effets (une phrase chacun, pour savoir ce qu'on demande)
- Verre dépoli : fond translucide flouté derrière un panneau (`backdrop-filter`).
- Grain : bruit fin superposé pour casser les aplats trop lisses.
- Bento : grille de tuiles de tailles inégales.
- Squelette : forme grise qui remplace un contenu en cours de chargement.
- Parallaxe : arrière-plan qui défile plus lentement que le premier plan.
(Culture générale, sans statut ; ne pas copier un effet protégé : par exemple « Pokémon Cards CSS » est en GPL-3.0, dont il faut accepter la licence avant de reprendre son code.)

## Polices et bibliothèques
- Polices libres dont la licence autorise l'usage commercial, lue avant de les prendre (une page de licence, pas un résumé de vidéo) ; deux familles au plus par produit. (**à vérifier** pour chaque police)
- Bibliothèque ou effet inconnu : licence et date de dernière mise à jour lues avant usage ; un composant expérimental ne va pas en production.

## Liste « site livré » (avant de dire qu'un site est fini)
- Aucun faux avis, faux chiffre ni faux témoignage : contenu réel ou rien (pratique trompeuse sinon).
- Nom de domaine et HTTPS en place ; favicon ; titre et description par page.
- Mentions légales et page de confidentialité (adaptées au site ; à faire valider par un professionnel si le site traite des données de clients).
- Plan de site (`sitemap.xml`), Search Console à brancher par l'utilisateur (son compte).
- Images : `alt` utile (vide pour une image décorative), noms de fichiers explicites, dimensions fixées pour éviter les sauts.
- Lisible par les agents : HTML sémantique (titres, listes, boutons), texte réel et non dans une image, informations clés présentes sans script.
- Contraste, focus et mouvement contrôlés selon les sections ci-dessus.

## Anti-« design générique » (liste d'alerte, pas de statistique)
Défauts qui trahissent une interface faite sans choix : dégradé violet par défaut, trois cartes identiques en rangée, emojis à la place d'icônes, texte de remplissage, titres de sections tous au même poids, ombres partout, aucune hiérarchie de taille. Remède : choisir une direction (ton, une couleur d'action, deux polices) puis s'y tenir. (**à vérifier** : opinion de plusieurs auteurs, sans mesure.)

Écartés volontairement : tri des avis par note, urgence factice, récompense variable, difficulté truquée (schémas manipulateurs), principes de psychologie non confirmés (effet Zeigarnik), noms de styles d'affiches.
