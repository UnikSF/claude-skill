# Le modèle : un agent = un dossier, trois durées de vie

Énoncé ici une seule fois. Les fiches des agents et les fichiers d'aiguillage renvoient à ce fichier, ils ne le recopient pas.

## Pourquoi
- Sans fiche par agent, on brief les sous-agents à la main, à chaque fois, et le brief dérive.
- Sans durée de vie des fichiers, les brouillons s'empilent et l'état se mélange à l'historique (une ligne d'état de plusieurs milliers de caractères).
- Une session longue n'est jamais vidée : elle traîne tout son passé à chaque tour.
- Ce modèle prolonge les couches de `../../dev/references/contexte.md` : la fiche est la couche 2 de l'agent, `ETAT.md` son relais.

## Un agent = un dossier
`agents/<nom>/`, placé dans le dossier où l'agent a le droit d'écrire. Il contient :
- `AGENT.md` : la fiche stable (mission, ce qu'il lit, ce qu'il fait, ce qu'il écrit). 80 lignes au plus.
- `ETAT.md` : où il en est. 30 lignes au plus, réécrit en entier à chaque fin de tâche (jamais un journal qui grossit).
- `_tmp/` et `travail/` : voir ci-dessous.

Un agent est tout dossier qui contient un `AGENT.md`.

## Trois durées de vie, portées par l'emplacement
| Durée | Où | Contenu | Effacé quand |
|---|---|---|---|
| tâche | `<agent>/_tmp/` | brouillons, journaux, rendus d'essai | à chaque fin de tâche ; jamais commité |
| étape | `<agent>/travail/` | ce qui sert d'une tâche à l'autre (retours, brouillon en cours) | quand `ETAT.md` passe à `validé` |
| projet | hors du dossier de l'agent | livrables et références, déclarés dans la fiche (`## Écrit`) | jamais par la purge |

Le lieu dit la durée : pas de règle à retenir par fichier. Si un fichier est douteux, on se demande « sert-il encore après la tâche ? » (non : `_tmp/`), « après la prochaine tâche ? » (oui : `travail/`), « après l'étape ? » (oui : livrable, hors du dossier).

## Cycle d'une tâche
1. **Agent neuf** : sous-agent neuf ou session neuve. Brief d'une ligne : « Agent `<chemin>` : lis AGENT.md puis ETAT.md ».
2. Il ne lit que ce que sa fiche liste (`## Lit`), dans cet ordre.
3. Il fait la tâche.
4. Il écrit ses sorties aux endroits déclarés dans `## Écrit`.
5. Il réécrit `ETAT.md`.
6. Il lance `py archi.py purger <dossier>`.
7. Rapport de 5 lignes au plus, puis il s'arrête.

Jamais de reprise de la même conversation pour la tâche suivante : le contexte est vidé par construction, l'état est dans les fichiers.

## Statuts de `ETAT.md`
`libre` (rien en cours), `en cours`, `bloqué`, `à valider`, `validé`. Seul le valideur passe `à valider` à `validé`.

## Rôles
- **Lanceur** (gérant ou chef) : lance les agents par le brief d'une ligne, ne garde que leurs rapports, lit `ETAT.md` et non le détail.
- **Valideur** : passe `ETAT.md` à `validé`, puis lance la purge (qui vide alors aussi `travail/`).
- **Session longue** : finit à la fin de sa tâche. Si son contexte passe 50 %, elle écrit son `ETAT.md` et se fait relancer neuve.

## Garde-fous
- La purge n'efface que `<agent>/_tmp/` et `<agent>/travail/`, jamais autre chose (chemins résolus vérifiés, liens symboliques non suivis).
- `_tmp/` est dans le `.gitignore` de la racine.
- Une règle n'est écrite qu'à un seul endroit : la fiche renvoie aux règles existantes (pas de copie).
- Vérifier : `py archi.py verifier`. Avant de généraliser, rejouer une tâche avec un sous-agent neuf et le seul brief d'une ligne : s'il lui manque quelque chose, corriger la fiche, pas le brief.
