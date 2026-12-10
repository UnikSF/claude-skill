# Sous-sessions Claude Code

Décision de l'utilisateur : `/dev` (et `/produit`) travaillent en **sous-sessions** Claude Code quand l'outil existe. Chaque sous-session peut créer ses propres sous-agents, et au besoin ses propres sous-sessions. Ce fichier est la référence unique : `SKILL.md`, les checklists, les templates et le skill `/produit` y renvoient. Les chemins vers les autres fichiers du skill sont relatifs au dossier du skill (`skills/dev/`).

## 1. Principe et hiérarchie
- **L'advisor (session parente)** est l'orchestrateur et la seule passerelle avec l'utilisateur. Il garde : les questions de phase 1, le plan, le fichier d'état, le registre des sessions, le budget, la vérification par lot, la passe finale, P1 à P6, le contrôle des signatures, l'intégration et le compte rendu.
- **Une sous-session par domaine ou par gros lot.** Elle décide de sa méthode, lance ses propres sous-agents (développeurs, PO, relecteurs, agents Tests) et peut créer des sous-sous-sessions si l'outil l'accepte dans son contexte (sinon : sous-agents).
- **Petits lots : sous-agents directs.** Une session coûte cher (le contexte est relu à chaque tour). Repère indicatif : une session si le domaine a au moins 3 parties ou demande sa propre exploration ; sinon des sous-agents.
- Une sous-session peut vérifier elle-même son domaine (tests ciblés, relecteurs). Elle ne fait **ni la passe finale, ni P5, ni P6 globale, ni le push, ni le compte rendu à l'utilisateur** : tout cela reste à l'advisor.

## 2. Outils et détection (phase 0)
Tous sont différés : les charger avec `ToolSearch` (`select:<nom>` ou mots-clés) et noter dans le fichier d'état lesquels existent.

| Besoin | Claude Code desktop | Session cloud |
|---|---|---|
| Créer une sous-session | `mcp__ccd_session__start_session` | `mcp__claude-code-remote__create_session` |
| Lister, lire l'état | `mcp__ccd_session_mgmt__list_sessions` (`{linked: true}`), `get_session`, `list_events` | `get_session`, `list_events` |
| Envoyer un message | `SendMessage` (`to` = identifiant de la session) | `send_message` |
| Régler un modèle ou un effort | `set_session_model`, `set_session_effort` | — |

Paramètres de `start_session` : `name` (court), `title`, `cwd`, `model`, `effort`, `background` (contexte : qui est l'utilisateur, l'objectif, les dossiers, les règles, les autres sessions en parallèle), `prompt`, `use_worktree`, `wake_when_done: true`, `initiation: "user_asked"`.

Aucun de ces outils n'existe : **tout se fait en sous-agents**, comme avant (les autres consignes de `SKILL.md` s'appliquent telles quelles). Le noter dans le fichier d'état.

## 3. Contrainte : lancer pendant un tour déclenché par l'utilisateur
Une sous-session ne peut être lancée que pendant un tour déclenché par un **message de l'utilisateur** (sinon refus : « Start sessions only on the user's own words »). Conséquences :
1. **Annoncer le plan de sous-sessions** (liste des domaines, un par ligne, avec le modèle prévu) **dans le message de questions de phase 1**. Les réponses de l'utilisateur déclenchent le tour qui suit.
2. **Lancer TOUTES les sous-sessions prévues dans ce tour**, dans un seul message : mise à jour du cadrage par le PO, plan technique, puis lancement. Prévoir large : une session par domaine, y compris celles dont le travail commencera plus tard (elles attendent un message).
3. **Besoins nouveaux** (lot de réduction, corrections, nouvelle demande, reprise après coupure) : `SendMessage` aux sous-sessions existantes, ou sous-agents (repli). Une session créée plus tard n'est possible que si l'utilisateur écrit de nouveau (ex. sur « reprends »).
4. Un refus de l'outil n'est pas un échec : repli en sous-agents, noté dans le fichier d'état.

## 4. Modèle, effort et plafond
- Domaine : `opus`, effort `medium` (défaut). Implémentation simple et répétitive : `sonnet`, effort `low`. Exploration pure : `haiku` ou `sonnet`, `low`. On monte l'effort avec `set_session_effort` ou `set_session_model` pour une escalade.
- **6 sous-sessions simultanées au plus.** Relever l'usage (`get_usage` s'il existe) **avant de lancer** les sous-sessions : chaque session ajoute des agents (le plafond de 8 agents simultanés de l'advisor ne compte pas ceux d'une sous-session, mais le budget d'usage les compte tous).

## 5. Prompt d'une sous-session
Modèle : `templates/prompt-sous-session.md`. Le prompt se suffit à lui-même : la session ne voit pas la conversation. Il contient :
- « Domaine : … » et « Tes fichiers : … (chaque session n'écrit que dans les siens) » ;
- le but, les exigences (critères d'acceptation, inventaire, invariants de la zone, objectifs de qualité du brief développeur), les preuves à fournir ;
- le livrable : un **rapport** `.dev-team/rapports/<nom>.md` (ce qui est fait, preuves, questions avec la valeur par défaut retenue, statut), écrit dans le dossier de travail de la session (`cwd`) ; il n'est pas commité (`.dev-team/` est exclu) ;
- « Terminé quand… » et « Réponse finale : 10 lignes au plus » ;
- les **règles communes recopiées** : français, pas de narration, signatures `dev-team/…`, une commande git par appel, pas de push, **pas de question à l'utilisateur** (trancher et noter dans le rapport), jamais de message commençant par « Statut : ».

## 6. Isolation et intégration
- Arbre de décision de `checklists/commits-et-isolation.md`, appliqué **aux sessions** : hooks de commit ou dépôt sans commit : arbre courant, fichiers disjoints par session, l'advisor commite pour chacune d'après la liste de fichiers du rapport ; sinon, des sessions parallèles qui écrivent du code reçoivent `use_worktree: true` (branche propre) ; une seule session ou des sessions séquentielles : arbre courant.
- `use_worktree` indisponible : fichiers disjoints dans l'arbre courant.
- Session en worktree : même procédure et mêmes gardes que le worktree natif : SHA de base donné dans le prompt, `git checkout --detach <sha>`, garde `git rev-parse HEAD`, commits signés, `git branch -f dev-team/L<lot>-<domaine> HEAD`, SHA et chemin du worktree dans le rapport. L'advisor contrôle (ancêtre, plage non vide, auteurs `dev-team/…`), **intègre par cherry-pick**, lit le rapport **avant** le nettoyage, puis nettoie (jamais sans `git -C <wt> status --porcelain` vide).
- Les sous-agents d'une session suivent le même arbre de décision **à l'intérieur de son dossier de travail**. Signatures : `dev-team/session-L<lot>-<domaine>` pour la session, `dev-team/developpeur-L<lot>-<domaine>-<partie>` pour ses développeurs ; trailers habituels plus `Session: <nom>`.
- Une **correction** après vérification reste dans l'arbre courant (brief de correction, à la session par `SendMessage` si elle est encore vivante, sinon à un développeur en sous-agent).

## 7. Résultats, vérification, pas d'attente active
- À la fin du tour d'une sous-session (`wake_when_done`), l'advisor est réveillé par une notification : sa **dernière phrase**. Jamais d'attente active ni de `sleep` ; en attendant, l'advisor prépare la suite.
- Il **lit le rapport sur disque** puis vérifie (diff, signatures, tests ciblés) **avant** d'annoncer quoi que ce soit : une phrase de fin ne prouve rien.
- Un message envoyé à une session occupée est **mis en file** : vérifier ensuite par `list_events` qu'il a été pris en compte.
- La vérification par lot, la passe finale, P1 à P6, les signatures et le compte rendu restent pilotés par l'advisor, avec les règles de `checklists/verification.md`. La session répond aux constats comme un développeur répond à un brief de correction (cause, correction, test de non-régression).

## 8. Registre `.dev-team/sessions.md`
Fichier de l'advisor (modèle `templates/sessions.md`), exclu comme l'état, jamais commité. Une ligne par session : domaine, identifiant, dossier et fichiers, rapport attendu, modèle et effort, état (lancée, en cours, rendue, vérifiée, intégrée, nettoyée). C'est la **mémoire en cas de compaction** : l'advisor ne peut pas lancer `/compact` lui-même. Le mettre à jour à chaque lancement, message, notification et intégration.

## 9. Reprise
Sur « reprends » ou après une compaction : relire `.dev-team/etat.md` puis `.dev-team/sessions.md` ; `list_sessions {linked: true}`, `get_session` et `list_events` donnent l'état réel de chaque session ; lire les rapports déjà écrits ; reprendre une session arrêtée par `SendMessage` (avant le nettoyage de son worktree). Le message de reprise de l'utilisateur permet de relancer une session absente. Si les outils ont disparu : sous-agents depuis l'état noté.
