# Fichier d'état — `.dev-team/etat.md`

Ta mémoire en cas de compaction ou de reprise : à la racine du dépôt, exclu de Git une fois pour toutes (`mkdir -p "$(git rev-parse --git-common-dir)/info"`, puis `.dev-team/` et `.claude/worktrees/` ajoutés à `info/exclude`). Mis à jour à chaque décision et à chaque lancement ou retour d'agent. SHA en valeur littérale, aucun secret. Les problèmes vont dans `.dev-team/problemes.md`, à côté.

## Statut
`<en cours | terminé>` — début : `<date, heure>`

## Demande
`<mot pour mot ; demandes ajoutées en cours de route, avec leur date>`

## Réponses de phase 1
`<question → réponse ou hypothèse ; livraison ; actions pré-autorisées ; outil manquant accepté ; budget>`
Équipe : `<équilibrée | légère | experts partout>` ; ampleur `<rapide | normal | à fond>` ; en parallèle `<oui | non>` ; huissier `<oui | non>`

## Environnement
`<OS, shell, interpréteurs, fins de ligne, hooks de commit, signature ; branche ; SHA de base ; fichiers de l'utilisateur à laisser intacts>`

État initial : `<commande → OK / KO (échecs préexistants)>`

## Critères et inventaire
`<critères d'acceptation ; inventaire numéroté du PO, avec l'état de chaque élément>`

## Invariants de la zone
| ID | Énoncé | Source | Statut (à prouver, prouvé, contre-exemple corrigé, signalé hors demande, reformulé) |
|---|---|---|---|

Bugs corrigés → tests : `<bug → test, rouge / vert>`. Réduction : `<lignes de la zone au départ → maintenant ; SHA des commits de réduction ; ou non faite / annulée, raison>`.

## Agents et sous-sessions en cours
| Nom ou identifiant | Rôle, partie, fichiers | Modèle / effort | Worktree ou branche | État |
|---|---|---|---|---|

## Ressources
`<heure : temps écoulé, usage (get_usage), agents lancés>` — tour de vérification : `<n>/5`

## Décisions et hypothèses
- `<décision ou hypothèse, et sa raison>`

## Suite
`<prochaine étape exacte en cas de reprise>`
