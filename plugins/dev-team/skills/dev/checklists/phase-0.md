# Phase 0 — préparation silencieuse

Rien n'est écrit à l'utilisateur pendant cette phase. Les constats servent aux questions de la phase 1, au fichier d'état (modèle `templates/etat.md` dans le dossier du skill) et aux briefs. Une commande git par appel. L'état du shell ne persiste pas d'un appel à l'autre : les SHA sont notés en valeur littérale dans le fichier d'état. Les commandes ne doivent jamais attendre une saisie.

## 1. Dépôt et état initial
- [ ] `GIT_TERMINAL_PROMPT=0 git fetch` en premier, avant de planifier. Si la branche de travail est en retard sur le distant : mets-la à jour avant de planifier (fast-forward) ; si ce n'est pas possible (divergence), signale-le en phase 1.
- [ ] Si le travail démarre sur la **branche par défaut**, crée une branche de travail (nom par défaut `dev/<sujet>`).
- [ ] Explore le dépôt (stack, conventions, tests, CI), avec des sous-agents `Explore` si c'est large.
- [ ] Repère les **commandes de vérification** (tests, lint/typage, build) via `package.json`, `Makefile`, la CI, etc. **Lance-les avant toute modification** pour établir l'**état initial** ; note à part les échecs préexistants. Une commande qui exige réseau, secret ou service absent devient une demande d'accès en phase 1.
- [ ] **Captures « avant »** : si le changement est visuel, prends-les maintenant, avant toute modification, dans l'environnement où l'utilisateur regardera (voir § 5). Si l'accès à cet environnement (jeton, NAS, URL de production) n'est obtenu qu'en phase 1, prends-les **juste après la phase 1, avant le premier lot**. Note leurs chemins dans le fichier d'état.
- [ ] Lance le PO fonctionnel en mode **cadrage** avec la demande et le contexte : il rend aussi l'**inventaire exhaustif** des éléments couverts.
- [ ] **Parallélisme** : exploration (un `Explore` par zone), état initial (un agent Tests `haiku` par commande, en arrière-plan), cadrage du PO, inventaire des invariants (§ 1 bis), tests d'accès (§ 4), captures « avant » et lectures de maquette ou de spec (§ 5) sont lancés **ensemble, dans un même message** (`checklists/parallelisme.md`). Pas de `sleep` dans ta conversation ni d'interrogation à la main : tu es relancé à la fin de chaque agent (attente de CI ou de serveur : règle de `checklists/parallelisme.md` § 4, avec `Monitor` en boucle `until`). Plafond de 8 agents simultanés ; relève l'usage avant chaque vague. Les agents de phase 0 lancés en arrière-plan (inventaire des invariants…) doivent avoir rendu leur résultat avant le message de phase 1.

## 1 bis. Zone, framework de test et invariants (`checklists/qualite.md`)
- [ ] **Zone** : le code touché par la demande et ses dépendances directes (appelés et appelants), d'après l'exploration. Elle sert à l'inventaire des invariants et au lot de réduction ; note-la dans le fichier d'état.
- [ ] **Framework de test** : y en a-t-il un (commande de test, dossier de tests) ? Quel outil de test de propriété (Hypothesis, fast-check, proptest, QuickCheck, jqwik…) ? **Aucun framework** : prépare, pour la phase 1, la proposition d'en ajouter un minimal (pré-autorisation) ; sans accord, un script de vérification reproductible par bug.
- [ ] **Inventaire des invariants implicites** : lance un sous-agent `Explore` (`opus`, `medium`, lecture seule) sur la zone (un par sous-zone si elle est vaste). Il rend la liste (énoncé, où, source) ; avec plusieurs agents, tu renumérotes les `INV-xx` pour qu'ils soient uniques ; tu l'écris avec Write dans `.dev-team/invariants.md` (modèle `templates/invariants.md`), statut initial « à prouver ». Complète-le au plan technique si le plan touche une zone nouvelle.

## 2. Environnement à transmettre aux briefs
- [ ] OS et shell (ex. Windows : Git Bash), interpréteurs (`py` ou `python`, `node` et sa version, `JAVA_HOME`…).
- [ ] Fins de ligne : `core.autocrlf`, `.gitattributes`, fichiers en CRLF.
- [ ] Outils de build du projet et pièges connus (variables d'environnement, ordre des commandes, services à lancer, fichiers générés).
- [ ] Tout cela va dans le bloc « Environnement » de chaque brief et dans le fichier d'état.

## 3. Environnement Git
- [ ] `git --version` ; SHA de base (`git rev-parse -q --verify HEAD`, vide si le dépôt n'a aucun commit), noté en valeur littérale ; `git status --porcelain` (les fichiers non suivis ou modifiés de l'utilisateur restent intacts et ne sont jamais commités).
- [ ] **Hooks de commit** : `git config core.hooksPath`, `"$(git rev-parse --git-path hooks)"` hors `*.sample`, `.husky/`, `.pre-commit-config.yaml`, `lint-staged` dans `package.json`. Leur présence décide du cas 1 de l'arbre de décision (`checklists/commits-et-isolation.md`).
- [ ] **Signature GPG/SSH** : lis `git config commit.gpgsign` et `gpg.format` ; si la signature est active, teste-la sans toucher la branche : `git commit-tree -S 'HEAD^{tree}' -p HEAD -m test </dev/null >/dev/null`. Un échec devient une question en phase 1. Dépôt **sans aucun commit** : la base est vide (premier commit), les commandes à plage s'écrivent sans plage, et le test se fait sans `-p`, sur un arbre vide : `git commit-tree -S $(git mktree </dev/null) -m test </dev/null >/dev/null`.
- [ ] Un **index non vide**, ou des fichiers prévus au plan déjà modifiés par l'utilisateur : question en phase 1.
- [ ] **Fichier d'état** : `.dev-team/etat.md` à la racine du dépôt (pas dans `.claude/` ni `.git/`, dont les écritures demandent souvent une confirmation). Exclusion une seule fois : `mkdir -p "$(git rev-parse --git-common-dir)/info"`, puis ajoute à `info/exclude` (si elles n'y sont pas) les lignes `.dev-team/` et `.claude/worktrees/`. Il n'est jamais commité (les agents n'ajoutent que des chemins explicites). `.dev-team/invariants.md` est dans le même dossier : déjà exclu, jamais commité.

## 4. Jetons et accès
- [ ] Accès en écriture et push au dépôt, branche de travail, dépendances installables, hôtes réseau, autres dépôts, services externes.
- [ ] **GitHub** : ne te fie pas à `gh auth status` (faux négatif observé). Teste l'accès réel : `gh api repos/{owner}/{repo} --jq .permissions`.
- [ ] **GitLab** : `glab auth status` si `glab` est présent ; sinon un appel API en lecture (`/api/v4/user` ou `personal_access_tokens/self`). Le jeton est lu dans une variable d'environnement ou un fichier, jamais écrit en clair dans la commande.
- [ ] SSH : `ssh -o BatchMode=yes -o ConnectTimeout=5 <hôte> true`. NAS ou serveur de déploiement : joignables ?
- [ ] Clés d'API ou secrets nécessaires : jamais en clair dans le chat ni dans un dépôt.
- [ ] Accès **en lecture** aux données de production (base, API, NAS) si P6 ou les hypothèses des tests en ont besoin : à demander en phase 1.
- [ ] Un jeton expiré ou un accès manquant devient une demande en phase 1.

## 5. Outils, sources et vérification réelle
- [ ] Navigateurs et outils disponibles, selon `references/outils.md` dans le dossier du skill (vérifie leur présence avec `ToolSearch`).
- [ ] Si la demande renvoie à une maquette (Figma), une spec (Notion, Drive) ou parle d'un style visuel : lis-les maintenant (voir `references/outils.md`) ; ils alimentent l'inventaire.
- [ ] **Méthode de vérification réelle** (P6) : où et comment l'utilisateur verra le résultat (app lancée, navigateur, Studio, URL de production, NAS), avec quels outils, et quelles données réelles lire en lecture seule pour contrôler les hypothèses des tests.
- [ ] Si un environnement exécutable existe mais qu'un outil manque (aucun navigateur, Studio non pilotable) : prépare la question de phase 1 « accepter le statut non vérifiable faute d'outil pour P6 ? ». Sans accord explicite, ce cas donne NON VERT.

## 5 bis. Sous-sessions et dépendances en worktree
- [ ] **Outils de sous-session** (`references/sous-sessions.md`) : cherche-les avec `ToolSearch` : desktop `mcp__ccd_session__start_session`, `mcp__ccd_session_mgmt__list_sessions`, `get_session`, `list_events`, `set_session_model`, `set_session_effort`, `SendMessage` ; cloud `mcp__claude-code-remote__create_session`, `send_message`, `list_sessions`, `list_events`, `get_session` ; aussi `interrupt_session`, `archive_session` et `Monitor`. Note dans le fichier d'état ceux qui existent **et le mode (desktop ou cloud)** ; aucun : tout en sous-agents. En cloud : le SHA de base est-il sur le distant et le push de la branche d'une session est-il possible (sinon « non pris en charge », sous-agents) ? Mode de permission que l'outil expose, le cas échéant. Relève l'usage (`get_usage`) : plafond de 6 sous-sessions simultanées et de 3 agents simultanés par session.
- [ ] **Plan de sous-sessions** : domaines pressentis (un par domaine ou gros lot ; petits lots : sous-agents), à annoncer dans le message de phase 1 (une réponse de l'utilisateur est alors toujours attendue) pour qu'elles soient lancées en tout premier dans le tour qui suit. Registre `.dev-team/sessions.md` (modèle `templates/sessions.md`), exclu comme l'état.
- [ ] **Installation hors ligne des dépendances** pour les worktrees (agents natifs et sessions) : trouve la commande qui marche sans réseau (`npm ci --prefer-offline`, `uv sync`, `pip install -r <fichier>` depuis le cache, etc.), teste-la si possible et note-la dans le fichier d'état et dans le bloc « Environnement » des briefs. Aucune commande fiable : le développeur écrit ses tests sans les lancer et la preuve rouge/vert vient de l'arbre intégré (`checklists/parallelisme.md` § 2).

## 6. Actions à pré-autoriser (liste pour la phase 1)
Le classifieur de permissions bloque sinon en cours de route. Dresse la liste de ce qui sera nécessaire, parmi :
- fusion, déploiement (le push de la branche et la MR sont couverts par l'option de livraison « MR + vérification réelle ») ;
- écriture en production ou dans un `.env` ;
- réécriture d'historique ;
- publication (paquet, release, jeu, store) ;
- droits d'assets (Roblox, etc.), élévation administrateur ;
- écriture dans Notion, Drive, Gmail ;
- ajout d'un framework de test minimal si le dépôt n'en a pas (liste les fichiers de configuration et la dépendance de développement qu'il ajoute) ;
- push des branches de session et suppression des branches distantes de session (mode cloud, `references/sous-sessions.md` § 10) ;
- tout autre geste sensible propre au projet.

## 7. Budget
- [ ] Par défaut : s'arrêter vers **70 % de la fenêtre d'usage de 5 h**, ou la valeur donnée par l'utilisateur.
- [ ] Suivi par l'outil `get_usage` s'il existe (cherche-le avec `ToolSearch`). Sinon : suis le temps écoulé et le nombre d'agents lancés, et arrête-toi plus tôt.
- [ ] Abonnement Claude uniquement : jamais de clé d'API payante.

## 8. Actions manuelles
- [ ] Si une action manuelle de l'utilisateur est prévisible : vérifie qu'elle est faisable en lisant l'état réel (la propriété ou l'option existe-t-elle encore ?), prépare des étapes exactes (où cliquer) et regroupe toutes ces demandes dans la phase 1.
- [ ] **Commande à lancer par l'utilisateur sur son PC** : elle copie sa sortie dans le presse-papiers, pour qu'il la colle dans le chat. Utilise le shell noté dans l'environnement (§ 2) :
  - **Git Bash** (shell par défaut de l'utilisateur, PC Windows) : termine par `> /dev/clipboard 2>&1` (sortie et erreurs). Pas de `| clip` : il abîme les accents.
  - **PowerShell**, si la commande l'exige : termine par `2>&1 | Set-Clipboard`.
  - **macOS** : `2>&1 | pbcopy`. **Linux** : `2>&1 | xclip -selection clipboard` (ou `wl-copy`) si disponible.
  - Plusieurs commandes : regroupe-les pour qu'une seule copie contienne toutes les sorties, ex. `{ cmd1; cmd2; } > /dev/clipboard 2>&1`.
  - Dis-le en une ligne : « lance ceci puis colle-moi le résultat ».
  - **Jamais** de commande qui copierait un secret (jeton, mot de passe, clé, contenu de `.env`) dans le presse-papiers.
  - **Sauf commande interactive** (mot de passe, `gh auth login`, confirmation) : celle-là s'affiche normalement, sans redirection. L'utilisateur rapporte le résultat, ou lance ensuite une commande de vérification non interactive dont la sortie est copiée dans le presse-papiers.
