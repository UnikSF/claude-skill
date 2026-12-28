# Vérification finale et livraison de /dev

À lire quand tu estimes avoir fini : une seule vérification, ensuite la livraison. Pendant le travail, les agents lancent les tests ciblés dont ils ont besoin ; la revue et la recette n'ont lieu qu'ici.

## Vérification finale
1. Tests, lint/typage et build : commandes exactes, sorties brutes, comparées à l'état initial. Un test instable est relancé une fois ; s'il est préexistant ou sans lien avec le diff, il est signalé sans bloquer.
2. Revue Sonnet indépendante : l'agent `dev-team:relecteur`, qui n'a pas participé et n'a ni Edit ni Write, reçoit la demande et les critères (jamais ton avis sur le résultat) et lit `git diff <base>..HEAD` (dépôt sans commit au départ : `git log -p`) au regard des critères de fin, des garde-fous et des signatures. Ajoute `code-review` (niveau `high`, cible explicite, sans `--fix`) et `security-review` si la zone est sensible, s'ils existent.
3. Vérification réelle (critère 3 de `SKILL.md`), en essayant aussi de casser le changement : entrée vide, bornes, action répétée, redémarrage. Si elle a réussi, range la méthode dans `.claude/skills/verify/SKILL.md` du dépôt (modèle `../templates/verify.md`), ou corrige ce fichier s'il s'est révélé faux : la prochaine session n'aura plus à la redécouvrir. Seulement des commandes réellement lancées, aucun secret ; commit à part. Dépôt d'un tiers ou partagé : propose le fichier au compte rendu au lieu de l'ajouter.
4. Recette du PO, dès que 1 à 3 sont rendus : il reçoit les sorties et tes constats écrits (captures en fichiers) et répond OK ou KO par critère et par élément de l'inventaire.

Lance 1 à 3 ensemble. Chaque écart revient à l'agent qui peut le corriger, sous une forme précise (critère, fichier et ligne, sortie, attendu). Relance ensuite les contrôles que la correction peut affecter : au moment du statut, chaque contrôle doit valoir pour l'arbre final. Cinq tours de vérification au plus ; au-delà, NON VERT avec les écarts restants. Si le même échec revient, change d'approche (effort ou modèle plus élevé, diagnostic Sonnet) plutôt que de relancer à l'identique.

## Livraison et fin
- Livre selon l'option de phase 1. Les commits signés restent tels quels, sans squash. La recette passe avant toute fusion ou tout déploiement ; le contrôle en production vient après. Un écart vu en production après fusion donne une nouvelle branche et une nouvelle MR, sans réécrire la branche fusionnée.
- Envoie les captures (`SendUserFile` s'il existe, sinon leurs chemins), marque l'état « terminé » (il reste « en cours » pour un budget atteint ou un blocage, afin de pouvoir reprendre), puis écris le compte rendu en dernier message.
