# Outils utiles à /dev

À consulter quand tu cherches comment faire une chose précise. Un outil absent ne bloque rien : prends le repli et note-le dans l'état. La liste des skills disponibles du prompt système fait foi ; les outils MCP différés se chargent avec `ToolSearch` (`select:<nom>` ou mots-clés). Un skill marqué `disable-model-invocation` (ex. `plan-puis-critique`) ne s'appelle pas, mais sa méthode peut servir.

## Revue
- `code-review` : `Skill(skill="code-review", args="high <cible>")`, avec une cible explicite (`<base>..HEAD`, ou la MR après push) ; sinon il peut relire un autre diff. Pas de `--fix` : ses corrections échapperaient aux commits signés. `--comment` seulement si l'utilisateur l'a autorisé.
- `security-review` : si le changement touche authentification, droits, secrets, données personnelles, réseau, entrées utilisateur ou dépendances.
- Réfutation des trouvailles de `security-review` : un sous-agent `sonnet` en lecture seule, sans le raisonnement du relecteur, reçoit chaque trouvaille et tente de la réfuter (le chemin d'entrée existe-t-il, une validation ou un contrôle en amont l'arrête-t-il, l'exploitation tient-elle ?). Verdict par trouvaille : « prouvé » (fichier, ligne, chemin d'exploitation) ou « non prouvé » (raison). Seules les « prouvées » vont dans le rapport ; les autres sont listées à part.
- `claude-security` (plugin officiel d'Anthropic, marketplace `claude-plugins-official`) : scan d'un dépôt entier ou d'une branche, pour **ses propres dépôts seulement**, jamais la production ni un code tiers non fiable (le scan tourne sous les permissions de la session). Il annonce son coût en temps et en jetons avant de partir : lis-le et ne lance pas sans l'accord de l'utilisateur. Absent ou non installé : `security-review` et la réfutation ci-dessus. Pas d'installation sans l'accord de l'utilisateur.
- Le skill `simplify` applique lui-même ses corrections, hors signature : pour repérer ce qui peut être réduit, préfère un relecteur `sonnet` en lecture seule dont les constats deviennent des briefs.
- Critique d'un plan, pour un changement important ou risqué : 2 ou 3 sous-agents `sonnet` sans contexte, lancés ensemble, reçoivent la tâche, le plan et les fichiers à lire, sous des angles distincts (cas limites, ce qui casse ailleurs, sécurité), et rendent des problèmes avec fichier et ligne. Un avis sans fichier cité s'écarte. Tu tries sans attendre l'utilisateur.
- Outil `advisor`, s'il existe : à consulter pour une décision d'architecture.

## Délégation et second avis
- Antigravity (`agy -p`), autre famille de modèles : délégation par défaut et second avis d'office s'il est détecté, sauf « sans Antigravity » ; voir `antigravity.md`.

## Audit des instructions pour Claude
- Skill `claude-api` : `args="prompt-audit"` pour CLAUDE.md, skills, agents et descriptions d'outils ; `args="harness-audit"` pour du code qui appelle l'API Claude. À lancer en préparation si le dépôt en contient.
- Commande `/doctor prompt-audit` de Claude Code (après `claude update`) : c'est l'utilisateur qui la lance, sur ses propres CLAUDE.md et skills.

## Vérification réelle
- Lancer l'application : un skill de lancement du projet s'il existe, sinon `Skill(skill="run")`.
- Navigateurs, dans l'ordre de préférence de l'utilisateur : Zen/Firefox (`mcp__claude-firefox__*`, commencer par `tabs_context`, DOM et JS avant les captures) ; Chrome (`mcp__claude-in-chrome__*`, lire le skill `anthropic-skills:chrome-browser`) ; navigateur intégré (`mcp__Claude_Browser__*`, skill `anthropic-skills:built-in-browser`). Les extensions se déconnectent : revérifie avant usage.
- Application de bureau : `anthropic-skills:computer-use`.
- Test visuel répétable : Playwright, seulement si le dépôt en a déjà une suite (par exemple e2e) ; ses navigateurs sont déjà téléchargés sur le PC de l'utilisateur (`~/AppData/Local/ms-playwright`). Un plugin officiel `playwright` (Microsoft, serveur MCP lancé par `npx @playwright/mcp@latest`) existe dans `claude-plugins-official` : à proposer à l'utilisateur, jamais à installer sans son accord (téléchargement de paquets au premier lancement). Sans Playwright, le navigateur de l'ordre ci-dessus suffit.
- Reproduire une page depuis une référence : une capture de la référence (une URL seule donne un moins bon point de départ), les styles calculés et les textes lus dans le DOM par le navigateur, les images nécessaires ; construire, capturer au même gabarit d'écran, puis comparer capture contre capture et corriger, jusqu'à ressemblance. On reprend la structure et la mise en page, pas le contenu, les images ni la marque d'un tiers sans droit ; une clé d'API payante n'est pas un repli.
- Exécuter la branche : lancer le code livré depuis un worktree propre de la branche (`git worktree add --detach <dossier> <branche>` : on y exécute, on n'y écrit pas ; la limite de `commits.md` ne vise que les agents qui écrivent), et joindre au compte rendu les sorties des commandes, les journaux et les captures, pour que la preuve soit refaisable ; retire-le ensuite si son `git status --porcelain` est vide.
- Captures : fichiers donnés au PO par leur chemin (il n'a pas de shell), envoyées à l'utilisateur par `SendUserFile` s'il existe.
- Données réelles : en lecture seule.

## Sources de la demande
Figma (`mcp__Figma__*`, skill `figma-design-to-code` avant `get_design_context`), Notion (`notion-search`, `notion-fetch`), Google Drive et Gmail : en lecture ; écriture seulement si autorisée en phase 1. Outil absent : demander le contenu en phase 1.

## Dépôt distant et CI
- GitHub : `gh api` en REST (la GraphQL est refusée, donc pas `gh pr`) ; accès testé par `gh api repos/{owner}/{repo} --jq .permissions` ; CI par `gh api repos/{owner}/{repo}/commits/{sha}/check-runs` ; `subscribe_pr_activity` pour suivre une PR.
- GitLab : `glab auth status` ou un appel API en lecture ; jeton lu dans une variable ou un fichier, jamais écrit dans la commande ; MR par l'API ou `-o merge_request.create`.
- Attente : `Monitor` avec une boucle `until` (intervalle de 60 s ou plus, arrêt sur tout état terminal, délai maximal), à défaut Bash en arrière-plan avec `timeout`. Un job de déploiement rouge peut cacher un déploiement réussi : regarde l'état réel.
- Jeton manquant : `request_credential` s'il existe, sinon question en phase 1.

## Session
- `get_usage` : suivi du budget. Sans lui, suis le temps écoulé et le nombre d'agents, et arrête-toi plus tôt.
- `SendMessage` (différé, `ToolSearch select:SendMessage`) : reprendre un agent arrêté. S'il échoue après un redémarrage, relance depuis l'état.
- `TaskStop` : arrêter une tâche de fond inutile.
- Plugins de l'utilisateur : `pc-insomnia` (`/insomnia <durée>` garde le PC éveillé pendant un long travail), `session-grid` (`/sessions`, suivre plusieurs sessions).
