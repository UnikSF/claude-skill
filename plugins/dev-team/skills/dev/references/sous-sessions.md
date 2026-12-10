# Sous-sessions Claude Code

Décision de l'utilisateur : `/dev` (et `/produit`) travaillent en **sous-sessions** Claude Code quand l'outil existe. Chaque sous-session peut créer ses propres sous-agents, et au besoin ses propres sous-sessions. Ce fichier est la référence unique : `SKILL.md`, les checklists, les templates et le skill `/produit` y renvoient. Les chemins vers les autres fichiers du skill sont relatifs au dossier du skill (`skills/dev/`).

## 1. Principe et hiérarchie
- **L'advisor (session parente)** est l'orchestrateur et la seule passerelle avec l'utilisateur. Il garde : les questions de phase 1, le plan, le fichier d'état, le registre des sessions, le budget, la vérification par lot, la passe finale, P1 à P6, le contrôle des signatures, l'intégration et le compte rendu.
- **Une sous-session par domaine ou par gros lot.** Elle décide de sa méthode, lance ses propres sous-agents (développeurs, PO, relecteurs, agents Tests) et peut créer des sous-sous-sessions si l'outil l'accepte dans son contexte (sinon : sous-agents).
- **Petits lots : sous-agents directs.** Une session coûte cher (le contexte est relu à chaque tour). Repère indicatif : une session si le domaine a au moins 3 parties ou demande sa propre exploration ; sinon des sous-agents.
- Une sous-session peut vérifier elle-même son domaine (tests ciblés, relecteurs). Elle ne fait **ni la passe finale, ni P5, ni P6 globale, ni le compte rendu à l'utilisateur** : tout cela reste à l'advisor. Le push est interdit, sauf en mode cloud, et seulement pour sa propre branche (§ 10).

## 2. Outils et détection (phase 0)
Tous sont différés : les charger avec `ToolSearch` (`select:<nom>` ou mots-clés) et noter dans le fichier d'état lesquels existent et **quel mode** s'applique (desktop ou cloud).

| Besoin | Claude Code desktop | Session cloud |
|---|---|---|
| Créer une sous-session | `mcp__ccd_session__start_session` | `mcp__claude-code-remote__create_session` |
| Lister, lire l'état | `mcp__ccd_session_mgmt__list_sessions` (`{linked: true}`), `get_session`, `list_events` | `list_sessions` (`{children: true}`), `get_session`, `list_events` |
| Envoyer un message | `SendMessage` (`to` = identifiant de la session) | `send_message` |
| Régler un modèle ou un effort | `set_session_model`, `set_session_effort` | — |
| Interrompre, archiver | `interrupt_session`, `archive_session` si disponibles | idem si disponibles |

Paramètres de `start_session` (desktop) : `name` (court), `title`, `cwd`, `model`, `effort`, `background` (contexte : qui est l'utilisateur, l'objectif, les dossiers, les règles, les autres sessions en parallèle), `prompt`, `use_worktree`, `wake_when_done: true`, `initiation: "user_asked"`, et le mode de permission si l'outil l'expose.

**Mode cloud** : `create_session` lance la session dans un **conteneur séparé**, avec **son propre clone** du dépôt, sans `cwd`, `use_worktree`, `wake_when_done` ni `background` ; une session qui finit proprement peut ne pas notifier. Il suit son propre protocole (§ 10) ; s'il ne peut pas être appliqué : « non pris en charge », tout en sous-agents.

Aucun outil n'existe : **tout se fait en sous-agents**, comme avant (les autres consignes de `SKILL.md` s'appliquent telles quelles). Le noter dans le fichier d'état.

## 3. Contrainte : lancer pendant un tour déclenché par l'utilisateur
Une sous-session ne peut être lancée que pendant un tour déclenché par un **message de l'utilisateur** (sinon refus : « Start sessions only on the user's own words »). Un tour qui démarre sur la notification d'un agent ou d'une commande en arrière-plan n'en est pas un. Conséquences :
1. **Annoncer le plan de sous-sessions** (liste des domaines, un par ligne, avec le modèle prévu) **dans le message de questions de phase 1**. Si des sous-sessions sont prévues, **attends toujours une réponse de l'utilisateur** : jamais de « aucune question, je démarre » (la réponse, même « ok », ouvre le tour). Les réponses de l'utilisateur déclenchent le tour qui suit.
2. **Dans ce tour, lancer les sous-sessions EN TOUT PREMIER**, dans un seul message, **avant tout agent ou commande en arrière-plan** (PO, exploration, Monitor…) : leur notification ferait passer le tour suivant hors de la fenêtre. Le plan technique n'existe pas encore : le prompt dit alors « **attends ton brief par message** » (la session charge ses modèles, lit le dépôt si utile, puis s'arrête) ; la première notification « prête, en attente de brief » n'est pas un rapport. Ensuite seulement : mise à jour du cadrage par le PO, plan technique, puis **envoi du brief de chaque session par message** (`SendMessage` / `send_message`). Si le brief ne dépend pas du plan, il peut figurer dans le prompt. Prévoir large : une session par domaine, y compris celles dont le travail commencera plus tard (elles attendent un message).
3. **Besoins nouveaux** (lot de réduction, corrections, nouvelle demande, reprise après coupure) : message aux sous-sessions existantes, ou sous-agents (repli). Une session créée plus tard n'est possible que si l'utilisateur écrit de nouveau (ex. sur « reprends »).
4. Un refus de l'outil n'est pas un échec : repli en sous-agents, noté dans le fichier d'état.

## 4. Modèle, effort, plafonds et coût
- Domaine : `opus`, effort `medium` (défaut). Implémentation simple et répétitive : `sonnet`, effort `low`. Exploration pure : `haiku` ou `sonnet`, `low`. On monte l'effort avec `set_session_effort` ou `set_session_model` pour une escalade.
- **6 sous-sessions simultanées au plus**, et **3 agents simultanés au plus par session** (le plafond de 8 de l'advisor ne compte pas ceux d'une session : le budget d'usage les compte tous).
- Relever l'usage (`get_usage` s'il existe) **avant de lancer**, puis **à chaque notification** d'une session. Le **seuil de budget** (valeur de phase 1) est recopié dans chaque prompt : atteint, la session s'arrête, commite ou range ce qui est sûr et rend un **rapport partiel** (`partiel : budget`).

## 5. Prompt d'une sous-session
Modèle : `templates/prompt-sous-session.md`. Le prompt se suffit à lui-même : la session ne voit pas la conversation. Il contient :
- « Domaine : … » et « Tes fichiers : … (chaque session n'écrit que dans les siens) » ;
- le but, les exigences (critères d'acceptation, inventaire, invariants de la zone, objectifs de qualité du brief développeur), les preuves à fournir, ou « attends ton brief par message » (§ 3) ;
- les **chemins absolus** des modèles à lire (`templates/brief-developpeur.md`, `brief-correction.md`, `checklists/commits-et-isolation.md` du plugin installé : l'advisor donne `${CLAUDE_SKILL_DIR}` résolu) ou le brief joint dans le prompt ; **en cloud, toujours joint** (le conteneur n'a pas le plugin) ;
- le livrable : un **rapport** `.dev-team/rapports/<nom>.md` (ce qui est fait, preuves, questions avec la valeur par défaut retenue, statut), écrit dans le dossier de travail de la session ; il n'est pas commité (`.dev-team/` est exclu), sauf en cloud (§ 10) ;
- « Terminé quand… » et « Réponse finale : 10 lignes au plus » ;
- les **règles communes recopiées** : français, pas de narration, signatures `dev-team/…`, une commande git par appel, pas de push (sauf § 10), **pas de question à l'utilisateur** (trancher et noter dans le rapport), réponse finale qui ne commence jamais par le mot « statut » ;
- le **numéro du tour de vérification** (trailer `Tour`), redonné dans chaque message de l'advisor (brief, correction, réduction) ;
- le **plafond de 3 agents simultanés** et le **seuil de budget** (§ 4) ;
- les **pré-autorisations de phase 1** utiles au domaine, **recopiées** : elles ne se transmettent pas d'une session à l'autre, et une action non pré-autorisée est interdite à la session. Le **mode de permission** : si l'outil en expose un, choisir un mode compatible (qui ne bloque pas sur les actions pré-autorisées) sans jamais accorder plus que l'utilisateur n'a pré-autorisé ; sinon, le dire dans le prompt.

## 6. Isolation et intégration
- Arbre de décision de `checklists/commits-et-isolation.md`, appliqué **aux sessions** : hooks de commit ou dépôt sans commit : arbre courant, fichiers disjoints par session, l'advisor commite pour chacune d'après la liste de fichiers du rapport ; sinon, des sessions parallèles qui écrivent du code reçoivent `use_worktree: true` (branche propre) ; une seule session ou des sessions séquentielles : arbre courant.
- `use_worktree` indisponible : fichiers disjoints dans l'arbre courant.
- Session en worktree : même procédure et mêmes gardes que le worktree natif : SHA de base donné dans le prompt (ou le brief), `git checkout --detach <sha>`, garde `git rev-parse HEAD`, commits signés, `git branch -f dev-team/L<lot>-<domaine> HEAD`, SHA et chemin du worktree dans le rapport. L'advisor contrôle (ancêtre, plage non vide, auteurs `dev-team/…`), **intègre par cherry-pick**, lit le rapport **avant** tout nettoyage.
- **Worktree réutilisé par message** : la session garde son worktree d'un brief à l'autre ; **avant tout nouveau brief**, elle fait `git checkout --detach <sha intégré, littéral donné dans le message>`, vérifie `git rev-parse HEAD` (garde : exactement ce SHA) et `git status --porcelain` **vide**, sinon elle s'arrête et le signale. L'advisor **ne nettoie le worktree d'une session qu'à sa fermeture** (§ 8) ; après intégration, il supprime seulement la branche `dev-team/L<lot>-<domaine>`. Une session prévue « pour plus tard » reçoit son SHA de base **dans son brief** (celui du moment, pas celui du lancement).
- **Sous-agents d'une session** : ils suivent le même arbre de décision **dans l'arbre de la session** (son `cwd`, ou son worktree). Sans hooks et en parallèle : worktree natif, et c'est la **session** qui intègre leurs commits dans son arbre (gardes puis cherry-pick, comme l'advisor). Signatures `dev-team/<rôle>-L<lot>-<domaine>-<partie>` (l'attribution par développeur sert à l'escalade), branches `dev-team/L<lot>-<domaine>-<partie>` (aucune collision entre sessions) ; la session nettoie, parmi les branches `worktree-agent-*`, **seulement celles de la partie intégrée**. Pour la session elle-même : `dev-team/session-L<lot>-<domaine>`. Trailers habituels plus `Session: <nom>`.
- Une **correction** après vérification reste dans l'arbre courant (brief de correction, à la session par message si elle est encore vivante, sinon à un développeur en sous-agent).

## 7. Suivi, résultats, vérification
- **À chaque lancement** (et à chaque brief envoyé), l'advisor met en place une boucle `Monitor` avec un **délai maximal explicite** (défaut : 60 min, noté dans le registre ; Monitor : `ToolSearch select:Monitor`). Desktop : la notification `wake_when_done` (sa **dernière phrase**) reste le signal normal, la boucle est le filet. Au-delà du délai : l'advisor lit `get_session` et `list_events`, **interrompt** (`interrupt_session` si disponible), puis se replie en **sous-agents depuis l'état** (rapport partiel, commits de la branche). Jamais d'attente active ni de `sleep` dans la conversation de l'advisor ; en attendant, il prépare la suite.
- À chaque notification : relevé d'usage (§ 4), puis il **lit le rapport** (disque ; en cloud, branche ou message : § 10) et vérifie (diff, signatures, tests ciblés) **avant** d'annoncer quoi que ce soit : une phrase de fin ne prouve rien.
- Un message envoyé à une session occupée est **mis en file** : vérifier ensuite par `list_events` qu'il a été pris en compte.
- La vérification par lot, la passe finale, P1 à P6, les signatures et le compte rendu restent pilotés par l'advisor, avec les règles de `checklists/verification.md`. La session répond aux constats comme un développeur répond à un brief de correction (cause, correction, test de non-régression).

## 8. Registre `.dev-team/sessions.md` et fermeture
Fichier de l'advisor (modèle `templates/sessions.md`), exclu comme l'état, jamais commité. Une ligne par session : domaine, identifiant, dossier et fichiers, rapport attendu, modèle et effort, délai maximal, état (lancée, en attente de brief, en cours, rendue, vérifiée, intégrée, **fermée**). C'est la **mémoire en cas de compaction** : l'advisor ne peut pas lancer `/compact` lui-même. Le mettre à jour à chaque lancement, message, notification et intégration.

**Fermeture** : quand une session n'a plus de brief à recevoir (dernier lot intégré et vérifié, ou abandon), avant le compte rendu : lire son rapport final, puis nettoyer son worktree (jamais sans `git -C <wt> status --porcelain` vide ; `git worktree remove --force`, `git worktree prune`), puis `archive_session` si l'outil existe ; état « fermée ». Une session non fermée est reprenable ; une fermée ne l'est plus.

## 9. Reprise
Sur « reprends » ou après une compaction : relire `.dev-team/etat.md` puis `.dev-team/sessions.md` ; `list_sessions` (`{linked: true}` en desktop, `{children: true}` en cloud), `get_session` et `list_events` donnent l'état réel de chaque session ; lire les rapports déjà écrits ; reprendre une session arrêtée par message (`SendMessage` / `send_message`), avant la fermeture et le nettoyage de son worktree. Le message de reprise de l'utilisateur permet de relancer une session absente (tour déclenché par l'utilisateur : lancer en premier, § 3). Si les outils ont disparu : sous-agents depuis l'état noté.

## 10. Protocole du mode cloud (`create_session`)
Le conteneur n'a ni le disque de l'advisor, ni son arbre, ni ses worktrees : tout passe par Git et par les messages.
- **Prérequis** : le SHA de base existe sur le dépôt distant (sinon le clone de la session ne le voit pas) et le push de la branche de la session est autorisé (livraison de phase 1 : « MR », « jusqu'au déploiement » ou « push seulement »). Sinon : **non pris en charge → sous-agents**, noté dans l'état.
- **Branche** : `outcome_branch` = `dev-team/L<lot>-<domaine>`. La session part du SHA de base du prompt (`git checkout --detach <sha>`, garde `git rev-parse HEAD`, mêmes commits signés qu'ailleurs), crée la branche et **pousse cette seule branche** (`git push origin dev-team/L<lot>-<domaine>`, sans `--force`, jamais une autre branche).
- **Rapport** : transmis soit dans le **dernier commit** de la branche, qui ne touche que `.dev-team/rapports/<nom>.md`, soit par `send_message` à l'advisor (qui l'écrit alors lui-même dans `.dev-team/rapports/<nom>.md`). Le prompt (joint, § 5) dit lequel.
- **Intégration** : l'advisor fait `git fetch origin dev-team/L<lot>-<domaine>`, lit le rapport (`git show FETCH_HEAD:.dev-team/rapports/<nom>.md`), passe les **gardes** sur `FETCH_HEAD` (`git merge-base --is-ancestor <sha de base> FETCH_HEAD`, plage non vide, auteurs `dev-team/…`, le dernier commit ne touche que le rapport), puis **cherry-pick** de la plage sans le commit de rapport (`<sha de base>..FETCH_HEAD~1`). Pas de worktree local à nettoyer ; la branche distante n'est supprimée que si la suppression est pré-autorisée, sinon elle est listée au compte rendu.
- **Suivi** : sans `wake_when_done`, aucune notification n'est garantie. Dès le lancement, boucle `Monitor` (`ToolSearch select:Monitor`) à délai maximal explicite qui signale l'apparition de la branche distante (`git ls-remote origin dev-team/L<lot>-<domaine>`) ou l'expiration du délai ; à chaque signal, l'advisor lit `get_session` et `list_events`. Délai dépassé : `interrupt_session` si disponible, puis repli en sous-agents depuis ce que la branche contient (§ 7).
- **Messagerie** : `send_message` ; reprise : `list_sessions {children: true}`. Chemins des modèles : brief joint dans le prompt (§ 5). Permissions : pré-autorisations recopiées dans le prompt (§ 5), y compris le push de la seule branche de la session.
- Isolation entre sessions cloud : chaque conteneur a son clone, il n'y a pas de collision d'arbre ; les fichiers restent disjoints pour que les cherry-pick se passent sans conflit. Les sous-agents d'une session cloud suivent le § 6 dans son clone.
