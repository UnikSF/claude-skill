# Fichier d'état — `.dev-team/etat.md`

Fichier de reprise de l'advisor, à la racine du dépôt (pas dans `.claude/` ni `.git/`), exclu une seule fois : `mkdir -p "$(git rev-parse --git-common-dir)/info"`, puis les lignes `.dev-team/` et `.claude/worktrees/` ajoutées à `info/exclude`. Jamais commité (les agents n'ajoutent que des chemins explicites). Créé en phase 0, **mis à jour à chaque étape** (fin de phase, lancement et retour d'agent, fin de tour de vérification, décision). Sur « reprend » ou après une compaction, c'est la première chose à relire. Écris-le avec Edit/Write, en français, sans secret. Les SHA y sont notés en **valeur littérale** : l'état du shell ne persiste pas d'un appel à l'autre.

## Statut du travail
`<en cours | terminé (marqué « terminé » avant le compte rendu, dernier appel d'outil ; repasse « en cours » si le hook relance ; reste « en cours » pour budget atteint ou blocage ; une invocation vide ensuite ne reprend pas une tâche terminée)>`

## Règles de communication (rappel, à relire après chaque compaction)
- Tout texte visible en français, y compris entre deux appels d'outils ; aucun texte hors questions de phase 1 et résultats.
- Une seule série de questions (phase 1). Nouvelle demande en cours de travail : lot supplémentaire, trancher et noter, pas de nouvelle question.
- Le compte rendu final peut finir par UNE proposition de suite avec ses choix, jamais par une autre question.
- Un statut ne repose jamais sur une hypothèse non vérifiée.
- Markdown : Edit/Write seulement. Une commande git par appel. Aucun secret dans un dépôt.
- Commande à lancer par l'utilisateur : sortie copiée dans le presse-papiers (Git Bash `> /dev/clipboard 2>&1`, autres shells : `checklists/phase-0.md` § 8), jamais de secret ; sauf commande interactive.

## Consignes permanentes (rappel, à relire après chaque compaction)
- Parallélisme maximal, sans retirer de vérification : tout ce qui est indépendant part dans un même message, en arrière-plan (8 agents simultanés au plus, usage relevé avant chaque vague) ; jamais de `sleep` dans la conversation de l'advisor ; attente de CI ou de serveur : `subscribe_pr_activity` (GitHub), sinon `Monitor` avec une boucle `until` (60 s au moins, état terminal, délai maximal), à défaut Bash `run_in_background` avec `timeout` ; préparer le lot suivant pendant la vérification (`checklists/parallelisme.md`).
- Sous-sessions (`references/sous-sessions.md`) : une sous-session ne se lance que pendant un tour déclenché par un message de l'utilisateur ; toutes celles prévues partent **en tout premier** dans le tour qui suit les réponses de phase 1 (avant tout agent ou commande en arrière-plan ; une réponse est toujours attendue en phase 1) ; ensuite `SendMessage` (desktop) / `send_message` (cloud) ou sous-agents ; rapport lu et vérifié avant d'annoncer ; jamais d'attente active, boucle `Monitor` à délai maximal par lancement ; 6 sessions simultanées au plus, 3 agents par session ; fermeture et archivage avant le compte rendu.
- Chaque `/dev` : un lot de réduction (−50 % de lignes de la zone, comportement identique), un test de non-régression dédié par bug corrigé, les invariants implicites prouvés ou contredits (`checklists/qualite.md`).

## Demande
`<demande de l'utilisateur, mot pour mot ; nouvelles demandes ajoutées avec leur date>`

## Réponses de phase 1
`<question → réponse (ou hypothèse retenue), y compris : livraison, actions pré-autorisées, accès, outils manquants acceptés, budget>`

## Budget
- Valeur : `<défaut : s'arrêter vers 70 % de la fenêtre d'usage de 5 h, ou la valeur donnée>`
- Dernier relevé (`get_usage` si l'outil existe ; sinon temps écoulé et nombre d'agents lancés) : `<valeur, heure>`
- Avant d'atteindre le budget : commits signés, push de la branche si autorisé, état à jour, compte rendu NON VERT « budget atteint » avec la suite.

## Environnement
`<OS, shell, interpréteurs, fins de ligne, outils de build, pièges ; hooks de commit ; signature ; SHA de base (littéral) ; fichiers de l'utilisateur à laisser intacts>`

## Inventaire des éléments couverts
| # | Élément (écran, objet, fonction, cas) | Recette P5 | Vérification réelle P6 |
|---|---|---|---|
| 1 | `<élément>` | `<à faire / OK / KO>` | `<à faire / OK / KO / N/A>` |

## Invariants, réduction et bugs → tests
- Inventaire des invariants : `.dev-team/invariants.md` (modèle `templates/invariants.md`, exclu comme ce fichier, jamais commité). Récapitulatif : `<p>` prouvés · `<c>` contre-exemples (dont `<b>` corrigés avec test, `<h>` signalés non corrigés hors demande) · `<n>` non traités (hors fichiers modifiés) · `<r>` reformulés · `<a>` à prouver.
- Zone (code touché et dépendances directes) : `<fichiers>` — framework de test : `<commande | aucun (proposition faite en phase 1, réponse : …)>` ; outil de test de propriété : `<outil | aucun>`.
- Attribution des invariants aux parties : `<INV-xx → partie ; sans partie : non traité (hors fichiers modifiés)>`.
- Réduction : SHA avant le lot de réduction (littéral) `<sha>` ; SHA littéraux des commits de réduction et de correction de la réduction (à annuler ensemble par un revert) `<sha, …>` ; lignes à `<base>` et avant réduction par fichier `<fichier : n / n>` ; cible `0,5 × base + ajouté = <n>` (base vide : pas d'objectif chiffré) ; état `<à faire / en cours / vérifiée>`.
- Bugs corrigés → tests : `<bug → test (nom, fichier), rouge avant / vert après ; ajouté au fil des corrections>`.

## Plan, lots et tours de vérification
- Lots : `<lot 1 : parties (petites, fichiers disjoints, lancées ensemble en parallèle) ; lot de réduction : zone, parties ; lot 2 : …>` (aucun plafond de lots ; condition : tours restants ≥ lots restants + 1)
- Préparation du lot suivant pendant la vérification en cours : `<briefs prêts, exploration faite, aucun développeur lancé avant la vérification>`
- Agents lancés en arrière-plan (jamais de `sleep` dans la conversation de l'advisor) : voir « Agents en cours »
- Réduction (facultative, sacrifiable ; démarre s'il reste au moins 2 tours non utilisés et si le coût estimé tient dans la marge d'usage) : `<lancée au tour n | non faite : budget de tours | non faite : budget d'usage | annulée : raison>`
- Arbre de décision retenu : `<cas 1 hooks | cas 2 worktree natif | cas 3 arbre courant>` — installation hors ligne des dépendances en worktree : `<commande notée en phase 0 | aucune>`
- Sous-sessions : outils détectés `<liste | aucun : tout en sous-agents>` et mode `<desktop | cloud (protocole § 10) | sous-agents>` ; registre `.dev-team/sessions.md` (modèle `templates/sessions.md`, règles `references/sous-sessions.md`) ; lancées en tout premier dans le tour qui suit les réponses de phase 1 : `<oui | non>`.
- SHA de base du lot en cours (littéral) : `<sha>`
- Tour de vérification : `<n>`/5 — dernière vérification : `<portes, résultat>`

## Agents en cours
| Agent | Identifiant | Rôle, lot, partie | État (en cours / rendu / arrêté par la limite de tours d'agent) | Branche ou worktree |
|---|---|---|---|---|
| `<nom>` | `<id>` | `<…>` | `<…>` | `<dev-team/L1-api>` |

Les sous-sessions sont dans `.dev-team/sessions.md` (identifiants, rapports, état dont « fermée ») : sur une reprise, relire ce registre avec `list_sessions {linked: true}` (desktop) ou `{children: true}` (cloud), `get_session` et `list_events`.

Un agent arrêté (limite de tours d'agent comprise) est repris avec `SendMessage` (charger l'outil par `ToolSearch select:SendMessage`), **avant** le nettoyage de son worktree. Après un redémarrage, si `SendMessage` échoue, relance depuis l'état noté. Une correction après vérification se fait toujours dans l'arbre courant, par un nouveau brief de correction.

## Décisions et hypothèses
- `<décision ou hypothèse tranchée seul, avec sa raison>`

## Choix modifiés
- `<choix initial de l'utilisateur → raison de l'impossibilité → alternative retenue (jamais payante, irréversible ni non pré-autorisée)>`

## Actions manuelles demandées
- `<action, étapes, état : demandée / faite / en attente ; lots poursuivis pendant l'attente>`

## Vérification réelle
`<méthode (où, comment), outils, données lues en lecture seule, captures « avant » (phase 0) et « après » (chemins), état par élément de l'inventaire, déploiement et contrôle en production>`

## Suite
`<prochaine étape exacte à faire en cas de reprise>`
