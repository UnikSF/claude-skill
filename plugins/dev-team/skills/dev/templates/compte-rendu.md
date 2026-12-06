# Modèle du compte rendu final

La **première ligne** du message est exactement l'une de ces deux formes (le hook Stop la détecte) :

```
**Statut : VERT**
```
```
**Statut : NON VERT**
```

Il est interdit d'annoncer un succès si le statut est NON VERT. Aucun autre message ne commence par « Statut : ».

Le compte rendu est en français, sans récit de la démarche. Il ne contient aucune question, sauf **une seule** proposition de suite avec ses choix, en dernière section.

## Livrable
- Ce qui a été livré : `<résumé en quelques lignes>`
- Où : branche `<nom>`, MR/PR `<lien ou « aucune »>`, déploiement `<fait / non autorisé / non demandé>`, commits signés `<premier>..<dernier>` (gardés tels quels, sans squash)
- Option de livraison choisie : `<MR + vérification réelle | jusqu'au déploiement | push seulement>`
- Modèle réel de l'advisor : `<modèle qui a réellement servi, tel que le harnais l'indique (peut différer de Fable)>`

## Portes à la passe finale complète (ou au dernier tour si NON VERT)
| Porte | Résultat | Commande / preuve |
|---|---|---|
| P1 Tests | OK / KO / N/A | `<commande>` — `<extrait ou compte des tests>` |
| P2 Lint / typage | OK / KO / N/A | `<commande>` — `<extrait>` |
| P3 Build | OK / KO / N/A | `<commande>` — `<extrait>` |
| P4 Revue technique | OK / KO | `<qui a relu, `code-review` sur l'ensemble du diff, `security-review` si lancée, points relevés>` |
| P5 Recette PO | OK / KO | `<verdict du PO>` |
| P6 Vérification réelle | OK / KO / N/A | `<où et comment (app, navigateur, Studio, URL de production), données réelles lues en lecture seule ; si N/A : justification (aucun environnement exécutable)>` |

Passe finale complète faite après la dernière modification, porte par porte (P1 à P6) : `<oui | non (NON VERT : laquelle manque et pourquoi)>`.

Si le statut est NON VERT : pour chaque porte en échec, joindre un extrait de sa dernière sortie.

## Vérification réelle et captures
- Environnement vérifié : `<local, prévisualisation, production>` ; contrôle en production après déploiement : `<fait / non autorisé / sans objet>`.
- Captures avant/après (si visuel) : `<chemin ou lien de chaque capture, élément de l'inventaire concerné>`.
- Hypothèses des tests contrôlées sur des données réelles : `<hypothèse → constat>`.

## Couverture de l'inventaire
Couverture : `<n>`/`<n>` éléments (inventaire du PO, recette P5 et vérification réelle P6).

| # | Élément | P5 recette | P6 vérification réelle |
|---|---|---|---|
| 1 | `<écran, objet, fonction, cas>` | OK / KO | OK / KO / N/A |

Un élément non couvert est listé avec la raison ; le statut VERT exige la couverture complète (hors « Non vérifiable » justifié).

## Tours
`<n>`/5 tours, `<k>` lot(s). Escalade : `<oui (laquelle, pour quel développeur) | non>`.

| Tour | Contenu (lot ou corrections) | Portes en échec | Parties / développeurs relancés |
|---|---|---|---|
| `<1>` | `<lot 1 : développeurs et parties>` | `<portes, ou aucune>` | `<qui a été relancé au tour suivant, ou aucun>` |
| `<n>` | `<passe finale complète>` | `<portes, ou aucune>` | `<…>` |

## Signatures
Tableau généré via `git log --name-only --format='%h %an' <base>..HEAD` (`<base>` vide : `git log --name-only --format='%h %an' HEAD`). La colonne « Commité par » vient du trailer `Commite-par`. Dans chaque commande, `<plage>` vaut `<base>..HEAD`, ou `HEAD` seul (sans plage) si `<base>` est vide.
- Méthode portable (tout Git) : pour chaque SHA de `git log --format='%h %an' <plage>`, `git show -s --format=%B <sha> | grep -q '^Commite-par: advisor$'` donne `advisor`, sinon l'agent lui-même.
- Pour lister directement les commits de l'advisor : `git log --grep='^Commite-par: advisor$' --format='%h %an' <plage>`.
- Raccourci Git ≥ 2.22 : `git log --format='%h %an %(trailers:key=Commite-par,valueonly,separator=)' <plage>`.

| Fichier | Agent(s) | SHA | Commité par |
|---|---|---|---|
| `<fichier>` | `dev-team/<rôle>-L<lot>-<partie>` | `<sha>` | `<agent lui-même ou advisor>` |

Pour retrouver l'auteur d'un fichier : `git log --format='%h %an' -- <fichier>` ; pour une ligne : `git blame <fichier>`.

## Échecs préexistants
`<liste des échecs déjà présents à l'état initial, avec la commande ; « aucun » sinon>`.

## Tests instables
`<test, résultat des deux lancements, préexistant / sans lien avec le diff (signalé, ne bloque pas le VERT) ; « aucun » sinon>`. Une instabilité introduite par le diff est un KO et interdit le statut VERT.

## Tests et outillage de vérification modifiés (justifiés)
`<test, config de test/lint/typage ou commande modifié ou supprimé, critère d'acceptation dont c'est l'objet, comparaison ancienne/nouvelle commande si possible ; « aucun » sinon>`. Toute entrée ici a été contrôlée en P4.

## Verdict du PO critère par critère
| Critère | Verdict | Justification |
|---|---|---|
| `<critère 1>` | OK / KO / Non vérifiable | `<une ligne ; pour « Non vérifiable » : pourquoi et comment l'utilisateur peut vérifier>` |

Un « Non vérifiable » justifié n'empêche pas le VERT mais figure ici.

## Choix modifiés
| Choix initial de l'utilisateur | Raison (impossible ou devenu indisponible) | Alternative retenue |
|---|---|---|
| `<choix>` | `<ex. service devenu payant>` | `<alternative la plus proche>` |

« Aucun » sinon. Ces changements sont tranchés seuls, sans question en cours de route, et dits clairement ici.

## Actions manuelles demandées
`<action, étapes exactes, état ; « aucune » sinon>`.

## Hypothèses retenues
- `<hypothèse, y compris arbitrages revue/recette>`. Aucune hypothèse non vérifiée ne fonde le statut ; ce qui n'a pas pu être vérifié est dit ici.

## Limites et suites
- `<limites, blocages, suites recommandées>`

## Proposition de suite (une seule, facultative)
`<une proposition avec ses choix, ex. « Déployer maintenant ? Oui / Non » ; jamais d'autre question dans le message>`
