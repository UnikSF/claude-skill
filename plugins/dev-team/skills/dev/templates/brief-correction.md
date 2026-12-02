# Brief développeur — correction

Modèle à remplir pour chaque KO relevé pendant la boucle de vérification. Il se suffit à lui-même : le développeur ne voit pas la conversation.

## Tour
Tour `<n>`/5 — `<premier échec | échec répété (escalade) | après escalade>`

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
- **Anti-triche** : ne supprime pas, n'ignore pas (`skip`, `only`, `xfail`…) et n'affaiblis pas un test ou une assertion, ne désactive pas lint ni typage pour obtenir le vert. Si le test est faux, explique pourquoi dans ta sortie au lieu de le modifier en silence.
- Ne commite pas, ne pousse pas.
- 3 essais maximum, puis rends la main avec l'échec.

## Format de sortie attendu
1. Cause réelle identifiée.
2. Fichiers modifiés (chemin + rôle).
3. Commandes relancées avec leur sortie brute (extrait) et leur résultat réel.
4. Tests instables ou échecs préexistants rencontrés.
