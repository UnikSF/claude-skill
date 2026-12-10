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
- Où : branche `<nom>`, MR/PR `<lien ou « aucune »>`, fusion et déploiement `<faits / non autorisés / non demandés>`, commits signés `<premier>..<dernier>` (gardés tels quels, sans squash)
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
| P6 Vérification réelle | OK / KO / N/A / non vérifiable faute d'outil (accepté en phase 1) | `<où et comment (app, navigateur, Studio, URL de production), données réelles lues en lecture seule ; si N/A : justification (aucun environnement exécutable)>` |

Passe finale complète faite après la dernière modification, porte par porte (P1 à P6) : `<oui | non (NON VERT : laquelle manque et pourquoi)>`.

Si le statut est NON VERT : pour chaque porte en échec, joindre un extrait de sa dernière sortie. Sortie « budget atteint » ou « blocage » : P5 et P6 sont dispensées de relance ; liste ici les portes **non relancées** et la raison (`<portes non relancées, ou « aucune »>`).

## Vérification réelle et captures
- Ordre suivi : passe finale (P6 local ou prévisualisation) → P5 → fusion et déploiement (si autorisés) → contrôle en production.
- Environnement vérifié : `<local, prévisualisation, production>` ; contrôle en production après déploiement : `<fait / non autorisé / sans objet>`. Écart vu en production : `<nouvelle branche et nouvelle MR de correction, ou « aucun »>`.
- Si « non vérifiable faute d'outil » : `<outil manquant, accord de l'utilisateur en phase 1>`.
- Captures « avant » (phase 0) et « après » (si visuel) : `<chemin de chaque capture, élément de l'inventaire concerné ; envoyées par SendUserFile si l'outil existe, sinon chemins ici>`.
- Hypothèses des tests contrôlées sur des données réelles : `<hypothèse → constat>`.

## Couverture de l'inventaire
Couverture : `<x>`/`<n>` OK, `<y>`/`<n>` non vérifiables faute d'outil (accord phase 1) — `<n>` est le total de l'inventaire du PO, cochés en recette P5 et en vérification réelle P6.

| # | Élément | P5 recette | P6 vérification réelle |
|---|---|---|---|
| 1 | `<écran, objet, fonction, cas>` | OK / KO | OK / KO / N/A |

Un élément n'est jamais « Non vérifiable » quand un environnement exécutable existe : il est KO (seule exception : outil absent, signalé et accepté en phase 1, alors écrit « non vérifiable faute d'outil » avec sa raison, et compté dans le total n, sur la ligne y/n). Le statut VERT exige que tous les autres éléments soient OK (x + y = n).

## Réduction du code
Statut de la réduction (facultative et sacrifiable) : `<faite | non faite : budget de tours | non faite : budget d'usage | annulée : raison (revert signé dev-team/mecanique-L<lot>-revert de ses commits)>` ; elle n'empêche pas le VERT, et son échec n'a jamais été escaladé. La fonctionnalité n'est certifiée verte qu'après la passe finale.

Zone : `<fichiers touchés par la demande et dépendances directes>`. Objectif : `lignes de code de la zone après réduction ≤ 0,5 × lignes existantes à <base> + lignes ajoutées par la fonctionnalité`, comportement strictement identique (prouvé par le filet de tests de caractérisation, les tests et les invariants). Dépôt sans commit (base vide) : avant = 0, pas d'objectif chiffré, delta net seulement. Méthode de comptage : `<cloc | tokei | scc | wc -l hors lignes vides et commentaires>`, après le formateur du dépôt des deux côtés.

| Fichier | Lignes à `<base>` | Avant réduction (code ajouté par la fonctionnalité compris) | Après | Écart (%) par rapport à « Avant réduction » |
|---|---|---|---|---|
| `<fichier>` | `<n>` (`git show <base>:<fichier>`) | `<n>` | `<n>` (0 si supprimé ; fichier créé par la réduction inclus) | `<(après − avant réduction) / avant réduction, en %>` |

Total zone : `<base → avant réduction → après>`, écart `<−x %>` par rapport à la mesure d'avant réduction. Cible calculée : `<0,5 × lignes à base + lignes ajoutées par la fonctionnalité = n>`. Delta net du dépôt entier (`git diff --shortstat <base>..HEAD`) : `<sortie>`. Code ajouté par la fonctionnalité, tests et assertions d'invariant ajoutées, comptés à part : `<lignes>`. Objectif : `<atteint | maximum sûr atteint, car … (par fichier) | sans objet chiffré (base vide)>`. Nombre de tests avant / après : `<n / n>` (jamais en baisse). Fichiers du filet inchangés depuis leur commit : `<oui>`. Candidats à réduire (dépendances directes non couvertes par le filet, non réduites) : `<liste, ou « aucun »>`.

## Bugs → tests
| Bug | Trouvé par | Test dédié (nom, fichier) | Rouge sans correction | Vert avec |
|---|---|---|---|---|
| `<bug>` | `<revue / recette / P6 / contre-exemple d'invariant / utilisateur>` | `<test>` | `<sortie ou raison de l'impossibilité>` | `<oui>` |

« Aucun bug corrigé » sinon. Dépôt sans framework : `<script de vérification reproductible, ou framework minimal pré-autorisé>`.

## Invariants
`<p>` prouvés · `<c>` contre-exemples (dont `<b>` corrigés avec test, `<h>` signalés non corrigés hors demande) · `<n>` non traités (hors fichiers modifiés) · `<r>` reformulés · `<a>` à prouver (doit être 0 pour les invariants attribués). Les contre-exemples hors demande (code non touché ET aucun critère ni élément de l'inventaire n'en dépend) et les invariants non traités sont listés ci-dessous et ne bloquent pas le VERT.

| ID | Énoncé | Statut | Preuve (test, raisonnement) ou contre-exemple / reformulation |
|---|---|---|---|
| `<INV-01>` | `<énoncé>` | `<prouvé / contre-exemple (corrigé) / contre-exemple signalé non corrigé (hors demande) / non traité (hors fichiers modifiés) / reformulé>` | `<…>` |

## Sous-sessions
`<aucune (tout en sous-agents : outil absent, refus, ou petits lots) | liste : domaine, mode (desktop ou cloud), modèle/effort, rapport lu, état (fermée), repli éventuel après délai dépassé>`. Les vérifications, la passe finale et le statut sont ceux de l'advisor.

## Tours de vérification
`<n>`/5 tours de vérification, `<k>` lot(s). Escalade : `<oui (laquelle, pour quel développeur) | non>`. (Distincts des tours d'agent, `maxTurns`.)

| Tour de vérification | Contenu (lot ou corrections) | Parties lancées en parallèle | Portes en échec | Parties / développeurs relancés |
|---|---|---|---|---|
| `<1>` | `<lot 1 : développeurs et parties>` | `<nombre de parties, ou de portes lancées ensemble>` | `<portes, ou aucune>` | `<qui a été relancé au tour suivant, ou aucun>` |
| `<n>` | `<passe finale complète>` | `<…>` | `<portes, ou aucune>` | `<…>` |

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
`<test, config de test/lint/typage ou commande modifié ou supprimé (framework de test minimal ajouté avec l'accord de la phase 1 compris), critère d'acceptation dont c'est l'objet, comparaison ancienne/nouvelle commande si possible ; « aucun » sinon>`. Toute entrée ici a été contrôlée en P4.

## Verdict du PO critère par critère
| Critère | Verdict | Justification |
|---|---|---|
| `<critère 1>` | OK / KO / Non vérifiable | `<une ligne ; pour « Non vérifiable » : pourquoi et comment l'utilisateur peut vérifier>` |

Un « Non vérifiable » justifié n'empêche pas le VERT mais figure ici.

## Choix modifiés
| Choix initial de l'utilisateur | Raison (impossible ou devenu indisponible) | Alternative retenue |
|---|---|---|
| `<choix>` | `<ex. service devenu payant>` | `<alternative la plus proche, non payante, réversible et pré-autorisée>` |

« Aucun » sinon. Ces changements sont tranchés seuls, sans question en cours de route, et dits clairement ici. Une alternative payante, irréversible ou non pré-autorisée n'est jamais prise : le blocage est déclaré et le statut est NON VERT.

## Actions manuelles demandées
`<action, étapes exactes, état ; « aucune » sinon>`. Une commande à lancer sur le PC de l'utilisateur copie sa sortie dans le presse-papiers (Git Bash : `> /dev/clipboard 2>&1` ; PowerShell : `2>&1 | Set-Clipboard` ; macOS : `2>&1 | pbcopy` ; Linux : `2>&1 | xclip -selection clipboard` ou `wl-copy`), accompagnée de la ligne « lance ceci puis colle-moi le résultat », et ne copie jamais de secret.

## Hypothèses retenues
- `<hypothèse, y compris arbitrages revue/recette>`. Aucune hypothèse non vérifiée ne fonde le statut ; ce qui n'a pas pu être vérifié est dit ici.

## Limites et suites
- `<limites, blocages, suites recommandées>`

## Proposition de suite (une seule, facultative)
`<une proposition avec ses choix, ex. « Déployer maintenant ? Oui / Non » ; jamais d'autre question dans le message>`
