# Brief développeur — implémentation

Modèle à remplir et à transmettre tel quel au développeur. Il ne voit pas la conversation : tout doit être dans le brief.

## Contexte du dépôt
- Chemin : `<chemin absolu>` — branche de travail : `<branche>`
- Stack et conventions à respecter : `<langage, framework, style, structure>`
- Fichiers ou modules concernés : `<liste>`

## Objectif
`<une ou deux phrases : le pourquoi>`

## User stories (cadrage mis à jour avec les réponses de l'utilisateur)
`<En tant que…, je veux…, afin de…>`

## Critères d'acceptation
Pour chacun, la façon de le vérifier est indiquée.
1. `<Given / When / Then>` — vérification : `<test auto | commande | lecture de code | manuelle>`
2. …

## Hors périmètre
`<ce qui ne doit pas être fait>`

## Plan technique
- Approche : `<résumé>`
- Fichiers à modifier ou créer : `<liste avec le rôle de chaque changement>`
- Partie confiée à ce développeur : `<périmètre exact (fichiers), si découpage en parties>` — lot `<n>`

## Signature
- Auteur Git : `dev-team/<rôle>-L<lot>-<partie>` (ex. `dev-team/developpeur-L1-api` ; `mecanique` pour un sous-agent de tâche mécanique), e-mail `dev-team@noreply.invalid`
- Mode de commit : `<tu commites toi-même | tu ne commites PAS (hooks de commit dans le dépôt) : rends la liste exacte de tes fichiers, anciens et nouveaux chemins ; l'advisor commite pour toi avec cette signature et le trailer `Commite-par: advisor`>`
- Trailers : `Agent: <rôle>-L<lot>-<partie>` · `Modele: <model>/<effort>` · `Lot: <n>` · `Tour: <n>`, et tout autre (ex. `Co-Authored-By`), tous dans **un seul dernier paragraphe** du message.
- Commande : `git add -- <fichiers>` puis `git commit --author="<auteur> <dev-team@noreply.invalid>" -m "<résumé>" -m "<trailers>" -- <fichiers>`. Des **fichiers**, jamais des dossiers, uniquement ceux de ta partie. Renommage ou suppression : `mv` / `rm`, l'ancien ET le nouveau chemin dans `git add` et `git commit` (avec `git mv` / `git rm`, `git add` des seuls chemins encore présents, puis `git commit` de l'ancien et du nouveau chemin).
- Avant de rendre la main, `git status --porcelain -- <tes fichiers>` doit être vide (si tu commites toi-même).
- Jamais `git add -A`, `git add .` ni `git commit -a` ; les fichiers non suivis ou modifiés de l'utilisateur ne sont jamais commités.
- Interdits sans accord donné par l'utilisateur en phase 1 : `--no-verify`, `--no-gpg-sign`, `-c commit.gpgsign=false`. Un hook ou une signature en échec est un échec à signaler (commande, sortie), jamais à contourner ; adapter le message au format qu'exige un hook `commit-msg` n'est pas un contournement.
- Si `index.lock` existe, réessaie jusqu'à 5 fois avec une courte attente ; ne le supprime jamais ; après 5 essais, signale l'échec. Ne jamais amender, rebaser, réécrire un commit ni pousser.
- Ta sortie donne le SHA de tes commits.

## Vérification ciblée autorisée
- Commande ciblée sur ta partie : `<ex. compilation des fichiers de ta partie, fichier de test précis ; « à toi de choisir une commande rapide et ciblée » si inconnue>`
- Tu ne lances **pas** la suite de tests complète, le lint/typage global ni le build global : l'advisor les lance à la fin du lot, sur l'arbre intégré. Il n'y a pas de recette ni de revue de ta part.
- Commandes globales du dépôt (pour information, lancées par l'advisor) : tests `<commande>` · lint / typage `<commande>` · build `<commande>`. Une commande absente du dépôt est « N/A », pas à inventer.

## État initial (avant toute modification)
- Résultat de chaque commande globale ci-dessus : `<OK | KO + extrait>`
- Échecs préexistants connus : `<liste, ou « aucun »>`
- Compare ta vérification ciblée à cet état : un échec qui n'y figure pas est une régression de ta partie.

## Règles
- Change le minimum nécessaire pour satisfaire les critères.
- **Anti-triche** : pour obtenir le vert, ne supprime pas, n'ignore pas (`skip`, `only`, `xfail`…) et n'affaiblis pas un test ou une assertion ; ne désactive pas lint ni typage ; ne régénère pas de snapshots sans justification ; n'ajoute pas d'exclusion dans la config de test (`testPathIgnorePatterns`, `--passWithNoTests`…) ; ne baisse pas un seuil de couverture ; n'ajoute pas de `|| true` dans un script ou la CI ; ne modifie pas les commandes de vérification. Seule exception : une modification de test, de configuration de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (fonctionnalité supprimée, comportement volontairement changé, migration d'outil, activation de `strict`, lint ajouté en CI…), à signaler avec sa justification.
- Une seule vérification ciblée, sans boucle : si elle échoue, corrige ce qui est évident, puis rends la main en signalant l'échec.
- Critère ambigu ou irréalisable : signale-le, ne devine pas en silence.

## Format de sortie attendu
1. Fichiers modifiés (chemin + rôle du changement) et SHA de tes commits.
2. Correspondance critère d'acceptation → comment il est satisfait.
3. La vérification ciblée lancée, avec sa sortie brute (extrait pertinent) et son résultat réel.
4. Tests instables ou échecs préexistants, mentionnés explicitement ; tests, configs ou commandes de vérification modifiés ou supprimés, avec le critère dont c'est l'objet.
5. Points d'attention / dette éventuelle.
