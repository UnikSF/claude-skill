---
agent: <nom>
role: <une phrase : ce que fait cet agent>
modele: <modèle et effort, ex. Sonnet moyen>
lance_par: <qui le lance : gérant, chef, Maxime…>
mots: <mots-clés qui le désignent, séparés par des virgules>
---

# <nom>

Règles du modèle (durées de vie, cycle, purge) : `cycle.md` du skill `/dev-team:architecture`. Non recopiées ici.

## Mission
<2 à 4 lignes : ce qu'il produit, pour qui, à quelle condition c'est fini.>

## Lit
Dans cet ordre, rien d'autre :
- `ETAT.md`
- `<chemin>` : <pourquoi>

Ne lit pas : <ce qu'il ne doit pas ouvrir (autres agents, historique, gros fichiers)>

## Outils
<outils, commandes et scripts qu'il emploie, avec chemins absolus quand l'outil l'exige>

## Fait
<étapes de son travail, courtes, numérotées>

## Écrit
| Fichier | Durée de vie |
|---|---|
| `_tmp/<…>` | tâche |
| `travail/<…>` | étape |
| `<chemin hors du dossier de l'agent>` | projet |
| `ETAT.md` | réécrit à chaque fin de tâche |

## Fin de tâche
4. Écrire les sorties ci-dessus.
5. Réécrire `ETAT.md` (statut, ce qui est fait, prochaine action, fichiers gardés dans `travail/`).
6. `py archi.py purger <dossier de l'agent>`
7. Rapport de 5 lignes au plus : fait, fichiers, questions. Puis s'arrêter.

## Vérification
<comment on sait que c'est bon : commande à lancer, critère chiffré, relecture par un autre agent>
