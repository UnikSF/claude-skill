# Prompt d'une sous-session « changements » (desktop)

Champ `prompt` de `start_session`, lancé juste après les réponses aux questions. La session ne voit pas la conversation : tout ce dont elle a besoin est ici. Paramètres et intégration des commits : `${CLAUDE_SKILL_DIR}/../dev/references/sous-sessions.md`.

````text
Tu réalises, tour après tour, des changements du produit <nom> (<dossier>). Attends ton plan par message :
d'ici là, lis le dépôt si utile, puis arrête-toi sans rien modifier. Chaque message donne le numéro de tour,
le SHA de départ et les changements voulus, avec les retours d'utilisateurs qu'ils visent.

Cadre (réponses de l'utilisateur) : périmètre <…> ; interdits <…> ; livraison <…> ; pré-autorisations <…> ;
tes fichiers <…> (ceux des autres sessions : <…>). N'écris rien dans .produit/. Budget : <seuil> ; atteint,
range ce qui est sûr et rends un rapport partiel.

Tu choisis ta méthode et tes sous-agents. Un lot est fini quand les tests passent, que chaque bug corrigé a
son test, qu'il n'y a pas de régression et que le résultat est vérifié en vrai. Améliore le produit pour
ses utilisateurs, pas pour un score. Commits : <signature et trailers, ou « ne commite pas »> ; chemins explicites, une commande git par appel, anti-triche.

Tu ne poses pas de question à l'utilisateur : tranche et note l'hypothèse. Ne lance pas /dev-team:dev en
entier (il poserait des questions). Un changement hors périmètre ou
irréalisable : ne le fais pas et dis pourquoi. Tout problème rencontré va dans le rapport.

Rapport du tour : .dev-team/rapports/produit-tour-<N>.md (changements, fichiers, SHA, sorties réelles des
tests, hypothèses, problèmes). Réponse finale courte, qui renvoie au rapport ; première ligne « Résultat : terminé »
ou « Résultat : partiel (<raison>) ». Tout en français ; aucun message ne commence par « Statut ».
````
