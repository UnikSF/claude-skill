# Brief développeur — correction

Modèle à remplir pour chaque KO relevé pendant la boucle de vérification. Il se suffit à lui-même : le développeur ne voit pas la conversation.

## Tour
Tour `<n>`/5 — `<premier échec | échec identique aux tours n-1 et n (développeur effort high) | échec persistant (développeur opus)>`

## Porte en échec
`<P1 tests | P2 lint/typage | P3 build | P4 revue technique | P5 recette PO>` — commande : `<commande exacte>`

## Sortie brute
```
<extrait de la sortie, assez long pour voir l'erreur et son contexte>
```

## Cause supposée
`<hypothèse de l'advisor ; à confirmer par le développeur avant de corriger>`

## Périmètre de la correction
- Fichiers autorisés : `<liste>`
- Hors périmètre : `<ce qu'il ne faut pas toucher>`
- Comportement attendu après correction : `<résultat observable>`

## Rappels
- Compare à l'état initial : `<échecs préexistants à ne pas traiter>`
- **Anti-triche** : pour obtenir le vert, ne supprime pas, n'ignore pas (`skip`, `only`, `xfail`…) et n'affaiblis pas un test ou une assertion ; ne désactive pas lint ni typage ; ne régénère pas de snapshots sans justification ; n'ajoute pas d'exclusion dans la config de test (`testPathIgnorePatterns`, `--passWithNoTests`…) ; ne baisse pas un seuil de couverture ; n'ajoute pas de `|| true` dans un script ou la CI ; ne modifie pas les commandes de vérification. Seule exception : une modification de test, de configuration de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (fonctionnalité supprimée, comportement volontairement changé, migration d'outil, activation de `strict`, lint ajouté en CI…), à signaler avec sa justification.
- Ne commite pas, ne pousse pas.
- 3 essais maximum, puis rends la main avec l'échec.

## Format de sortie attendu
1. Cause réelle identifiée.
2. Fichiers modifiés (chemin + rôle).
3. Commandes relancées avec leur sortie brute (extrait) et leur résultat réel.
4. Tests instables ou échecs préexistants rencontrés ; tests, configs ou commandes de vérification modifiés ou supprimés, avec le critère dont c'est l'objet.
