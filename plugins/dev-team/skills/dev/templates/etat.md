# Fichier d'état — `.claude/dev/etat.md`

Fichier de reprise de l'advisor, dans le dépôt, exclu via `"$(git rev-parse --git-common-dir)/info/exclude"` (jamais commité). Créé en phase 0, **mis à jour à chaque étape** (fin de phase, lancement et retour d'agent, fin de tour, décision). Sur « reprend » ou après une compaction, c'est la première chose à relire. Écris-le avec Edit/Write, en français, sans secret.

## Règles de communication (rappel, à relire après chaque compaction)
- Tout texte visible en français, y compris entre deux appels d'outils ; aucun texte hors questions de phase 1 et résultats.
- Une seule série de questions (phase 1). Nouvelle demande en cours de travail : lot supplémentaire, trancher et noter, pas de nouvelle question.
- Le compte rendu final peut finir par UNE proposition de suite avec ses choix, jamais par une autre question.
- Un statut ne repose jamais sur une hypothèse non vérifiée.
- Markdown : Edit/Write seulement. Une commande git par appel. Aucun secret dans un dépôt.

## Demande
`<demande de l'utilisateur, mot pour mot ; nouvelles demandes ajoutées avec leur date>`

## Réponses de phase 1
`<question → réponse (ou hypothèse retenue), y compris : livraison, actions pré-autorisées, accès, budget>`

## Budget
- Valeur : `<défaut : s'arrêter vers 70 % de la fenêtre d'usage de 5 h, ou la valeur donnée>`
- Dernier relevé (`get_usage` si l'outil existe) : `<valeur, heure>`
- Avant d'atteindre le budget : commits signés, push de la branche si autorisé, état à jour, compte rendu NON VERT « budget atteint » avec la suite.

## Environnement
`<OS, shell, interpréteurs, fins de ligne, outils de build, pièges ; hooks de commit ; signature ; base git ; fichiers de l'utilisateur à laisser intacts>`

## Inventaire des éléments couverts
| # | Élément (écran, objet, fonction, cas) | Recette P5 | Vérification réelle P6 |
|---|---|---|---|
| 1 | `<élément>` | `<à faire / OK / KO>` | `<à faire / OK / KO / N/A>` |

## Plan, lots et tours
- Lots : `<lot 1 : parties, fichiers ; lot 2 : …>` (3 au plus)
- SHA de base du lot en cours : `<sha>`
- Tour : `<n>`/5 — dernière vérification : `<portes, résultat>`

## Agents en cours
| Agent | Identifiant | Rôle, lot, partie | État (en cours / rendu / arrêté par la limite de tours) | Branche ou worktree |
|---|---|---|---|---|
| `<nom>` | `<id>` | `<…>` | `<…>` | `<dev-team/L1-api>` |

Un agent arrêté (limite de tours comprise) est repris avec `SendMessage` (charger l'outil par `ToolSearch select:SendMessage`), pas relancé.

## Décisions et hypothèses
- `<décision ou hypothèse tranchée seul, avec sa raison>`

## Choix modifiés
- `<choix initial de l'utilisateur → raison de l'impossibilité → alternative retenue>`

## Actions manuelles demandées
- `<action, étapes, état : demandée / faite / en attente ; lots poursuivis pendant l'attente>`

## Vérification réelle
`<méthode (où, comment), outils, données lues en lecture seule, captures prises (chemins), état par élément de l'inventaire, déploiement et contrôle en production>`

## Suite
`<prochaine étape exacte à faire en cas de reprise>`
