# Outils utiles à /dev

À consulter quand tu cherches comment faire une chose précise. Un outil absent ne bloque rien : prends le repli et note-le dans l'état. La liste des skills disponibles du prompt système fait foi ; les outils MCP différés se chargent avec `ToolSearch` (`select:<nom>` ou mots-clés). Un skill marqué `disable-model-invocation` (ex. `plan-puis-critique`) ne s'appelle pas, mais sa méthode peut servir.

## Revue
- `code-review` : `Skill(skill="code-review", args="high <cible>")`, avec une cible explicite (`<base>..HEAD`, ou la MR après push) ; sinon il peut relire un autre diff. Pas de `--fix` : ses corrections échapperaient aux commits signés. `--comment` seulement si l'utilisateur l'a autorisé.
- `security-review` : si le changement touche authentification, droits, secrets, données personnelles, réseau, entrées utilisateur ou dépendances.
- Le skill `simplify` applique lui-même ses corrections, hors signature : pour repérer ce qui peut être réduit, préfère un relecteur `opus` en lecture seule dont les constats deviennent des briefs.
- Critique d'un plan, pour un changement important ou risqué : 2 ou 3 sous-agents `opus` sans contexte, lancés ensemble, reçoivent la tâche, le plan et les fichiers à lire, sous des angles distincts (cas limites, ce qui casse ailleurs, sécurité), et rendent des problèmes avec fichier et ligne. Un avis sans fichier cité s'écarte. Tu tries sans attendre l'utilisateur.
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
