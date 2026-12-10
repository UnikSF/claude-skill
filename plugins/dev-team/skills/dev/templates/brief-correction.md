# Brief développeur — correction

Modèle à remplir **par développeur** en échec à la vérification d'un lot (un seul brief par développeur, qui liste tous ses échecs). Il se suffit à lui-même : le développeur ne voit pas la conversation. Seul ce développeur est relancé, pour le périmètre indiqué ci-dessous ; les autres développeurs (partie verte) ne sont pas relancés, et dans une vague de corrections chaque développeur garde des fichiers distincts.

## Règles de communication
- Écris tout en **français**, y compris les phrases entre deux appels d'outils. Jamais d'anglais.
- Aucun texte hors de ta sortie finale : pas de narration, pas de plan, pas de résumé intermédiaire, pas de question à l'utilisateur. Si un point est ambigu, tranche, note-le dans ta sortie et continue.
- Markdown : modifie-le avec Edit ou Write uniquement, jamais avec `sed` ni un script JS.
- Une seule commande git par appel (pas de `&&`, `;` ni de pipe entre commandes git).
- Aucun secret, jeton ou mot de passe dans un fichier du dépôt ni dans un commit.

## Environnement
- OS et shell : `<ex. Windows, Git Bash>` — interpréteurs : `<py / python, node + version, JAVA_HOME…>` — fins de ligne : `<CRLF ou LF, core.autocrlf>`
- Outils de build et pièges connus du projet : `<commandes, variables, services à lancer>`
- Appuie-toi sur ces informations plutôt que de les redécouvrir.

## Tour de vérification
Tour de vérification `<n>`/5 — `<premier échec | échec identique aux tours n-1 et n (développeur effort high) | échec persistant (développeur opus)>`

## Périmètre concerné
Tu es relancé seul, pour le périmètre : `<fichiers attribués à ce développeur, et pourquoi les échecs lui sont attribués (`git log`/`git blame` depuis le SHA noté avant la vague, fichiers touchés, sortie)>`. Si l'échec n'était pas attribuable (ex. conflit entre deux parties), tu es le développeur désigné : `<périmètre élargi explicite>` ; c'est toi qui portes l'échec pour l'escalade.

## Signature
- Auteur Git : `dev-team/<rôle>-L<lot>-<partie>` (ex. `dev-team/developpeur-L1-api` ; `mecanique` pour un sous-agent de tâche mécanique ; dans une sous-session : `dev-team/<rôle>-L<lot>-<domaine>-<partie>`), e-mail `dev-team@noreply.invalid`
- Mode de commit : `<tu commites toi-même | tu ne commites PAS (hooks de commit dans le dépôt) : rends la liste exacte de tes fichiers, anciens et nouveaux chemins ; l'advisor commite pour toi avec cette signature et le trailer `Commite-par: advisor`>`
- Trailers : `Agent: <rôle>-L<lot>-<partie>` · `Modele: <model>/<effort>` · `Lot: <n>` · `Tour: <n>` (numéro du tour de vérification), et tout autre (ex. `Co-Authored-By`), tous dans **un seul dernier paragraphe** du message.
- Commande : `git add -- <fichiers>` puis `git commit --author="<auteur> <dev-team@noreply.invalid>" -m "<résumé>" -m "<trailers>" -- <fichiers>`. Des **fichiers**, jamais des dossiers, uniquement ceux de ta partie. Renommage ou suppression : `mv` / `rm`, l'ancien ET le nouveau chemin dans `git add` et `git commit` (avec `git mv` / `git rm`, `git add` des seuls chemins encore présents, puis `git commit` de l'ancien et du nouveau chemin).
- Avant de rendre la main, `git status --porcelain -- <tes fichiers>` doit être vide (si tu commites toi-même).
- Jamais `git add -A`, `git add .` ni `git commit -a` ; les fichiers non suivis ou modifiés de l'utilisateur ne sont jamais commités.
- Interdits sans accord donné par l'utilisateur en phase 1 : `--no-verify`, `--no-gpg-sign`, `-c commit.gpgsign=false`. Un hook ou une signature en échec est un échec à signaler (commande, sortie), jamais à contourner ; adapter le message au format qu'exige un hook `commit-msg` n'est pas un contournement.
- Si `index.lock` existe, réessaie jusqu'à 5 fois avec une courte attente ; ne le supprime jamais ; après 5 essais, signale l'échec. Ne jamais amender, rebaser, réécrire un commit ni pousser.
- Si tu résous un conflit de cherry-pick (développeur désigné) : `git add -- <fichiers résolus>`, vérifie que `git diff --cached --name-only` ne contient que ces fichiers, puis `git commit --author="<auteur> <dev-team@noreply.invalid>" -m "<résumé>" -m "<trailers>"` sans chemins (interdit en cours de cherry-pick). Ajoute dans le dernier paragraphe le trailer `Origine: <auteur d'origine> <sha d'origine>` ; puis `git cherry-pick --continue` s'il reste des commits.
- Ta sortie donne le SHA de tes commits.

## Isolation
- **Une correction se fait toujours dans l'arbre courant** (jamais dans un worktree), à partir de l'état intégré. Tu es lancé avec ce brief ; tu n'es pas repris dans un ancien worktree, déjà nettoyé. Corrige, puis commite signé (selon le « Mode de commit » ci-dessus).

## Portes en échec
Une entrée par échec de ce développeur :
- `<P1 tests | P2 lint/typage | P3 build | P4 revue technique | P5 recette PO | P6 vérification réelle>` — commande ou constat : `<commande exacte, ou élément de l'inventaire et écart observé>`

## Bugs à transformer en test de non-régression
Pour chaque échec ci-dessus qui est un **bug** (trouvé en revue, en recette, en vérification réelle, par un contre-exemple d'invariant, ou signalé par l'utilisateur) : `<bug : symptôme, reproduction, source>`.
- Écris un test **dédié, nommé d'après le bug**, qui **échoue sans ta correction**, par un **échec d'assertion qui montre le symptôme** (pas une erreur d'import ou de compilation) : lance-le (rouge, sortie brute), corrige, relance (vert, sortie brute). Ces deux lancements s'ajoutent à ta vérification ciblée. Rouge impossible : explique-le et donne le contrôle le plus proche (test d'intégration, script reproductible). Framework de test : `<commande, ou « aucun : script de vérification reproductible »>`.
- Dérogation limitée : seulement pour une régression **introduite pendant ce `/dev`**, détectée en P1 par un test existant qui n'était pas rouge à l'état initial et que ta correction ne modifie pas : cite ce test au lieu d'en écrire un. Jamais pour un bug trouvé en P4, P5, P6, par un invariant ou signalé par l'utilisateur. Les corrections de P2 (lint) et de P3 (build) n'exigent pas de test.
- Contre-exemple d'invariant : `<ID, énoncé, contre-exemple>` — corrige et teste (commit séparé, jamais dans un commit de réduction), ou, si le comportement est voulu, reformule l'invariant et dis pourquoi. « Hors demande » (statut `contre-exemple signalé non corrigé (hors demande)`) = code non touché par la demande **et** aucun critère d'acceptation ni élément de l'inventaire n'en dépend ; sinon c'est un bug à corriger avec son test.
- Correction d'un échec causé par la réduction : tu n'es jamais escaladé ; tu as **une seule** tentative, sinon l'advisor annule la réduction (revert).
- Aucun bug dans cette correction : « aucun ».

## Sorties brutes
```
<extrait de la sortie de chaque échec, assez long pour voir l'erreur et son contexte>
```

## Causes supposées
`<hypothèse de l'advisor pour chaque échec ; à confirmer par le développeur avant de corriger>`

## Périmètre de la correction
- Fichiers autorisés : `<liste>`
- Hors périmètre : `<ce qu'il ne faut pas toucher>`
- Comportement attendu après correction : `<résultat observable>`

## Rappels
- Compare à l'état initial : `<échecs préexistants à ne pas traiter>`
- **Anti-triche** : pour obtenir le vert, ne supprime pas, n'ignore pas (`skip`, `only`, `xfail`…) et n'affaiblis pas un test ou une assertion ; ne désactive pas lint ni typage ; ne régénère pas de snapshots sans justification ; n'ajoute pas d'exclusion dans la config de test (`testPathIgnorePatterns`, `--passWithNoTests`…) ; ne baisse pas un seuil de couverture ; n'ajoute pas de `|| true` dans un script ou la CI ; ne modifie pas les commandes de vérification. Seule exception : une modification de test, de configuration de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (fonctionnalité supprimée, comportement volontairement changé, migration d'outil, activation de `strict`, lint ajouté en CI…), à signaler avec sa justification.
- Ne lance pas la suite complète, le lint/typage global ni le build global : l'advisor relance la porte en échec après ta correction. Tu as droit à **UNE vérification ciblée** (`<commande ciblée, si connue>`), sans boucle : si elle échoue, corrige ce qui est évident puis rends la main en le signalant.

## Format de sortie attendu
1. Cause réelle identifiée.
2. Fichiers modifiés (chemin + rôle) et SHA de tes commits.
3. La vérification ciblée lancée, avec sa sortie brute (extrait) et son résultat réel.
4. **Bugs → tests** : bug → test dédié (nom, fichier), sortie brute rouge sans la correction, sortie brute verte avec (ou pourquoi le rouge est impossible) ; invariants concernés : ID → statut (prouvé / contre-exemple / contre-exemple signalé non corrigé (hors demande) / reformulé).
5. Tests instables ou échecs préexistants rencontrés ; tests, configs ou commandes de vérification modifiés ou supprimés, avec le critère dont c'est l'objet.
