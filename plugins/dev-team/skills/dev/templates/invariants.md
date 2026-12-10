# Inventaire des invariants — `.dev-team/invariants.md`

Fichier de l'advisor, à la racine du dépôt dans `.dev-team/` (dossier déjà exclu comme le fichier d'état : jamais commité). Il est écrit avec Write par l'advisor seul, à partir de la liste rendue par le sous-agent d'inventaire (`Explore`, `opus`, lecture seule), puis mis à jour après chaque vérification de lot d'après les sorties des développeurs. Il est copié dans les briefs (zone de la partie), car il n'existe pas dans un worktree. Méthode : `checklists/qualite.md`.

Un invariant **implicite** n'est garanti ni par un type, ni par une validation, ni par un test existant. Catégories à parcourir : formats de données, préconditions, unicité, ordres, bornes, idempotence, relations entre champs, états impossibles, conventions d'API.

Statuts : `à prouver` · `prouvé` (test de propriété, tests d'exemples aux bords, ou assertion + raisonnement) · `contre-exemple` (bug : correction et test de non-régression, voir « Bugs → tests ») · `reformulé` (comportement voulu : nouvel énoncé et raison).

## Zone `<nom de la zone : fichiers touchés et dépendances directes>`
| ID | Énoncé | Où (fichier:ligne) | Statut | Preuve ou contre-exemple |
|---|---|---|---|---|
| INV-01 | `<ex. le total d'un panier n'est jamais négatif>` | `<fichier:ligne>` | `<à prouver / prouvé / contre-exemple / reformulé>` | `<test (nom, fichier), ou raisonnement, ou entrée → résultat obtenu et attendu>` |

Récapitulatif : `<p>` prouvés · `<c>` contre-exemples (dont `<b>` corrigés avec test) · `<r>` reformulés · `<a>` à prouver (doit être 0 à la passe finale pour les zones touchées).
