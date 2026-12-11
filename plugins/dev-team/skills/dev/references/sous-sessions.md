# Sous-sessions Claude Code

À lire si tu envisages de confier un domaine à une sous-session (`/dev`, `/produit` et `/projet`). Une sous-session est une session Claude Code complète : elle choisit sa méthode et peut lancer ses propres sous-agents. Elle coûte plus qu'un sous-agent, car son contexte est relu à chaque tour. Elle vaut la peine pour un gros domaine qui demande sa propre exploration et peut avancer en parallèle des autres ; pour une petite partie, un sous-agent suffit. C'est ton choix, jamais une obligation.

## 1. Outils
Tous sont différés : charge-les avec `ToolSearch`. Aucun présent, ou lancement refusé : tout se fait en sous-agents, et tu le notes dans l'état.

| Besoin | Desktop | Cloud |
|---|---|---|
| Créer | `mcp__ccd_session__start_session` | `mcp__claude-code-remote__create_session` |
| Lire l'état | `mcp__ccd_session_mgmt__list_sessions` (`{linked: true}`), `get_session`, `list_events` | `list_sessions` (`{children: true}`), `get_session`, `list_events` |
| Écrire | `SendMessage` (`to` = identifiant) | `send_message` |
| Régler | `set_session_model`, `set_session_effort` | — |
| Arrêter | `interrupt_session`, `archive_session` s'ils existent | idem |

Desktop, paramètres de `start_session` : `name`, `title`, `cwd`, `model`, `effort`, `background` (contexte), `prompt`, `use_worktree`, `wake_when_done: true`, `initiation: "user_asked"`. Cloud : conteneur et clone séparés, sans `cwd`, `use_worktree`, `wake_when_done` ni `background`.

## 2. Contrainte du tour utilisateur
Une sous-session ne se lance que pendant un tour déclenché par un message de l'utilisateur ; un tour ouvert par la notification d'un agent est refusé (« Start sessions only on the user's own words »). En pratique :
- annonce les sous-sessions prévues dans la série de questions et attends une réponse, même « ok » : elle ouvre le tour ;
- dans ce tour, lance-les en premier, avant tout agent ou commande en arrière-plan, dont la notification ouvrirait un autre tour ;
- desktop : si le brief dépend d'un plan pas encore fait, le prompt dit « attends ton brief par message », et le brief part ensuite par `SendMessage` ;
- cloud : seulement pour un domaine dont le brief complet est connu à ce moment, joint au prompt ; sinon sous-agents ;
- plus tard, une nouvelle session n'est possible que si l'utilisateur écrit de nouveau (par exemple « reprends »). Les besoins nouveaux vont par message aux sessions desktop existantes, ou à des sous-agents.

## 3. Prompt
La session ne voit pas ta conversation. Son prompt donne : le domaine et ses fichiers (et ceux des autres sessions, à ne pas toucher), le but, les critères de fin du domaine, l'environnement, l'isolation et le SHA de base, la signature (`dev-team/session-<domaine>` pour elle, `dev-team/<rôle>-<domaine>-<partie>` pour ses agents), les pré-autorisations utiles recopiées (elles ne se transmettent pas d'une session à l'autre), le seuil de budget, et le livrable : un rapport dans le dossier de rapports du skill (`.dev-team/rapports/`, `.produit/…`, `.projet/rapports/`) avec fait, preuves, hypothèses, problèmes, `terminé` ou `partiel : <raison>`. Règles recopiées : français, pas de question à l'utilisateur (trancher et noter), pas de push sauf sa branche en cloud, aucun message qui commence par « Statut ». En cloud, joins aussi `references/commits.md` : le conteneur n'a pas le plugin.

## 4. Isolation et intégration
Même logique que `references/commits.md`. Sessions parallèles qui écrivent, sans hooks : `use_worktree: true`, branche `dev-team/<domaine>`, mêmes gardes puis cherry-pick. Hooks ou `use_worktree` absent : fichiers disjoints dans l'arbre courant, tu commites d'après le rapport. Une session garde son worktree d'un brief à l'autre ; avant chaque nouveau brief, elle fait `git checkout --detach <sha intégré>` et vérifie `git rev-parse HEAD` et un `git status --porcelain` vide. La session intègre elle-même les commits de ses propres agents.

## 5. Suivi
- À chaque lancement, une boucle `Monitor` avec un délai maximal (60 min par défaut) sert de filet : délai dépassé, lis `get_session` et `list_events`, interromps, puis reprends en sous-agents depuis ce que la branche et le rapport contiennent.
- À chaque notification, relève l'usage, lis le rapport et vérifie ses affirmations (diff, signatures, tests) avant d'en tenir compte. Une phrase de fin ne prouve rien.
- Un message envoyé à une session occupée est mis en file : vérifie par `list_events` qu'il a été pris.
- La vérification finale, le statut et le compte rendu restent à toi.

## 6. Registre, fermeture, reprise
- Tiens une ligne par session dans l'état (`templates/etat.md`) : domaine, identifiant, fichiers, rapport attendu, modèle et effort, délai, état (lancée, en attente de brief, en cours, rendue, intégrée, fermée).
- Fermeture, avant le compte rendu : rapport final lu, worktree nettoyé (seulement si `git -C <wt> status --porcelain` est vide), `archive_session` s'il existe.
- Reprise : relis l'état, puis `list_sessions`, `get_session`, `list_events` et les rapports. En desktop, une session arrêtée se reprend par message. En cloud, une session terminée ne reçoit plus rien : la suite passe en sous-agents.

## 7. Mode cloud
Le conteneur n'a ni ton disque ni ton arbre : tout passe par Git et par les messages.
- Prérequis : le SHA de base est sur le distant et le push de la branche de session est autorisé en phase 1. Sinon, sous-agents.
- La session part du SHA de base, crée `dev-team/<domaine>` (`outcome_branch`), commite signé, pousse cette seule branche sans `--force`, puis termine. Elle ne traite que ce premier brief.
- Rapport : dans le dernier commit de la branche (seul fichier touché) ou par `send_message`.
- Suivi : pas de notification garantie ; la boucle `Monitor` guette `git ls-remote origin dev-team/<domaine>`.
- Intégration : `git fetch origin dev-team/<domaine>`, gardes sur `FETCH_HEAD`, lecture du rapport, cherry-pick de la plage (sans le commit de rapport). La branche distante n'est supprimée que si c'est autorisé ; sinon elle est listée au compte rendu.
