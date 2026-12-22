---
name: architecture
description: Range un projet en dossiers d'agents, avec une fiche Markdown par agent (ce qu'il fait, ce qu'il lit), un fichier d'état, et trois durées de vie des fichiers (tâche, étape, projet) avec une purge qui vide le contexte à chaque tâche. Utiliser avec /dev-team:architecture.
when_to_use: Quand l'utilisateur parle d'architecture en dossiers, d'une fiche par agent, de durée de vie des fichiers, de vider le contexte ou d'effacer les infos à chaque tâche, ou veut structurer un projet pour des agents (sessions, sous-agents).
argument-hint: <projet ou dossier à structurer>
---

# /dev-team:architecture

Demande : **$ARGUMENTS**

Le modèle (agent = dossier, trois durées de vie, cycle de tâche, purge) est écrit une seule fois dans `${CLAUDE_SKILL_DIR}/references/cycle.md` : lis-le d'abord, ne le recopie pas.

## Étapes
1. **Relever les agents** : rôles, sessions, sous-agents, dans le fichier d'aiguillage (CLAUDE.md, CONTEXTE.md, organigramme) et les briefs existants. Pour chacun : dossier où il écrit, modèle, qui le lance. Si un rôle est flou, une seule série de questions, avec une valeur par défaut pour chaque question.
2. **Installer l'outil** : copie `${CLAUDE_SKILL_DIR}/scripts/archi.py` à la racine du projet, et le dossier `${CLAUDE_SKILL_DIR}/templates/` à côté sous le nom `gabarits-agent/` (`nouveau` en a besoin).
3. **Créer les agents** : `py archi.py nouveau <dossier> --role "<rôle>"` par agent (il crée `AGENT.md`, `ETAT.md`, `_tmp/`, `travail/`, et ajoute `_tmp/` au `.gitignore`). Remplis ensuite la fiche : elle renvoie aux règles existantes du projet, sans les copier.
4. **Aiguillage** : 2 lignes dans le fichier d'aiguillage du projet : `py archi.py` (table des agents) et le cycle (renvoi vers `cycle.md`). Si le projet a déjà un fichier de relais par agent, ne le touche pas : l'`ETAT.md` dit « première tâche : fondre le relais ici puis le supprimer ».
5. **Vérifier** : `py archi.py verifier` doit afficher « OK ».
6. **Rejouer** : un sous-agent neuf reçoit seulement « Agent `<chemin>` : lis AGENT.md puis ETAT.md, dis en 5 lignes ce que tu ferais et ce que tu lirais ». Il doit citer les bons fichiers et outils sans autre aide ; sinon corrige la fiche.

## Commandes de `archi.py`
- `py archi.py [racine]` : table des agents (dossier, rôle, modèle, statut, maj).
- `py archi.py nouveau <dossier> [--role "…"]` : crée un agent, sans jamais écraser.
- `py archi.py verifier [racine]` : en-têtes, sections, longueurs, chemins de `## Lit`, `_tmp/` et `travail/` cohérents avec le statut. Code 1 et liste des erreurs, sinon « OK ».
- `py archi.py purger <dossier>` : vide `_tmp/`, et `travail/` si `ETAT.md` est `validé`. N'efface rien d'autre.

## Limites
- Ne change ni le code ni les livrables du projet : seulement les fiches, les états et l'aiguillage.
- La purge est destructive : elle n'est lancée qu'en fin de tâche, par l'agent ou par le valideur.
- Texte écrit avec Write ou Edit, jamais avec sed.
