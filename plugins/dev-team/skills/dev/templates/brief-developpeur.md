# Brief développeur — implémentation

Modèle à remplir et à transmettre tel quel au développeur. Il ne voit pas la conversation : tout doit être dans le brief.

## Contexte du dépôt
- Chemin : `<chemin absolu>` — branche de travail : `<branche>`
- Stack et conventions à respecter : `<langage, framework, style, structure>`
- Fichiers ou modules concernés : `<liste>`

## Règles de communication
- Écris tout en **français**, y compris les phrases entre deux appels d'outils. Jamais d'anglais.
- Aucun texte hors de ta sortie finale : pas de narration (« je vais lire… »), pas de plan, pas de résumé intermédiaire, pas de question à l'utilisateur. Si un point est ambigu, tranche, note-le dans ta sortie et continue.
- Markdown : modifie-le avec Edit ou Write uniquement, jamais avec `sed` ni un script JS.
- Une seule commande git par appel (pas de `&&`, `;` ni de pipe entre commandes git).
- Aucun secret, jeton ou mot de passe dans un fichier du dépôt ni dans un commit.

## Environnement
- OS et shell : `<ex. Windows, Git Bash>` — interpréteurs : `<py / python, node + version, JAVA_HOME…>`
- Fins de ligne : `<CRLF ou LF, core.autocrlf, .gitattributes>`
- Outils de build et pièges connus du projet : `<commandes, variables, services à lancer, fichiers générés>`
- Appuie-toi sur ces informations plutôt que de les redécouvrir ; signale celles qui se révèlent fausses.

## Objectif
`<une ou deux phrases : le pourquoi>`

## User stories (cadrage mis à jour avec les réponses de l'utilisateur)
`<En tant que…, je veux…, afin de…>`

## Critères d'acceptation
Pour chacun, la façon de le vérifier est indiquée.
1. `<Given / When / Then>` — vérification : `<test auto | commande | lecture de code | manuelle>`
2. …

## Inventaire des éléments couverts
Liste exhaustive du PO (écrans, objets, fonctions, cas) : la recette et la vérification réelle les cochent tous, pas seulement ceux que l'utilisateur a montrés. Traite ceux de ta partie.
1. `<élément>`
2. …

## Type de partie et objectifs de qualité
- Type : `<fonctionnalité | réduction | correction | socle de test>`
- **Invariants de ta partie** (ceux que l'advisor t'a attribués au plan, copiés de `.dev-team/invariants.md`, qui n'existe pas dans ton worktree) : `<ID, énoncé, où, statut>`. Chaque invariant « à prouver » est **prouvé** par un test (test de propriété si le dépôt a l'outil `<outil>` ; sinon tests d'exemples couvrant les bords ; sinon assertion + raisonnement écrit ; test de propriété à **graine fixe**) ou **contredit** par un contre-exemple concret (entrée → obtenu / attendu). Un contre-exemple est un bug : corrige-le avec son test de non-régression (dans un commit **séparé**, jamais dans un commit de réduction), ou, si le comportement est voulu, reformule l'invariant et dis pourquoi ; « hors demande » = code **non touché** par la demande **et** dont **aucun critère d'acceptation ni élément de l'inventaire ne dépend** : seulement alors, et si le brief le dit, signale-le **sans le corriger** (statut `contre-exemple signalé non corrigé (hors demande)`) ; sinon c'est un bug à corriger avec son test. Nom du test : `<…inv_<ID>…>`. Un invariant déjà « prouvé » n'est pas reprouvé.
- **Un test par bug** : tout bug que tu corriges (y compris un contre-exemple d'invariant) a un test dédié, nommé d'après le bug, qui **échoue sans ta correction**, par un **échec d'assertion qui montre le symptôme** (pas une erreur d'import ou de compilation) : écris-le, lance-le (rouge, sortie brute), corrige, relance (vert, sortie brute). Rouge impossible : explique-le et donne le contrôle le plus proche (test d'intégration, script reproductible). Framework de test : `<commande de test ; ou « aucun : script de vérification reproductible » ; ou « tu es le socle de test : ajoute `<framework minimal>` »>`.
- **Réduction** (type « réduction » seulement ; facultative, ses commits sont séparés de tout autre pour pouvoir être annulés) : zone `<fichiers>`, lignes à `<base>` `<par fichier>`, lignes avant réduction (code ajouté par la fonctionnalité compris) `<par fichier>`, objectif **−50 %** de lignes de code de production (code mort, doublons, abstractions inutiles, sur-ingénierie, configuration superflue), **comportement strictement identique** : cible `lignes de la zone après réduction ≤ 0,5 × lignes existantes à <base> + lignes ajoutées par la fonctionnalité` (dépôt sans commit : pas d'objectif chiffré, seulement le delta net). **Filet exécutable** : tests de caractérisation des points d'entrée de la zone, écrits sur le comportement **après la fonctionnalité**, `<fichiers du filet, SHA du commit>`, verts et **commités avant** de réduire (sinon écris-les d'abord et commite-les séparément ; en mode « tu ne commites PAS », ils sont déjà commités par l'advisor, dans une première vague séquentielle) ; tu ne modifies jamais les fichiers du filet. Dépendances directes : ne les réduis que si le filet les couvre, sinon liste-les comme « candidats à réduire ». **N'y touche pas** : assertions d'invariant, validations, API publique exportée, migrations, code généré ou vendored. Une suppression à la fois, tests ciblés après chacune ; jamais au prix de la lisibilité, de la sécurité ni des tests ; aucun test supprimé ; un export n'est supprimé qu'après `grep` de tous ses usages. Si −50 % est impossible sans risque : fais le maximum sûr et explique pourquoi, fichier par fichier. Si tu constates que ta réduction casse quelque chose, dis-le : l'advisor la corrige une fois ou l'annule (revert), sans escalade. Rends les lignes par fichier (`<cloc | tokei | scc | wc -l hors lignes vides et commentaires>`, après le formateur du dépôt) : à `<base>`, avant et après réduction ; fichier supprimé = 0 ; code déplacé hors zone non compté ; assertions d'invariant et tests ajoutés comptés à part.

## Hors périmètre
`<ce qui ne doit pas être fait>`

## Plan technique
- Approche : `<résumé>`
- Fichiers à modifier ou créer : `<liste avec le rôle de chaque changement>`
- Partie confiée à ce développeur : `<périmètre exact (fichiers), si découpage en parties>` — lot `<n>`

## Signature
- Auteur Git : `dev-team/<rôle>-L<lot>-<partie>` (ex. `dev-team/developpeur-L1-api` ; `mecanique` pour un sous-agent de tâche mécanique ; dans une sous-session : `dev-team/<rôle>-L<lot>-<domaine>-<partie>`), e-mail `dev-team@noreply.invalid`
- Mode de commit : `<tu commites toi-même | tu ne commites PAS (hooks de commit dans le dépôt) : rends la liste exacte de tes fichiers, anciens et nouveaux chemins ; l'advisor commite pour toi avec cette signature et le trailer `Commite-par: advisor`>`
- Trailers : `Agent: <rôle>-L<lot>-<partie>` · `Modele: <model>/<effort>` · `Lot: <n>` · `Tour: <n>` (numéro du tour de vérification), et tout autre (ex. `Co-Authored-By`), tous dans **un seul dernier paragraphe** du message.
- Commande : `git add -- <fichiers>` puis `git commit --author="<auteur> <dev-team@noreply.invalid>" -m "<résumé>" -m "<trailers>" -- <fichiers>`. Des **fichiers**, jamais des dossiers, uniquement ceux de ta partie. Renommage ou suppression : `mv` / `rm`, l'ancien ET le nouveau chemin dans `git add` et `git commit` (avec `git mv` / `git rm`, `git add` des seuls chemins encore présents, puis `git commit` de l'ancien et du nouveau chemin).
- Avant de rendre la main, `git status --porcelain -- <tes fichiers>` doit être vide (si tu commites toi-même).
- Jamais `git add -A`, `git add .` ni `git commit -a` ; les fichiers non suivis ou modifiés de l'utilisateur ne sont jamais commités.
- Interdits sans accord donné par l'utilisateur en phase 1 : `--no-verify`, `--no-gpg-sign`, `-c commit.gpgsign=false`. Un hook ou une signature en échec est un échec à signaler (commande, sortie), jamais à contourner ; adapter le message au format qu'exige un hook `commit-msg` n'est pas un contournement.
- Si `index.lock` existe, réessaie jusqu'à 5 fois avec une courte attente ; ne le supprime jamais ; après 5 essais, signale l'échec. Ne jamais amender, rebaser, réécrire un commit ni pousser.
- Ta sortie donne le SHA de tes commits.

## Isolation
Arbre de décision de l'advisor : (a) le dépôt a des hooks de commit ou n'a aucun commit : arbre courant, parties sur fichiers disjoints, l'advisor commite pour toi ; (b) pas de hooks et parties parallèles qui écrivent : worktree natif ; (c) un seul développeur ou parties séquentielles : arbre courant.
- Mode : `<arbre courant (cas a ou c) | worktree natif (cas b, isolation: "worktree")>`
- Si worktree natif : SHA de base de l'advisor : `<sha, valeur littérale>`. Le worktree natif part de la branche distante par défaut, pas de la branche de travail. Une commande git par appel : (1) `git checkout --detach <sha>` ; (2) garde : `git rev-parse HEAD` doit rendre exactement ce SHA, sinon arrête-toi et signale-le sans rien modifier ; (3) implémente et commite signé (voir ci-dessus) ; (4) `git branch -f dev-team/L<lot>-<partie> HEAD`. Donne dans ta sortie les SHA de tes commits, le nom de la branche et le chemin du worktree. Dépendances dans le worktree (`node_modules`, `.venv`…) : commande d'**installation hors ligne** notée en phase 0 : `<commande, ex. npm ci --prefer-offline, uv sync, pip install -r <fichier> depuis le cache | aucune>` ; lance-la avant de tester, jamais d'installation qui exige le réseau. Si elle est « aucune » ou échoue : **écris tes tests sans les lancer**, signale-le (la preuve rouge/vert sera produite par l'advisor dans l'arbre intégré) et ne contourne rien. L'advisor contrôle, intègre par cherry-pick puis nettoie : ne pousse rien et ne supprime pas ton worktree.

## Vérification ciblée autorisée
- Commande ciblée sur ta partie : `<ex. compilation des fichiers de ta partie, fichier de test précis ; « à toi de choisir une commande rapide et ciblée » si inconnue>`
- Tu ne lances **pas** la suite de tests complète, le lint/typage global ni le build global : l'advisor les lance à la fin du lot, sur l'arbre intégré. Il n'y a pas de recette ni de revue de ta part.
- Sont autorisés **en plus** : les lancements « rouge » puis « vert » de chaque test de non-régression que tu écris, et les tests d'invariants et de non-régression de ta partie (fichiers que tu as écrits).
- Commandes globales du dépôt (pour information, lancées par l'advisor) : tests `<commande>` · lint / typage `<commande>` · build `<commande>`. Une commande absente du dépôt est « N/A », pas à inventer.

## État initial (avant toute modification)
- Résultat de chaque commande globale ci-dessus : `<OK | KO + extrait>`
- Échecs préexistants connus : `<liste, ou « aucun »>`
- Compare ta vérification ciblée à cet état : un échec qui n'y figure pas est une régression de ta partie.

## Règles
- **Fonctionnalité ou correction** : change le minimum nécessaire pour satisfaire les critères. **Réduction** : le but est de supprimer (voir « Type de partie »), à comportement identique.
- **Anti-triche** : pour obtenir le vert, ne supprime pas, n'ignore pas (`skip`, `only`, `xfail`…) et n'affaiblis pas un test ou une assertion ; ne désactive pas lint ni typage ; ne régénère pas de snapshots sans justification ; n'ajoute pas d'exclusion dans la config de test (`testPathIgnorePatterns`, `--passWithNoTests`…) ; ne baisse pas un seuil de couverture ; n'ajoute pas de `|| true` dans un script ou la CI ; ne modifie pas les commandes de vérification. Seule exception : une modification de test, de configuration de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (fonctionnalité supprimée, comportement volontairement changé, migration d'outil, activation de `strict`, lint ajouté en CI…), à signaler avec sa justification.
- Une seule vérification ciblée, sans boucle : si elle échoue, corrige ce qui est évident, puis rends la main en signalant l'échec.
- Critère ambigu ou irréalisable : signale-le, ne devine pas en silence.

## Format de sortie attendu
1. Fichiers modifiés (chemin + rôle du changement) et SHA de tes commits.
2. Correspondance critère d'acceptation → comment il est satisfait.
3. La vérification ciblée lancée, avec sa sortie brute (extrait pertinent) et son résultat réel.
4. Tests instables ou échecs préexistants, mentionnés explicitement ; tests, configs ou commandes de vérification modifiés ou supprimés, avec le critère dont c'est l'objet.
5. **Invariants** de ta partie : ID → statut (prouvé / contre-exemple / contre-exemple signalé non corrigé (hors demande) / reformulé), avec le test (nom, fichier), le raisonnement écrit ou le contre-exemple concret ; pour « hors demande », dis pourquoi le code n'est pas touché et qu'aucun critère ni élément de l'inventaire n'en dépend.
6. **Bugs → tests** : bug → test dédié (nom, fichier), sortie brute rouge sans la correction, sortie brute verte avec (ou pourquoi le rouge est impossible ; tests écrits sans pouvoir être lancés : à prouver par l'advisor).
7. **Réduction** (si ta partie en est une) : lignes à `<base>`, avant et après par fichier, cible `≤ 0,5 × base + ajouté` atteinte ou maximum sûr et raison.
8. Points d'attention / dette éventuelle.
