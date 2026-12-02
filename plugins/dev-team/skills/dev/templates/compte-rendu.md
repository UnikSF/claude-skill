# Modèle du compte rendu final

La **première ligne** du message est exactement l'une de ces deux formes (le hook Stop la détecte) :

```
**Statut : VERT**
```
```
**Statut : NON VERT**
```

Il est interdit d'annoncer un succès si le statut est NON VERT.

## Livrable
- Ce qui a été livré : `<résumé en quelques lignes>`
- Où : branche `<nom>`, PR `<lien ou « aucune »>`, commit `<hash>`

## Portes au dernier tour
| Porte | Résultat | Commande / preuve |
|---|---|---|
| P1 Tests | OK / KO / N/A | `<commande>` — `<extrait ou compte des tests>` |
| P2 Lint / typage | OK / KO / N/A | `<commande>` — `<extrait>` |
| P3 Build | OK / KO / N/A | `<commande>` — `<extrait>` |
| P4 Revue technique | OK / KO | `<qui a relu, points relevés>` |
| P5 Recette PO | OK / KO | `<verdict du PO>` |

Si le statut est NON VERT : pour chaque porte en échec, joindre un extrait de sa dernière sortie.

## Tours
`<n>`/5 tours. Escalade : `<oui (laquelle) | non>`.

## Échecs préexistants
`<liste des échecs déjà présents à l'état initial, avec la commande ; « aucun » sinon>`. Tout test instable est signalé ici avec ses deux résultats.

## Verdict du PO critère par critère
| Critère | Verdict | Justification |
|---|---|---|
| `<critère 1>` | OK / KO / Non vérifiable | `<une ligne ; pour « Non vérifiable » : pourquoi et comment l'utilisateur peut vérifier>` |

## Hypothèses retenues
- `<hypothèse, y compris arbitrages revue/recette>`

## Limites et suites
- `<limites, blocages, suites recommandées>`
