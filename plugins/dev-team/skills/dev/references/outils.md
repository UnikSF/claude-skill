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
- Appel : `Skill(skill="code-review", args="high <cible>")` sur la branche ou le diff du travail.
- JAMAIS `--fix`. Les corrections passent par des briefs aux développeurs, avec commits signés.
- `--comment` seulement si l'utilisateur l'a autorisé en phase 1 et que la MR ou PR existe.
- `max` seulement si l'utilisateur le demande.
- Chaque constat important devient un brief de correction.

### `security-review`
- À lancer si le changement touche : authentification, autorisations, secrets, données personnelles, réseau, entrées utilisateur, dépendances.

### `simplify`
- Optionnel, après l'implémentation, sur le diff, avant la passe finale.
- Ses corrections sont faites par un développeur (signature), jamais appliquées directement.

### Outil `advisor`
- S'il est présent dans la session : le consulter aux décisions d'architecture et avant de conclure.

### Méthode de `plan-puis-critique`
Le skill n'est pas appelable, mais sa méthode l'est.
- Quand : changement important (plus de 5 fichiers) ou partie sensible.
- Lancer 2 ou 3 sous-agents `general-purpose` sans contexte, en parallèle.
- Angles : A angles morts et cas limites ; B ce qui casse ailleurs ; C sécurité.
- Ils reçoivent seulement la tâche, le plan et la liste des fichiers.
- Trier les retours, garder ce qui est fondé, ajuster le plan.
- Ne pas attendre l'accord de l'utilisateur : on est en mode autonome.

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
- Quand le changement est visuel : captures avant/après, envoyées à la fin avec `SendUserFile`.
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

### GitLab
- API REST avec le jeton disponible. Vérifier sa validité en phase 0.
- Ou push options `merge_request.create`.

### Attente de pipeline
- Utiliser l'outil `Monitor` (boucle jusqu'à une condition) plutôt que des `sleep` répétés.
- Un job de déploiement rouge n'est pas forcément un échec du changement. Vérifier l'état réel avant de conclure.

### Jetons manquants
- `request_credential` si l'outil existe.
- Sinon, poser la question en phase 1.
- Jamais de secret dans le chat.

## Plugins de l'utilisateur (marketplace uniksf-skills)

- `pc-insomnia` : garde le PC éveillé automatiquement pendant que Claude travaille. Pour un long travail, conseiller dans le message de phase 1 la commande utilisateur `/insomnia <durée>`.
- `session-grid` (`/sessions`) : permet à l'utilisateur de suivre plusieurs sessions.
- Les autres plugins (cuisine, cesi, token-whip) ne servent pas à /dev.

## Outils de session utiles

- `Monitor` : attendre une condition (CI, serveur prêt, fichier créé).
- `SendMessage` : reprendre un sous-agent. Outil différé : faire `ToolSearch select:SendMessage` à chaque reprise.
- `TaskStop` : arrêter une tâche de fond qui ne sert plus.
- `Workflow` : seulement si l'utilisateur l'a autorisé, par exemple pour une revue en éventail.
- `get_usage` : s'il existe, suivre le budget.
