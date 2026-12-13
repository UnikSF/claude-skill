# Commits signés, isolation et intégration

À lire quand plusieurs agents écrivent du code, quand le dépôt a des hooks de commit, ou pour annuler une réduction. But : chaque ligne reste attribuable à l'agent qui l'a écrite, aucun travail n'est perdu, et les fichiers de l'utilisateur ne partent jamais dans un commit.

## Signature
- Auteur : `dev-team/<rôle>-<partie> <dev-team@noreply.invalid>` (ex. `dev-team/developpeur-api`, `dev-team/mecanique-revert`, `dev-team/advisor-integration`). Le committer reste la configuration Git de l'utilisateur.
- Tâche confiée à Antigravity : auteur `dev-team/agy-<modèle>-<partie> <dev-team@noreply.invalid>`, trailers `Agent: agy-<modèle>-<partie>`, `Modele: <slug agy>` et `Commite-par: advisor`. agy ne commite pas : après `git status --porcelain` (rien hors de sa partie), l'advisor ou un agent `mecanique` commite à sa place, comme pour un dépôt à hooks.
- Trailers dans un seul dernier paragraphe : `Agent: <rôle>-<partie>`, `Modele: <modèle>/<effort>`.
- `git add -- <fichiers>` puis `git commit --author=… -m "<résumé>" -m "<trailers>" -- <fichiers>` : des fichiers, pas des dossiers ; ancien et nouveau chemin pour un renommage ou une suppression.
- `index.lock` présent : réessayer après une courte attente, sans le supprimer (un autre agent est en train de commiter).
- Retrouver l'auteur : `git log --format='%h %an' -- <fichier>`, `git blame <fichier>`.

## Choisir l'isolation
- Un seul agent qui écrit, ou des agents l'un après l'autre : arbre courant, chaque agent commite.
- Plusieurs agents en parallèle, dépôt sans hooks de commit : worktree natif de l'outil Agent (`isolation: "worktree"`). Un worktree créé à la main ne marche pas : le harnais refuse d'écrire hors de l'arbre principal.
- Dépôt avec hooks de commit, ou sans aucun commit : arbre courant, fichiers disjoints. Les agents ne commitent pas (un hook peut mettre de côté les changements d'un autre agent) ; ils rendent la liste de leurs fichiers et tu commites pour chacun, l'un après l'autre, avec sa signature et le trailer `Commite-par: advisor`.

## Worktree natif
Le worktree part de la branche distante par défaut, pas de la branche de travail : il faut donc donner un SHA de base, en valeur littérale (l'état du shell ne persiste pas d'un appel à l'autre).
1. Toi : tout est commité, tu notes `git rev-parse HEAD` dans l'état et dans le brief.
2. L'agent : `git checkout --detach <sha>`, vérifie que `git rev-parse HEAD` rend ce SHA (sinon il s'arrête), travaille, commite, puis `git branch -f dev-team/<partie> HEAD`. Il rend ses SHA, sa branche et le chemin du worktree.
3. Gardes avant d'intégrer : `git merge-base --is-ancestor <sha> dev-team/<partie>`, plage non vide (`git rev-list --count <sha>..dev-team/<partie>`), auteurs tous `dev-team/…`.
4. Intégration : `git cherry-pick <sha>..dev-team/<partie>` (l'auteur est conservé). Un conflit est confié à un agent, qui le résout, puis `git add -- <fichiers résolus>`, `git commit --author=…` sans chemins (git refuse les chemins pendant un cherry-pick) avec le trailer `Origine: <auteur> <sha>`, et `git cherry-pick --continue`.
5. Nettoyage : seulement si `git -C <worktree> status --porcelain` est vide (sinon le travail non commité serait perdu) ; puis `git worktree remove --force <chemin>`, `git worktree prune`, et suppression des branches `dev-team/<partie>` et `worktree-agent-*` de cette partie.

Dépendances dans un worktree (`node_modules`, `.venv`) : une installation hors ligne (`npm ci --prefer-offline`, `uv sync`) si elle marche ; sinon l'agent écrit ses tests sans les lancer et la preuve rouge/vert se fait dans l'arbre intégré.

Une correction après la vérification finale se fait dans l'arbre courant, par un nouveau brief. Un agent arrêté en plein travail se reprend par `SendMessage` avant le nettoyage de son worktree.

## Annuler une réduction
Un agent signé `dev-team/mecanique-revert`, dans l'arbre courant : `git revert --no-commit <sha>` pour chaque commit de réduction et de correction de la réduction (SHA notés dans l'état), du plus récent au plus ancien, puis un seul `git commit --author=…` sans chemins. Pas de réécriture d'historique.
