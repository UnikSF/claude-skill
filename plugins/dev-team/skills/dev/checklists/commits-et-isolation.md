# Commits signés, isolation et intégration

Détail de l'étape « Implémentation » de `SKILL.md`. Les développeurs reçoivent la partie qui les concerne dans leur brief (bloc « Signature » et bloc « Isolation »).

## Signature par commits Git (rien dans le code source)
- Chaque développeur, et tout sous-agent qui modifie du code (y compris celui qui résout un conflit d'intégration ou un échec non attribuable), **commite lui-même** avant de rendre la main (sauf hooks de commit, voir plus bas).
- Il commite les fichiers de sa partie par chemin de fichier explicite, jamais un dossier : `git add -- <fichiers>` puis `git commit -- <fichiers>` (deux appels séparés). Ancien ET nouveau chemin en cas de renommage ou de suppression. Jamais `git add -A`, `git add .` ni `git commit -a`.
- Auteur : `--author="dev-team/<rôle>-L<lot>-<partie> <dev-team@noreply.invalid>"` (le committer reste la configuration de l'utilisateur). Message = résumé + trailers `Agent`, `Modele`, `Lot`, `Tour` (et tout autre) dans un seul dernier paragraphe. L'advisor donne ce nom exact dans le champ « Signature » du brief. Un sous-agent mécanique (`general-purpose`) qui modifie du code reçoit le même bloc, avec le rôle `mecanique` (`dev-team/mecanique-L<lot>-<partie>`).
- Avant de rendre la main, `git status --porcelain -- <ses fichiers>` est vide (s'il commite lui-même).
- Pas d'amend, de rebase ni de réécriture ; réessai jusqu'à 5 fois si `index.lock` existe, jamais de suppression du verrou, échec signalé après 5 essais.
- `--no-verify`, `--no-gpg-sign` et `-c commit.gpgsign=false` sont interdits sans accord donné par l'utilisateur en phase 1 : un hook ou une signature en échec est un échec attribué à l'agent concerné, jamais contourné (adapter le message au format qu'exige un hook `commit-msg`, commitlint…, n'est pas un contournement).
- Les commits sont **gardés tels quels** à la livraison (pas de squash).

## Hooks de commit détectés
Les hooks peuvent mettre de côté les changements non indexés d'un autre agent : pas de commits parallèles dans le même arbre.
- **Mode par défaut** : les développeurs ne commitent pas et rendent la liste exacte de leurs fichiers, anciens et nouveaux chemins (champ « Mode de commit » du brief) ; l'advisor commite pour chacun, l'un après l'autre, à la fin du lot, avec la même signature (`--author` + trailers) et le trailer `Commite-par: advisor`. Les parties sont alors sur des fichiers disjoints dans l'arbre courant.
- Un worktree isolé par développeur reste possible si les hooks y fonctionnent (un worktree neuf peut manquer de `node_modules`, etc.) : le développeur commite alors lui-même dans son worktree.
- Si un hook échoue pendant le commit de l'advisor, le développeur concerné corrige avant la vérification du lot, sans compter comme un tour (comme un conflit d'intégration) ; **2 essais au plus** : si le second commit échoue encore, l'échec compte comme un échec de la vérification du lot (tour normal, attribué à ce développeur).

## Quand isoler
- **Un seul développeur, ou des parties séquentielles** : arbre courant, sans isolation.
- **Plusieurs agents qui écrivent en parallèle** (développeurs, sous-agents mécaniques qui modifient du code) : chacun travaille en `isolation: "worktree"` (option native de l'outil Agent). Le harnais refuse en effet d'écrire hors de l'arbre principal de la session : sans isolation, des lots entiers reviennent vides.
- **Dépôt sans aucun commit** : pas de worktree (il n'y a pas de commit de départ) ; parties sur fichiers disjoints dans l'arbre courant, et si le dépôt a des hooks l'advisor commite pour chacun (mode par défaut). Le premier commit signé du lot rend l'isolation possible pour les lots suivants.
- Un lot démarre **après** que le lot précédent et ses corrections ont été vérifiés : pas de chevauchement.

## Procédure du worktree natif
Le worktree natif part de la branche distante par défaut, pas de la branche de travail : le brief donne donc le SHA de base.
1. **Advisor** : note `git rev-parse -q --verify HEAD` (le SHA de base) juste avant de lancer le lot, et le met dans le champ « Isolation » de chaque brief. Les commits de base doivent être faits : un SHA non commité n'existe pas dans le worktree.
2. **Développeur**, une commande git par appel :
   1. `git checkout --detach <sha de base>` ;
   2. implémente, puis commite signé (voir ci-dessus) ;
   3. `git branch -f dev-team/L<lot>-<partie> HEAD` ;
   4. donne dans sa sortie le SHA de ses commits, le nom de la branche et le chemin du worktree.
3. **Advisor**, quand tous ont rendu la main : `git cherry-pick <sha de base>..dev-team/L<lot>-<partie>` pour chaque partie (l'auteur est conservé ; pas de cherry-pick si le développeur n'a rien commité : plage vide).
4. **Nettoyage**, une fois le cherry-pick terminé (résolution de conflit comprise) et **avant la vérification du lot** : `git worktree remove --force <chemin>` (chemin donné par le développeur, ou lu dans `git worktree list`), `git worktree prune`, `git branch -D dev-team/L<lot>-<partie>`.
5. Un développeur sans dépendances installées dans son worktree (`node_modules`, etc.) le signale au lieu de contourner ; sa vérification ciblée peut être « aucune ».

## Repli : worktree manuel
Seulement si l'option native n'est pas disponible ou ne fonctionne pas : `git worktree add -b dev-team/L<lot>-<partie> .claude/worktrees/<nom> HEAD`, avec le chemin ajouté à `"$(git rev-parse --git-common-dir)/info/exclude"`. Le développeur commite dans le worktree ; l'intégration (`git cherry-pick <sha>..dev-team/L<lot>-<partie>`, `<sha>` = HEAD à la création) et le nettoyage sont les mêmes que ci-dessus.

## Conflit de cherry-pick
Il est confié, avant la vérification du lot, à un développeur désigné (de préférence celui de la partie concernée), qui le résout et le commite signé : `git add -- <fichiers résolus>`, vérifier que `git diff --cached --name-only` ne contient que ces fichiers, puis `git commit` **sans chemins** (interdit en cours de cherry-pick) avec le trailer `Origine: <auteur d'origine> <sha d'origine>` dans le dernier paragraphe, puis `git cherry-pick --continue` s'il reste des commits. Ce n'est ni un échec de porte ni un tour.
