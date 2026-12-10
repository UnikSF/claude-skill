# Outils, skills et MCP utiles à l'advisor

Cette carte dit quoi utiliser quand c'est disponible, comment le détecter, et quoi faire sinon.
Règle générale : un outil absent n'est jamais bloquant. On applique le repli et on le note dans le fichier d'état.

## Détection au démarrage (phase 0)

- La liste « available skills » du prompt système fait foi. Un skill absent de cette liste n'existe pas pour cette session.
- Les outils MCP différés se chargent avec ToolSearch : `select:<nom>` si on connaît le nom exact, sinon des mots-clés.
- Un skill avec `disable-model-invocation: true` ne peut pas être appelé par l'outil Skill. C'est le cas de `plan-puis-critique`, `prosit` et `relais-cesi`. On en reprend seulement la méthode (voir la section Revue).
- Ne jamais supposer qu'un plugin du marketplace est installé. Vérifier d'abord.
- Noter dans le fichier d'état : skills disponibles, MCP chargés, navigateurs connectés, jeton Git valide, outil `advisor` présent ou non.

## Revue (porte P4)

### `code-review`
- Appel : `Skill(skill="code-review", args="high <cible>")`. La cible est **explicite** : la branche de travail par rapport à la base (`<base>..HEAD`), ou la PR/MR après le push. Ne laisse pas le skill deviner (il pourrait relire un autre diff).
- Vérifie que la revue couvre bien `<base>..HEAD` : compare la liste des fichiers qu'elle cite ou examine avec `git diff --name-only <base>..HEAD`. Sinon, relance avec une cible plus précise.
- JAMAIS `--fix`. Les corrections passent par des briefs aux développeurs, avec commits signés.
- `--comment` seulement si l'utilisateur l'a autorisé en phase 1 et que la MR ou PR existe.
- `max` seulement si l'utilisateur le demande.
- Chaque constat important devient un brief de correction.

### `security-review`
- À lancer si le changement touche : authentification, autorisations, secrets, données personnelles, réseau, entrées utilisateur, dépendances.

### Simplification (le skill `simplify` est interdit dans /dev)
- Le skill `simplify` applique lui-même ses correctifs : il contourne la signature par commits et l'attribution. **Ne l'appelle pas.**
- À la place, optionnel, avant la passe finale : un relecteur « simplification » (sous-agent `general-purpose`, `opus`, `medium`) lit le diff `<base>..HEAD` sans rien modifier et rend une liste de constats (fichier, ligne, simplification proposée).
- Les constats retenus deviennent des briefs de correction aux développeurs (signature, arbre courant).
- Le même relecteur, lancé pendant les lots précédents, **repère les candidats à la réduction** (code mort, doublons, abstractions inutiles, configuration superflue) pour le lot de réduction ; pour ce lot, un relecteur `opus` indépendant contrôle que le comportement est identique (voir `checklists/qualite.md`).

### Agents en parallèle et en arrière-plan
- Plusieurs appels `Agent` (et autres appels indépendants) dans **un même message** ; `run_in_background: true` pour les agents et commandes longues : tu es relancé à leur fin. Pas de `sleep` dans ta conversation (attentes de CI ou de serveur : voir « Attente de pipeline » ci-dessous et `checklists/parallelisme.md` § 4). Plafond : 8 agents simultanés.
- Inventaire des invariants : `Agent(subagent_type="Explore", model="opus")`, lecture seule ; il rend la liste, tu l'écris dans `.dev-team/invariants.md`.
- Mécanique (tests, lint, build, comptages, contrôles de signatures et de Markdown, captures « avant ») : `general-purpose`, `haiku`, effort `low`, sorties brutes.

### Outil `advisor`
- S'il est présent dans la session : le consulter aux décisions d'architecture et avant de conclure.

### Méthode de `plan-puis-critique`
Le skill n'est pas appelable, mais sa méthode l'est. Elle sert pour un changement important, avant de coder.
1. **Carte du terrain d'abord** (lecture seule) : fichiers touchés, rôle de chacun en une ligne, flux concernés (qui appelle quoi), ce qui pourrait casser ailleurs.
2. **Plan** : changements fichier par fichier, ordre, vérifications prévues, hypothèses. Garde-le dans le fichier d'état ou dans le dossier de travail pour le transmettre tel quel.
3. **Critique par des regards neufs** : lance les sous-agents `general-purpose` (`opus`, `medium`) sans contexte, **en parallèle**, dans un seul message, en arrière-plan.
   - **3 critiques** si le changement touche plus de 5 fichiers ou une partie sensible (authentification, paiement, données, sécurité) ; **2** sinon.
   - Chacun reçoit seulement la tâche, le plan, la carte et la liste des fichiers à lire. Pas l'historique de la conversation, pas ton avis sur le plan.
   - Angles distincts : A angles morts et cas limites (entrées vides, erreurs, concurrence, compatibilité) ; B ce qui casse ailleurs (appelants, tests, données stockées, configuration) ; C sécurité et secrets.
   - Consigne commune : lire le code, **ne rien modifier**, rendre une liste courte de problèmes concrets, **chacun avec le fichier et la ligne**, et répondre « rien à signaler » s'il n'y a rien.
   - **Un avis sans fichier cité n'apporte rien** : écarte-le.
4. **Plan corrigé** : trie les retours (retenus avec la correction apportée, écartés avec la raison en une ligne), ajuste le plan. **N'attends pas l'accord de l'utilisateur** : /dev est autonome ; note le tri dans les décisions du fichier d'état.

## Vérification réelle (porte P6)

Le but est de voir le changement fonctionner, pas seulement de lire que les tests passent.

### Lancer l'application
- `Skill(skill="run")` pour lancer l'app. Chercher d'abord un skill projet de lancement.

### Navigateurs, dans l'ordre de préférence de l'utilisateur
1. Zen/Firefox : `mcp__claude-firefox__*`.
   - Charger par ToolSearch. Commencer par `tabs_context`.
   - DOM et JS d'abord. Scripts injectés de moins de 10 s. Pas de `await` au premier niveau.
   - Captures seulement pour le visuel.
2. Chrome : `mcp__claude-in-chrome__*`. Lire d'abord le skill `anthropic-skills:chrome-browser`.
3. Navigateur intégré : `mcp__Claude_Browser__*`. Lire d'abord le skill `anthropic-skills:built-in-browser`.

- Si aucun navigateur n'est connecté en phase 0 : le signaler dans le message de phase 1.
- Les extensions se déconnectent. Revérifier avant chaque usage, sinon passer au suivant.

### Application de bureau
- `anthropic-skills:computer-use`.

### Preuves
- Quand le changement est visuel : captures « avant » prises en phase 0 (avant toute modification) et « après » en P6. Le PO n'a pas de shell : donne-lui les chemins des fichiers à lire et tes constats écrits.
- À la fin, envoi des captures avec `SendUserFile` **si l'outil existe** (cherche-le avec `ToolSearch`) ; sinon, liste leurs chemins dans le compte rendu.
- Contrôle de chaque élément de l'inventaire : par script, DOM ou données quand c'est possible ; contrôle visuel sur un échantillon représentatif.
- Données réelles en lecture seule (base, API, NAS) pour vérifier les hypothèses dont dépendent les tests. Jamais d'écriture.

## Sources de la demande

- Figma (`mcp__Figma__*`) : si la demande cite une maquette, un style visuel ou une URL figma.com.
  - Charger le skill `figma-design-to-code` avant `get_design_context`.
  - Appeler `create_session` d'abord.
- Notion (`mcp__Notion__notion-search`, `notion-fetch`) : pour lire une spec ou un ticket cité.
- Google Drive et Gmail : en lecture, si la demande y renvoie.
- Jamais d'écriture dans ces services sans accord en phase 1.
- `claude-api` : si le travail touche l'API Claude ou un SDK Anthropic.
- Repli si l'outil manque : demander le contenu à l'utilisateur en phase 1 (texte, export ou capture).

## Livraison et attente de CI

### GitHub
- Utiliser `gh api` en REST. Pas `gh pr` : la GraphQL est refusée.
- `subscribe_pr_activity` pour suivre une PR GitHub.
- CI : `gh api repos/{owner}/{repo}/commits/{sha}/check-runs`.

- **Ne te fie pas à `gh auth status`** (faux négatif observé). Teste l'accès réel en phase 0 : `gh api repos/{owner}/{repo} --jq .permissions`.

### GitLab
- Phase 0 : `glab auth status` si `glab` est présent ; sinon un appel API en lecture (`/api/v4/user` ou `personal_access_tokens/self`). Le jeton est lu dans une variable d'environnement ou un fichier, **jamais écrit en clair dans la commande**.
- API REST avec le jeton disponible, ou push options `merge_request.create`.
- Un écart vu en production après fusion : nouvelle branche et nouvelle MR de correction, jamais de réécriture de la branche fusionnée.

### Attente de pipeline
- Attente de CI, de déploiement ou de serveur : jamais de `sleep` au premier plan, jamais d'interrogation répétée à la main. GitHub : `subscribe_pr_activity` si l'outil existe. Sinon (GitLab, autre CI, serveur local) : `Monitor` (`ToolSearch select:Monitor`) avec une boucle `until` qui interroge toutes les 60 s au moins, s'arrête sur tout état terminal (success, failed, canceled, skipped, manual) et a un délai maximal explicite. À défaut de `Monitor`, la même boucle en Bash `run_in_background` avec un `timeout`. Le `sleep` n'est permis qu'à l'intérieur de cette boucle d'arrière-plan (et pour la courte attente des développeurs sur `index.lock`). Pendant ce temps l'advisor prépare le lot suivant ou termine son tour ; à la notification, il lit l'état réel.
- Un job de déploiement rouge n'est pas forcément un échec du changement. Vérifier l'état réel avant de conclure.

### Jetons manquants
- `request_credential` si l'outil existe.
- Sinon, poser la question en phase 1.
- Jamais de secret dans le chat.

## Plugins de l'utilisateur (marketplace uniksf-skills)

- `pc-insomnia` : garde le PC éveillé automatiquement pendant que Claude travaille. Pour un long travail, conseiller dans le message de phase 1 la commande utilisateur `/insomnia <durée>`.
- `session-grid` (`/sessions`) : permet à l'utilisateur de suivre plusieurs sessions.
- Les autres plugins (cuisine, cesi, token-whip) ne servent pas à /dev.

## Sous-sessions Claude Code
- Création, pilotage, messages, contrainte du tour utilisateur, isolation, registre, budget et repli : `references/sous-sessions.md` (référence unique). Outils à charger par `ToolSearch` : `mcp__ccd_session__start_session`, `mcp__ccd_session_mgmt__list_sessions` (`{linked: true}`), `get_session`, `list_events`, `set_session_effort`, `set_session_model`, `SendMessage` ; en session cloud (conteneur séparé, protocole dédié) `mcp__claude-code-remote__create_session`, `send_message`, `list_sessions` (`{children: true}`), `list_events`, `get_session` ; `interrupt_session` et `archive_session` si disponibles ; `Monitor` pour le délai maximal. Détection en phase 0 ; aucun outil : tout en sous-agents.

## Outils de session utiles

- `Monitor` : attendre une condition (CI, serveur prêt, fichier créé) sans bloquer l'advisor.
- `SendMessage` : reprendre un sous-agent arrêté (limite de tours d'agent, `maxTurns`), **avant** le nettoyage de son worktree. Outil différé : faire `ToolSearch select:SendMessage` à chaque reprise. S'il échoue après un redémarrage, relancer depuis l'état noté. Une correction après vérification n'est pas une reprise : c'est un nouveau brief de correction dans l'arbre courant.
- `TaskStop` : arrêter une tâche de fond qui ne sert plus.
- `Workflow` : seulement si l'utilisateur l'a autorisé, par exemple pour une revue en éventail. Un workflow peut être perdu en plein lot : l'état noté permet de reprendre.
- `get_usage` : s'il existe, suivre le budget (défaut : s'arrêter vers 70 % de la fenêtre d'usage de 5 h). Sinon : suivre le temps écoulé et le nombre d'agents lancés, et s'arrêter plus tôt.
- `SendUserFile` : envoyer des fichiers (captures) à l'utilisateur, s'il existe ; sinon donner les chemins dans le compte rendu.
