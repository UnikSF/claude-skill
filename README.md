# claude-skill

Marketplace de plugins Claude Code d'UnikSF.

## Installation

Dans Claude Code :

```
/plugin marketplace add UnikSF/claude-skill
/plugin install dev-team@uniksf-skills
/plugin install pc-insomnia@uniksf-skills
/plugin install cuisine@uniksf-skills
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
- **VERT** = toutes les portes applicables OK, aucune nouvelle régression, nouveaux tests verts. Chaque tour relance toutes les portes après la dernière modification ; la recette du PO est obligatoire au dernier tour ;
- **5 tours maximum**. Si le même échec revient deux tours de suite, l'advisor escalade (développeur en effort élevé puis Opus, ou diagnostic par un relecteur Opus) ; s'il revient encore, la boucle s'arrête ;
- **anti-triche** : supprimer, ignorer ou affaiblir un test, ou désactiver lint/typage pour obtenir le vert est interdit, et la revue le contrôle dans le diff. Un test instable est signalé, jamais masqué ;
- **statut** : le message final commence par `**Statut : VERT**` ou `**Statut : NON VERT**` (portes en échec et extraits de sortie à l'appui) et suit le modèle `templates/compte-rendu.md` ;
- **hook Stop** : un script (`scripts/stop-gate.sh`) détecte cette ligne de statut et bloque **une seule fois** l'arrêt pour faire confirmer que toutes les portes ont été relancées après la dernière modification.

### `pc-insomnia`

Un mod qui garde le PC éveillé pendant que Claude travaille, et en option même capot fermé (Windows, WSL ; macOS et Linux sans le capot sous macOS). Commande `/insomnia` : `2h`, `off`, `lid on|off`, `screen on|off`, `grace <min>`. Détails dans [plugins/pc-insomnia/README.md](plugins/pc-insomnia/README.md).

### `cuisine`

Skill `stock-cuisine` : menus, plans batch cooking et listes de courses (drive E.Leclerc Pau Université) en partant du stock, et mise à jour du stock quand Maxime achète, cuisine ou annonce son stock. Les données (`cuisine/stock.md`, `cuisine/batch-cooking.md`) vivent dans le dépôt de mémoire privé [UnikSF/claude-memory](https://github.com/UnikSF/claude-memory), pas ici.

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
```
