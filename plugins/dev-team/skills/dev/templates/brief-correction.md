# Brief développeur — correction

Modèle à remplir **par développeur** en échec à la vérification d'un lot (un seul brief par développeur, qui liste tous ses échecs). Il se suffit à lui-même : le développeur ne voit pas la conversation. Seul ce développeur est relancé, pour le périmètre indiqué ci-dessous ; les autres développeurs (partie verte) ne sont pas relancés, et dans une vague de corrections chaque développeur garde des fichiers distincts.

## Tour
Tour `<n>`/5 — `<premier échec | échec identique aux tours n-1 et n (développeur effort high) | échec persistant (développeur opus)>`

## Périmètre concerné
Tu es relancé seul, pour le périmètre : `<fichiers attribués à ce développeur, et pourquoi les échecs lui sont attribués (diff de la vague, fichiers touchés, sortie)>`. Si l'échec n'était pas attribuable (ex. conflit entre deux parties), tu es le développeur désigné : `<périmètre élargi explicite>` ; c'est toi qui portes l'échec pour l'escalade.

## Portes en échec
Une entrée par échec de ce développeur :
- `<P1 tests | P2 lint/typage | P3 build | P4 revue technique | P5 recette PO>` — commande : `<commande exacte>`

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
- Ne commite pas, ne pousse pas.
- Ne lance pas la suite complète, le lint/typage global ni le build global : l'advisor relance la porte en échec après ta correction. Tu as droit à **UNE vérification ciblée** (`<commande ciblée, si connue>`), sans boucle : si elle échoue, corrige ce qui est évident puis rends la main en le signalant.

## Format de sortie attendu
1. Cause réelle identifiée.
2. Fichiers modifiés (chemin + rôle).
3. La vérification ciblée lancée, avec sa sortie brute (extrait) et son résultat réel.
4. Tests instables ou échecs préexistants rencontrés ; tests, configs ou commandes de vérification modifiés ou supprimés, avec le critère dont c'est l'objet.
