# Commits signés, isolation et intégration

Détail de l'étape « Implémentation » de `SKILL.md`. Les développeurs reçoivent la partie qui les concerne dans leur brief (blocs « Signature » et « Isolation »). Les chemins vers les autres fichiers du skill sont relatifs au dossier du skill (`skills/dev/`).

## Arbre de décision (un seul, à appliquer pour chaque lot)
1. **Le dépôt a des hooks de commit** (ou n'a aucun commit) : **arbre courant**, parties sur **fichiers disjoints**, pas de commits parallèles ; les développeurs ne commitent pas et rendent la liste exacte de leurs fichiers ; l'advisor commite pour chacun, l'un après l'autre (mode par défaut, voir plus bas).
2. **Pas de hooks de commit, et plusieurs agents qui écrivent en parallèle** (développeurs, sous-agents mécaniques qui modifient du code) : chacun travaille en **worktree natif** (`isolation: "worktree"` de l'outil Agent), commite lui-même.
3. **Un seul développeur, ou des parties séquentielles** : **arbre courant**, le développeur commite lui-même.

Le repli de tout cas où le worktree natif ne marche pas est le cas 1 ou 3 : arbre courant, fichiers disjoints. Il n'y a **pas** de worktree créé à la main : le harnais refuse d'écrire hors de l'arbre principal de la session, alors que le worktree natif de l'outil Agent est accepté.

Un lot démarre **après** que le lot précédent et ses corrections ont été vérifiés : pas de chevauchement des développeurs qui écrivent (les briefs du lot suivant se préparent pendant la vérification). Découpe fine : plus il y a de parties sur fichiers disjoints, plus le lot est rapide (`checklists/parallelisme.md`) ; tous les développeurs d'un lot sont lancés dans un seul message. Une partie de réduction suit les mêmes règles de signature et d'isolation (`dev-team/developpeur-L<lot>-<partie>`) ; une partie « socle de test » est commitée (et, au cas 2, intégrée) avant les parties qui s'en servent, dont le SHA de base est alors celui qui la contient. Un sous-agent `mecanique` qui sert au contrôle d'un test par bug (retirer la correction, lancer, remettre) travaille seul dans l'arbre courant, sans commit, et laisse `git status --porcelain` vide.

## Signature par commits Git (rien dans le code source)
- Chaque développeur, et tout sous-agent qui modifie du code (y compris celui qui résout un conflit d'intégration ou un échec non attribuable), **commite lui-même** avant de rendre la main (sauf cas 1, voir plus bas).
- Il commite les fichiers de sa partie par chemin de fichier explicite, jamais un dossier : `git add -- <fichiers>` puis `git commit -- <fichiers>` (deux appels séparés). Ancien ET nouveau chemin en cas de renommage ou de suppression. Jamais `git add -A`, `git add .` ni `git commit -a`.
- Auteur : `--author="dev-team/<rôle>-L<lot>-<partie> <dev-team@noreply.invalid>"` (le committer reste la configuration de l'utilisateur). Message = résumé + trailers `Agent`, `Modele`, `Lot`, `Tour` (numéro du tour de vérification) et tout autre, dans un seul dernier paragraphe. L'advisor donne ce nom exact dans le champ « Signature » du brief. Un sous-agent mécanique (`general-purpose`) qui modifie du code reçoit le même bloc, avec le rôle `mecanique` (`dev-team/mecanique-L<lot>-<partie>`).
- Avant de rendre la main, `git status --porcelain -- <ses fichiers>` est vide (s'il commite lui-même).
- Pas d'amend, de rebase ni de réécriture ; réessai jusqu'à 5 fois si `index.lock` existe, jamais de suppression du verrou, échec signalé après 5 essais.
- `--no-verify`, `--no-gpg-sign` et `-c commit.gpgsign=false` sont interdits sans accord donné par l'utilisateur en phase 1 : un hook ou une signature en échec est un échec attribué à l'agent concerné, jamais contourné (adapter le message au format qu'exige un hook `commit-msg`, commitlint…, n'est pas un contournement).
- Les commits sont **gardés tels quels** à la livraison (pas de squash). Le fichier d'état `.dev-team/etat.md` n'est jamais commité : les agents n'ajoutent que des chemins explicites.

## Cas 1 : hooks de commit (ou dépôt sans commit)
Les hooks peuvent mettre de côté les changements non indexés d'un autre agent : pas de commits parallèles dans le même arbre, et pas de worktree.
- Les développeurs ne commitent pas et rendent la liste exacte de leurs fichiers, anciens et nouveaux chemins (champ « Mode de commit » du brief). À la fin du lot, l'advisor commite pour chacun, l'un après l'autre, avec la même signature (`--author` + trailers) et le trailer `Commite-par: advisor`.
- Si un hook échoue pendant le commit de l'advisor, le développeur concerné corrige avant la vérification du lot (brief de correction), sans compter comme tour de vérification ; **2 essais au plus** : si le second commit échoue encore, l'échec compte comme un échec de la vérification du lot (tour normal, attribué à ce développeur).
- Dépôt **sans aucun commit** : pas de worktree (il n'y a pas de commit de départ). Le premier commit signé du lot rend le cas 2 possible pour les lots suivants (s'il n'y a pas de hooks).
- **Lot de réduction au cas 1** : deux vagues séquentielles. Vague 1 : le filet de caractérisation (écrit sur le comportement **après** la fonctionnalité), vert, **commité par l'advisor**. Vague 2 : la réduction, lancée après ce commit. Un revert de réduction (ci-dessous) n'est pas commité par son agent : l'advisor commite pour lui avec `Commite-par: advisor`.

## Cas 2 : worktree natif
Le worktree natif part de la branche distante par défaut, pas de la branche de travail : le brief donne donc le SHA de base. Une commande git par appel. Les SHA sont écrits en valeur littérale (l'état du shell ne persiste pas d'un appel à l'autre) et notés dans `.dev-team/etat.md`.
1. **Advisor** : tout est commité (un SHA non commité n'existe pas dans le worktree) ; note `git rev-parse -q --verify HEAD` (le SHA de base) et le met dans le champ « Isolation » de chaque brief.
2. **Développeur** :
   1. `git checkout --detach <sha de base>` ;
   2. **garde** : `git rev-parse HEAD` doit rendre exactement le SHA de base ; sinon il s'arrête et le signale sans rien modifier ;
   3. implémente, puis commite signé (voir ci-dessus) ;
   4. `git branch -f dev-team/L<lot>-<partie> HEAD` ;
   5. donne dans sa sortie les SHA de ses commits, le nom de la branche et le chemin du worktree.
3. **Gardes de l'advisor avant le cherry-pick** (pour chaque partie) :
   1. `git merge-base --is-ancestor <sha de base> dev-team/L<lot>-<partie>` réussit ;
   2. `git rev-list --count <sha de base>..dev-team/L<lot>-<partie>` est supérieur à 0 (sinon : pas de cherry-pick, la partie est vide, on le note) ;
   3. `git log --format=%an <sha de base>..dev-team/L<lot>-<partie>` ne rend que des auteurs `dev-team/…`.
   Une garde qui échoue (1 ou 3) se traite **avant la vérification du lot**, dans l'arbre courant : ne rien intégrer de cette partie, puis la confier à un développeur par un brief de correction. Ce n'est pas un échec de porte et cela ne compte pas comme un tour de vérification. Une partie vide (garde 2) est seulement notée, sauf si la garde de nettoyage ci-dessous trouve du travail non commité dans son worktree.
4. **Intégration** : `git cherry-pick <sha de base>..dev-team/L<lot>-<partie>` (l'auteur est conservé).
5. **Nettoyage**, une fois le cherry-pick terminé (résolution de conflit comprise) et **avant la vérification du lot** :
   1. **garde contre la perte de travail** : `git -C <chemin du worktree> status --porcelain` doit être **vide**. Sinon, **ne supprime rien** : récupère le travail (demande au développeur de le commiter, ou reprends-le par `SendMessage`). Ne récupère que les **fichiers de la partie** ; les artefacts non suivis (build, dépendances) sont signalés dans le fichier d'état puis supprimés avec le worktree ;
   2. `git worktree remove --force <chemin>` (toléré si le worktree n'existe déjà plus), puis `git worktree prune` ;
   3. `git branch -D dev-team/L<lot>-<partie>`, et aussi la branche `worktree-agent-*` laissée par le harnais **pour cette partie** (`git branch --list 'worktree-agent-*'` ; jamais celles d'une partie non intégrée ni d'une autre session).
6. **Dépendances dans le worktree** (`node_modules`, `.venv`…) : si la phase 0 a noté une commande d'**installation hors ligne** (`npm ci --prefer-offline`, `uv sync`, `pip install -r <fichier>` depuis le cache…), elle figure dans le brief et le développeur la lance dans son worktree avant de tester ; jamais d'installation qui exige le réseau, jamais de contournement. Sans commande notée ou si elle échoue : il **écrit ses tests sans les lancer**, le signale, et la preuve rouge/vert est produite dans l'**arbre intégré** : le vert par un agent Tests, le rouge par un agent `mecanique` (`checklists/qualite.md` § 3). Une partie qui lance des tests n'est séquentielle que si elle partage une ressource (port, base, `dist/`, cache) ou si ses tests lisent des fichiers d'autres parties en cours d'écriture (`checklists/parallelisme.md` § 2).

## Reprise d'un agent et corrections
- Une **correction** (échec de porte) se fait **toujours dans l'arbre courant**, par un nouveau brief de correction, après l'intégration et le nettoyage. Jamais dans un worktree.
- On ne reprend un agent par `SendMessage` qu'**avant** le nettoyage de son worktree (ex. agent arrêté à sa limite de tours d'agent, `maxTurns`, en plein lot). Si `SendMessage` échoue après un redémarrage, relance depuis l'état noté.

## Annulation d'une réduction (revert signé)
Confiée à un sous-agent `general-purpose` signé `dev-team/mecanique-L<lot>-revert`, dans l'arbre courant : une commande git par appel, `git revert --no-commit <sha>` pour chaque commit de réduction **et chaque commit de correction de la réduction** (SHA littéraux notés dans `.dev-team/etat.md`), **du plus récent au plus ancien**, puis `git commit --author="dev-team/mecanique-L<lot>-revert <dev-team@noreply.invalid>" -m "<résumé>" -m "<trailers>"` (trailers `Agent`, `Modele`, `Lot`, `Tour` dans un seul dernier paragraphe ; sans chemins, interdit en cours de revert). Cas 1 (hooks) : l'agent ne commite pas, l'advisor le fait pour lui avec la même signature et `Commite-par: advisor`. Conflit de revert : résolu par le même agent. Pas de réécriture d'historique. Le contrôle des signatures (P4) accepte ce commit comme tout commit `dev-team/…`.

## Sous-sessions
Les sous-sessions (`references/sous-sessions.md`) suivent cet arbre de décision : sessions parallèles qui écrivent du code et dépôt sans hooks : `use_worktree: true`, branche `dev-team/L<lot>-<domaine>`, mêmes gardes avant cherry-pick ; hooks, dépôt sans commit ou `use_worktree` indisponible : arbre courant, fichiers disjoints par session, l'advisor commite pour chacune d'après le rapport. Le rapport est lu **avant** tout nettoyage. Particularités :
- **Worktree d'une session** : conservé d'un brief à l'autre, nettoyé **seulement à la fermeture** de la session (garde `git -C <wt> status --porcelain` vide) ; après intégration, seule la branche `dev-team/L<lot>-<domaine>` est supprimée. Avant tout nouveau brief, la session fait `git checkout --detach <sha intégré littéral>`, garde `git rev-parse HEAD`, `git status --porcelain` vide ; une session prévue pour plus tard reçoit son SHA de base dans son brief.
- **Agents d'une session** : même arbre de décision dans l'arbre de la session ; sans hooks et en parallèle, worktree natif, et c'est la **session** qui passe les gardes et cherry-pick leurs commits dans son arbre. Signature `dev-team/<rôle>-L<lot>-<domaine>-<partie>`, branche `dev-team/L<lot>-<domaine>-<partie>` (pas de collision entre sessions) ; le nettoyage des `worktree-agent-*` se limite aux branches de la partie intégrée.
- **Mode cloud** : conteneur et clone séparés, pas de worktree local ; la session pousse sa seule branche `dev-team/L<lot>-<domaine>` et l'advisor fait `git fetch` puis les mêmes gardes et le cherry-pick (protocole : `references/sous-sessions.md` § 10).

## Conflit de cherry-pick
Il est confié, avant la vérification du lot, à un développeur désigné (de préférence celui de la partie concernée), qui le résout et le commite signé : `git add -- <fichiers résolus>`, vérifier que `git diff --cached --name-only` ne contient que ces fichiers, puis `git commit` **sans chemins** (interdit en cours de cherry-pick) avec le trailer `Origine: <auteur d'origine> <sha d'origine>` dans le dernier paragraphe, puis `git cherry-pick --continue` s'il reste des commits. Ce n'est ni un échec de porte ni un tour de vérification.
