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
- Lot confié à ce développeur : `<périmètre exact, si découpage en lots>`

## Commandes de vérification
- Tests : `<commande>`
- Lint / typage : `<commande>`
- Build : `<commande>`
- Une commande absente du dépôt est à signaler « N/A », pas à inventer.

## État initial (avant toute modification)
- Résultat de chaque commande ci-dessus : `<OK | KO + extrait>`
- Échecs préexistants connus : `<liste, ou « aucun »>`
- Compare tes résultats à cet état : un échec qui n'y figure pas est une régression à corriger.

## Règles
- Ne commite pas, ne pousse pas.
- Change le minimum nécessaire pour satisfaire les critères.
- **Anti-triche** : pour obtenir le vert, ne supprime pas, n'ignore pas (`skip`, `only`, `xfail`…) et n'affaiblis pas un test ou une assertion ; ne désactive pas lint ni typage ; ne régénère pas de snapshots sans justification ; n'ajoute pas d'exclusion dans la config de test (`testPathIgnorePatterns`, `--passWithNoTests`…) ; ne baisse pas un seuil de couverture ; n'ajoute pas de `|| true` dans un script ou la CI ; ne modifie pas les commandes de vérification. Seule exception : une modification de test, de configuration de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (fonctionnalité supprimée, comportement volontairement changé, migration d'outil, activation de `strict`, lint ajouté en CI…), à signaler avec sa justification.
- Boucle interne : lance les commandes, corrige, relance jusqu'au vert, 3 essais maximum par échec, puis rends la main avec l'échec.
- Critère ambigu ou irréalisable : signale-le, ne devine pas en silence.

## Format de sortie attendu
1. Fichiers modifiés (chemin + rôle du changement).
2. Correspondance critère d'acceptation → comment il est satisfait.
3. Commandes lancées avec leur sortie brute (extrait pertinent) et leur résultat réel.
4. Tests instables ou échecs préexistants, mentionnés explicitement ; tests, configs ou commandes de vérification modifiés ou supprimés, avec le critère dont c'est l'objet.
5. Points d'attention / dette éventuelle.
