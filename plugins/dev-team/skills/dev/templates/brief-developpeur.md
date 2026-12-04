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

## Vérification ciblée autorisée
- Commande ciblée sur ta partie : `<ex. compilation des fichiers de ta partie, fichier de test précis ; « à toi de choisir une commande rapide et ciblée » si inconnue>`
- Tu ne lances **pas** la suite de tests complète, le lint/typage global ni le build global : l'advisor les lance à la fin du lot, sur l'arbre intégré. Il n'y a pas de recette ni de revue de ta part.
- Commandes globales du dépôt (pour information, lancées par l'advisor) : tests `<commande>` · lint / typage `<commande>` · build `<commande>`. Une commande absente du dépôt est « N/A », pas à inventer.

## État initial (avant toute modification)
- Résultat de chaque commande globale ci-dessus : `<OK | KO + extrait>`
- Échecs préexistants connus : `<liste, ou « aucun »>`
- Compare ta vérification ciblée à cet état : un échec qui n'y figure pas est une régression de ta partie.

## Règles
- Ne commite pas, ne pousse pas.
- Change le minimum nécessaire pour satisfaire les critères.
- **Anti-triche** : pour obtenir le vert, ne supprime pas, n'ignore pas (`skip`, `only`, `xfail`…) et n'affaiblis pas un test ou une assertion ; ne désactive pas lint ni typage ; ne régénère pas de snapshots sans justification ; n'ajoute pas d'exclusion dans la config de test (`testPathIgnorePatterns`, `--passWithNoTests`…) ; ne baisse pas un seuil de couverture ; n'ajoute pas de `|| true` dans un script ou la CI ; ne modifie pas les commandes de vérification. Seule exception : une modification de test, de configuration de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (fonctionnalité supprimée, comportement volontairement changé, migration d'outil, activation de `strict`, lint ajouté en CI…), à signaler avec sa justification.
- Une seule vérification ciblée, sans boucle : si elle échoue, corrige ce qui est évident, puis rends la main en signalant l'échec.
- Critère ambigu ou irréalisable : signale-le, ne devine pas en silence.

## Format de sortie attendu
1. Fichiers modifiés (chemin + rôle du changement).
2. Correspondance critère d'acceptation → comment il est satisfait.
3. La vérification ciblée lancée, avec sa sortie brute (extrait pertinent) et son résultat réel.
4. Tests instables ou échecs préexistants, mentionnés explicitement ; tests, configs ou commandes de vérification modifiés ou supprimés, avec le critère dont c'est l'objet.
5. Points d'attention / dette éventuelle.
