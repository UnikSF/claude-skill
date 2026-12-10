# Inventaire des invariants — `.dev-team/invariants.md`

Fichier de l'advisor, à la racine du dépôt dans `.dev-team/` (dossier déjà exclu comme le fichier d'état : jamais commité). Il est écrit avec Write par l'advisor seul, à partir de la liste rendue par le sous-agent d'inventaire (`Explore`, `opus`, lecture seule), puis mis à jour après chaque vérification de lot d'après les sorties des développeurs. Il est copié dans les briefs (zone de la partie), car il n'existe pas dans un worktree. Méthode : `checklists/qualite.md`.

Un invariant **implicite** n'est garanti ni par un type, ni par une validation, ni par un test existant. Catégories à parcourir : formats de données, préconditions, unicité, ordres, bornes, idempotence, relations entre champs, états impossibles, conventions d'API.

Statuts : `à prouver` · `prouvé` (test de propriété, tests d'exemples aux bords, ou assertion + raisonnement) · `contre-exemple` (bug : correction et test de non-régression, voir « Bugs → tests ») · `contre-exemple signalé non corrigé (hors demande)` (« hors demande » = code non touché par la demande **ET** aucun critère d'acceptation ni élément de l'inventaire n'en dépend, sinon c'est un bug à corriger avec son test : contre-exemple concret noté, listé au compte rendu, ne bloque pas le VERT ; jamais corrigé dans un commit de réduction) · `non traité (hors fichiers modifiés)` (invariant d'une dépendance non modifiée, réduction non faite : aucune partie ne le prend, listé au compte rendu, ne bloque pas le VERT) · `reformulé` (comportement voulu : nouvel énoncé et raison). **Au plan, chaque invariant est attribué à une partie** (colonne « Partie » ; au besoin une partie « invariants »). Avec plusieurs agents d'inventaire, l'advisor renumérote les `INV-xx`. Tests de propriété à graine fixe.

## Zone `<nom de la zone : fichiers touchés et dépendances directes>`
| ID | Énoncé | Où (fichier:ligne) | Partie attribuée | Statut | Preuve ou contre-exemple |
|---|---|---|---|---|---|
| INV-01 | `<ex. le total d'un panier n'est jamais négatif>` | `<fichier:ligne>` | `<partie, ou « aucune »>` | `<à prouver / prouvé / contre-exemple / contre-exemple signalé non corrigé (hors demande) / non traité (hors fichiers modifiés) / reformulé>` | `<test (nom, fichier), ou raisonnement, ou entrée → résultat obtenu et attendu>` |

Récapitulatif : `<p>` prouvés · `<c>` contre-exemples (dont `<b>` corrigés avec test, `<h>` signalés non corrigés hors demande) · `<n>` non traités (hors fichiers modifiés) · `<r>` reformulés · `<a>` à prouver (doit être 0 à la passe finale pour les invariants attribués).
