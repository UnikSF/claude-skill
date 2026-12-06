# Phase 0 — préparation silencieuse

Rien n'est écrit à l'utilisateur pendant cette phase. Les constats servent aux questions de la phase 1, au fichier d'état (`${CLAUDE_SKILL_DIR}/templates/etat.md`) et aux briefs. Une commande git par appel.

## 1. Dépôt et état initial
- [ ] `git fetch` en premier, avant de planifier ; compare la branche de travail à la branche distante.
- [ ] Explore le dépôt (stack, conventions, tests, CI), avec des sous-agents `Explore` si c'est large.
- [ ] Repère les **commandes de vérification** (tests, lint/typage, build) via `package.json`, `Makefile`, la CI, etc. **Lance-les avant toute modification** pour établir l'**état initial** ; note à part les échecs préexistants. Une commande qui exige réseau, secret ou service absent devient une demande d'accès en phase 1.
- [ ] Lance le PO fonctionnel en mode **cadrage** avec la demande et le contexte : il rend aussi l'**inventaire exhaustif** des éléments couverts.

## 2. Environnement à transmettre aux briefs
- [ ] OS et shell (ex. Windows : Git Bash), interpréteurs (`py` ou `python`, `node` et sa version, `JAVA_HOME`…).
- [ ] Fins de ligne : `core.autocrlf`, `.gitattributes`, fichiers en CRLF.
- [ ] Outils de build du projet et pièges connus (variables d'environnement, ordre des commandes, services à lancer, fichiers générés).
- [ ] Tout cela va dans le bloc « Environnement » de chaque brief et dans le fichier d'état.

## 3. Environnement Git
- [ ] `git --version` ; `base=$(git rev-parse -q --verify HEAD)` (vide si le dépôt n'a aucun commit) ; `git status --porcelain` (les fichiers non suivis ou modifiés de l'utilisateur restent intacts et ne sont jamais commités).
- [ ] **Hooks de commit** : `git config core.hooksPath`, `"$(git rev-parse --git-path hooks)"` hors `*.sample`, `.husky/`, `.pre-commit-config.yaml`, `lint-staged` dans `package.json`.
- [ ] **Signature GPG/SSH** : lis `git config commit.gpgsign` et `gpg.format` ; si la signature est active, teste-la sans toucher la branche : `git commit-tree -S 'HEAD^{tree}' -p HEAD -m test </dev/null >/dev/null`. Un échec devient une question en phase 1. Dépôt **sans aucun commit** : `base` est vide (premier commit), les commandes à plage s'écrivent sans plage, et le test se fait sans `-p`, sur un arbre vide : `git commit-tree -S $(git mktree </dev/null) -m test </dev/null >/dev/null`.
- [ ] Un **index non vide**, ou des fichiers prévus au plan déjà modifiés par l'utilisateur : question en phase 1.
- [ ] Crée le fichier d'état et exclus-le : `.claude/dev/etat.md`, ligne `.claude/dev/` ajoutée à `"$(git rev-parse --git-common-dir)/info/exclude"` (jamais commité).

## 4. Jetons et accès
- [ ] Accès en écriture et push au dépôt, branche de travail, dépendances installables, hôtes réseau, autres dépôts, services externes.
- [ ] `gh auth status` : le jeton est-il valide ? Jeton GitLab : un appel API en lecture le confirme. SSH (`ssh -T`), NAS ou serveur de déploiement : joignables ?
- [ ] Clés d'API ou secrets nécessaires : jamais en clair dans le chat ni dans un dépôt.
- [ ] Un jeton expiré ou un accès manquant devient une demande en phase 1.

## 5. Outils, sources et vérification réelle
- [ ] Navigateurs et outils disponibles, selon `${CLAUDE_SKILL_DIR}/references/outils.md` (vérifie leur présence avec `ToolSearch`).
- [ ] Si la demande renvoie à une maquette (Figma), une spec (Notion, Drive) ou parle d'un style visuel : lis-les maintenant (voir `references/outils.md`) ; ils alimentent l'inventaire.
- [ ] **Méthode de vérification réelle** (P6) : où et comment l'utilisateur verra le résultat (app lancée, navigateur, Studio, URL de production, NAS), avec quels outils, et quelles données réelles lire en lecture seule pour contrôler les hypothèses des tests.

## 6. Actions à pré-autoriser (liste pour la phase 1)
Le classifieur de permissions bloque sinon en cours de route. Dresse la liste de ce qui sera nécessaire, parmi :
- push de la branche, ouverture de MR/PR, fusion, déploiement ;
- écriture en production ou dans un `.env` ;
- réécriture d'historique ;
- publication (paquet, release, jeu, store) ;
- droits d'assets (Roblox, etc.), élévation administrateur ;
- écriture dans Notion, Drive, Gmail ;
- tout autre geste sensible propre au projet.

## 7. Budget
- [ ] Par défaut : s'arrêter vers **70 % de la fenêtre d'usage de 5 h**, ou la valeur donnée par l'utilisateur.
- [ ] Suivi par l'outil `get_usage` s'il existe (cherche-le avec `ToolSearch`).
- [ ] Abonnement Claude uniquement : jamais de clé d'API payante.

## 8. Actions manuelles
- [ ] Si une action manuelle de l'utilisateur est prévisible : vérifie qu'elle est faisable en lisant l'état réel (la propriété ou l'option existe-t-elle encore ?), prépare des étapes exactes (où cliquer) et regroupe toutes ces demandes dans la phase 1.
