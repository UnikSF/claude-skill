# claude-skill

Marketplace de plugins Claude Code d'UnikSF.

## Installation

Dans Claude Code :

```
/plugin marketplace add UnikSF/claude-skill
/plugin install dev-team@uniksf-skills
/plugin install pc-insomnia@uniksf-skills
/plugin install cuisine@uniksf-skills
/plugin install cesi@uniksf-skills
```

## Plugins

### `dev-team`

Le skill `/dev` orchestre une petite équipe :

| Rôle | Modèle | Responsabilité |
|---|---|---|
| Advisor | Fable | Pilote, fait le plan technique, relit le code, commite |
| PO fonctionnel (`dev-team:po-fonctionnel`) | Opus | Cadrage (user stories, critères d'acceptation) puis recette. Ne code pas |
| Développeur (`dev-team:developpeur`) | Sonnet | Implémente, teste, résume ses changements |

Utilisation : `/dev <fonctionnalité ou correction>` (ou `/dev-team:dev` si un autre skill porte le même nom).

Mode autonome :
- l'advisor prépare en silence (exploration, cadrage du PO, vérification des accès) ;
- il pose **toutes** ses questions et demandes d'accès **en une seule fois**, avant de commencer ;
- il travaille ensuite seul, sans écrire ses réflexions, en créant autant de sous-agents que nécessaire avec le modèle et l'effort adaptés ;
- il ne revient qu'avec le résultat : livrable, recette critère par critère, tests, hypothèses, limites.

Déroulé : préparation (dont l'état initial des tests, lint et build) → questions → plan technique → implémentation → boucle de vérification → commit, push et compte rendu.

Boucle de vérification :
- **état initial** : les commandes de test, lint/typage et build du dépôt sont lancées avant toute modification ; les échecs préexistants sont notés à part et ne comptent pas comme des régressions ;
- **cinq portes** : P1 tests, P2 lint/typage, P3 build, P4 revue technique (advisor, plus un relecteur Opus indépendant si c'est risqué), P5 recette du PO. Une porte sans outil dans le dépôt est « N/A », jamais « OK » ;
- **VERT** = toutes les portes applicables OK, aucune nouvelle régression, nouveaux tests verts. Chaque tour relance toutes les portes après la dernière modification ; la recette du PO est obligatoire dans tout tour qui conclut VERT et dans le tour de sortie NON VERT ;
- **5 tours maximum**. Un échec identique aux tours n et n+1 déclenche le tour n+2 avec le développeur en effort élevé ; s'il persiste, le tour n+3 se fait avec Opus (ou un diagnostic d'un relecteur Opus) ; s'il persiste encore, sortie en NON VERT ;
- **anti-triche** : supprimer, ignorer ou affaiblir un test, désactiver lint/typage, régénérer des snapshots sans justification, ajouter des exclusions de test, baisser un seuil de couverture, ajouter `|| true` ou modifier les commandes de vérification pour obtenir le vert est interdit, et la revue le contrôle dans le diff. Seule exception : une modification de test, de config de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (ex. migrer Jest vers Vitest), justifiée dans le compte rendu et contrôlée en P4 ;
- **tests instables** : une instabilité préexistante ou sans lien avec le diff est signalée sans bloquer le VERT ; une instabilité introduite par le diff est un KO ;
- **statut** : le message final commence par `**Statut : VERT**` ou `**Statut : NON VERT**` (portes en échec et extraits de sortie à l'appui) et suit le modèle `templates/compte-rendu.md` ;
- **hook Stop** : un script (`scripts/stop-gate.sh`) détecte cette ligne de statut et bloque l'arrêt **au plus une fois, puis se réarme après un message qui ne commence pas par la ligne de statut**, pour faire confirmer que toutes les portes ont été relancées après la dernière modification. Il reste actif jusqu'à la fin de la session et ne réagit qu'à un message qui **commence** par la ligne de statut (aucun autre message ne doit commencer par « Statut : »).

Le plugin fournit aussi le skill `plan-puis-critique` : pour une modification de code importante, cartographier le code, faire un plan puis le faire critiquer avant d'implémenter.

Limite connue : l'expansion de `${CLAUDE_PLUGIN_ROOT}` dans un hook de skill n'a pas pu être testée en session réelle ; à vérifier une fois avec `/hooks`.

### `pc-insomnia`

Un mod qui garde le PC éveillé pendant que Claude travaille, et en option même capot fermé (Windows, WSL ; macOS et Linux sans le capot sous macOS). Commande `/insomnia` : `2h`, `off`, `lid on|off`, `screen on|off`, `grace <min>`. Détails dans [plugins/pc-insomnia/README.md](plugins/pc-insomnia/README.md).

### `cuisine`

Skill `stock-cuisine` : menus, plans batch cooking et listes de courses (drive E.Leclerc Pau Université) en partant du stock, et mise à jour du stock quand Maxime achète, cuisine ou annonce son stock. Les données (`cuisine/stock.md`, `cuisine/batch-cooking.md`) vivent dans le dépôt de mémoire privé [UnikSF/claude-memory](https://github.com/UnikSF/claude-memory), pas ici.

### `cesi`

- `prosit` : rédige le Cahier d'Études et de Recherche (CER) d'un prosit CESI dans Notion à partir d'une page Scenari (`/prosit <url>`, `/prosit cer`, `/prosit script`). Sa configuration (identifiants des pages Notion parentes) n'est pas versionnée : elle se lit dans `~/.claude/skills-data/prosit/config.json` (repli sur `config.json` dans le dossier du skill). Copier `skills/prosit/config.exemple.json` à cet endroit et remplacer les valeurs factices.
- `relais-cesi` : relais du générateur de questions CESI. Il dépend d'outils locaux situés dans `%USERPROFILE%/relais-cesi`, qui ne sont pas fournis par ce plugin.

## Structure

```
.claude-plugin/marketplace.json
plugins/
  dev-team/
    .claude-plugin/plugin.json
    skills/dev/SKILL.md
    skills/dev/checklists/verification.md
    skills/dev/templates/brief-developpeur.md
    skills/dev/templates/brief-correction.md
    skills/dev/templates/compte-rendu.md
    skills/dev/scripts/stop-gate.sh
    skills/dev/scripts/test-stop-gate.sh
    skills/plan-puis-critique/SKILL.md
    agents/po-fonctionnel.md
    agents/developpeur.md
  pc-insomnia/
    .claude-plugin/plugin.json
    hooks/hooks.json
    hooks/register.ts
    hooks/windows.ts
    hooks/register.test.ts
  cuisine/
    .claude-plugin/plugin.json
    skills/stock-cuisine/SKILL.md
  cesi/
    .claude-plugin/plugin.json
    .gitignore
    skills/prosit/
    skills/relais-cesi/
```
