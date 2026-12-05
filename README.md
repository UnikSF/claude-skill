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
/plugin install session-grid@uniksf-skills
/plugin install token-whip@uniksf-skills
```

Sur chaque PC, `scripts/hook-local.sh` du dépôt UnikSF/claude-memory (hook SessionStart) installe tout seul les plugins de `marketplace.json` qui manquent.

## Plugins

### `dev-team`

Le skill `/dev` orchestre une petite équipe :

| Rôle | Modèle | Responsabilité |
|---|---|---|
| Advisor | Fable | Pilote, fait le plan technique, relit le code, vérifie les lots, pousse les commits signés |
| PO fonctionnel (`dev-team:po-fonctionnel`) | Opus | Cadrage (user stories, critères d'acceptation) puis recette. Ne code pas |
| Développeur (`dev-team:developpeur`) | Sonnet | Implémente sa partie, fait une vérification rapide et ciblée sur ses fichiers (pas de suite globale), commite lui-même sous sa signature (ou l'advisor pour lui si le dépôt a des hooks), résume ses changements |

Utilisation : `/dev <fonctionnalité ou correction>` (ou `/dev-team:dev` si un autre skill porte le même nom).

Mode autonome :
- l'advisor prépare en silence (exploration, cadrage du PO, vérification des accès) ;
- il pose **toutes** ses questions et demandes d'accès **en une seule fois**, avant de commencer ;
- il travaille ensuite seul, sans écrire ses réflexions, en créant autant de sous-agents que nécessaire avec le modèle et l'effort adaptés ;
- il ne revient qu'avec le résultat : livrable, recette critère par critère, tests, hypothèses, limites.

Déroulé : préparation (dont l'état initial des tests, lint et build) → questions → plan technique → implémentation par lots → vérification à la fin de chaque lot → passe finale complète → push des commits signés et compte rendu.

Boucle de vérification :
- **état initial** : les commandes de test, lint/typage et build du dépôt sont lancées avant toute modification ; les échecs préexistants sont notés à part et ne comptent pas comme des régressions ;
- **cinq portes** : P1 tests, P2 lint/typage, P3 build, P4 revue technique (advisor, plus un relecteur Opus indépendant si c'est risqué), P5 recette du PO. Une porte sans outil dans le dépôt est « N/A », jamais « OK » ;
- **vérification par lot** : un lot est une vague de développeurs lancés en parallèle. Les développeurs ne lancent ni la suite de tests, ni le lint/typage, ni le build globaux (une seule vérification rapide et ciblée sur leur partie, sans boucle). Quand tous ont rendu la main, l'advisor intègre si besoin puis lance **une** vérification du lot : pour un lot intermédiaire, P1 à P3 sur l'arbre intégré puis P4 (complète au premier lot, allégée ensuite), sans recette du PO ; pour le **dernier lot (ou le lot unique)**, c'est directement la passe finale complète (P1 à P5). Les lots se suivent sans chevauchement, 3 au plus, et sont fusionnés si le nombre de tours restants devient trop juste ;
- **relance ciblée** : l'advisor attribue chaque échec (d'abord par l'historique Git depuis le SHA noté avant chaque lot et chaque vague de corrections, avec `git log` et `git blame`, puis par fichiers touchés et sortie) et ne relance **que les développeurs en échec**, avec un brief de correction par développeur ; ceux dont la partie est verte ne sont pas relancés. Un échec impossible à attribuer (ex. conflit entre deux parties) est confié à un seul développeur désigné, avec un périmètre élargi. Au tour suivant, seules les **portes qui avaient échoué** (plus une revue P4 allégée) sont relancées, ou directement la passe finale complète (obligatoire à partir du tour 4 s'il ne reste plus de lot à faire) ;
- **VERT** = toutes les portes applicables OK, aucune nouvelle régression, nouveaux tests verts. Avant de conclure VERT, une **passe finale complète** de toutes les portes (P1 à P5) est obligatoire après la dernière modification, pour attraper les régressions ; si elle trouve un échec, on repart dans la boucle. La recette du PO est obligatoire dans tout tour qui conclut VERT et dans le tour de sortie NON VERT ;
- **5 tours maximum** (un tour = la vérification d'un lot ou d'une vague de corrections ; la passe finale compte comme un tour ; le tour 5 est toujours une passe finale complète). Un échec identique aux tours n et n+1 déclenche le tour n+2 avec le développeur concerné en effort élevé ; s'il persiste, le tour n+3 se fait avec lui en Opus (ou un diagnostic d'un relecteur Opus) ; s'il persiste encore, sortie en NON VERT ;
- **signature par commits Git** (rien dans le code source) : chaque développeur, et tout sous-agent qui modifie du code, commite lui-même (ou l'advisor pour eux si le dépôt a des hooks) ses fichiers (chemins explicites, jamais `git add -A`, `git add .` ni `git commit -a`) avant de rendre la main. Auteur : `dev-team/<rôle>-L<lot>-<partie> <dev-team@noreply.invalid>` (ex. `dev-team/developpeur-L1-api`), committer = configuration Git de l'utilisateur ; trailers `Agent`, `Modele`, `Lot`, `Tour`. Renommage ou suppression : ancien et nouveau chemin. Pas d'amend ni de rebase, pas de push par les agents, jamais de `--no-verify` ni de `--no-gpg-sign` sans accord donné par l'utilisateur en phase 1. En phase 0, l'advisor détecte les hooks de commit (alors pas de commits parallèles dans le même arbre : par défaut l'advisor commite pour chacun, l'un après l'autre, avec la même signature et le trailer `Commite-par: advisor` ; un worktree par développeur reste possible) et teste la signature GPG/SSH de l'utilisateur ; un conflit de cherry-pick est résolu par un développeur désigné (trailer `Origine`). Les commits signés sont **gardés tels quels** à la livraison (pas de squash) et poussés par l'advisor. La revue (P4) contrôle que les fichiers modifiés sont ceux du plan, que chaque commit est signé et qu'aucun changement d'agent n'est resté non commité ; les fichiers non suivis de l'utilisateur ne sont jamais commités. Retrouver l'auteur : `git log --format='%h %an' -- <fichier>`, `git blame <fichier>`, `git log -L` ; le compte rendu a une section « Signatures » (fichier, agent, SHA, commité par l'agent lui-même ou par l'advisor) ;
- **anti-triche** : supprimer, ignorer ou affaiblir un test, désactiver lint/typage, régénérer des snapshots sans justification, ajouter des exclusions de test, baisser un seuil de couverture, ajouter `|| true` ou modifier les commandes de vérification pour obtenir le vert est interdit, et la revue le contrôle dans le diff. Seule exception : une modification de test, de config de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (ex. migrer Jest vers Vitest), justifiée dans le compte rendu et contrôlée en P4 ;
- **tests instables** : une instabilité préexistante ou sans lien avec le diff est signalée sans bloquer le VERT ; une instabilité introduite par le diff est un KO ;
- **statut** : le message final commence par `**Statut : VERT**` ou `**Statut : NON VERT**` (portes en échec et extraits de sortie à l'appui) et suit le modèle `templates/compte-rendu.md` ;
- **hook Stop** : un script (`scripts/stop-gate.sh`) détecte cette ligne de statut et bloque l'arrêt **au plus une fois, puis se réarme après un message qui ne commence pas par la ligne de statut**, pour faire confirmer que la passe finale complète a été faite après la dernière modification (VERT), ou que les portes en échec et la recette ont été relancées (NON VERT). Il reste actif jusqu'à la fin de la session et ne réagit qu'à un message qui **commence** par la ligne de statut (aucun autre message ne doit commencer par « Statut : »).

Le plugin fournit aussi le skill `plan-puis-critique` : pour une modification de code importante, cartographier le code, faire un plan puis le faire critiquer avant d'implémenter.

Limite connue : l'expansion de `${CLAUDE_PLUGIN_ROOT}` dans un hook de skill n'a pas pu être testée en session réelle ; à vérifier une fois avec `/hooks`.

### `pc-insomnia`

Un mod qui garde le PC éveillé pendant que Claude travaille, et en option même capot fermé (Windows, WSL ; macOS et Linux sans le capot sous macOS). Commande `/insomnia` : `2h`, `off`, `lid on|off`, `screen on|off`, `grace <min>`. Détails dans [plugins/pc-insomnia/README.md](plugins/pc-insomnia/README.md).

### `cuisine`

Skill `stock-cuisine` : menus, plans batch cooking et listes de courses (drive E.Leclerc Pau Université) en partant du stock, et mise à jour du stock quand Maxime achète, cuisine ou annonce son stock. Les données (`cuisine/stock.md`, `cuisine/batch-cooking.md`) vivent dans le dépôt de mémoire privé [UnikSF/claude-memory](https://github.com/UnikSF/claude-memory), pas ici.

### `cesi`

- `prosit` : rédige le Cahier d'Études et de Recherche (CER) d'un prosit CESI dans Notion à partir d'une page Scenari (`/prosit <url>`, `/prosit cer`, `/prosit script`). Sa configuration (identifiants des pages Notion parentes) n'est pas versionnée : elle se lit dans `~/.claude/skills-data/prosit/config.json` (repli sur `config.json` dans le dossier du skill). Copier `skills/prosit/config.exemple.json` à cet endroit et remplacer les valeurs factices.
- `relais-cesi` : relais du générateur de questions CESI. Il dépend d'outils locaux situés dans `%USERPROFILE%/relais-cesi`, qui ne sont pas fournis par ce plugin.

### `session-grid`

Mod (panneau) : `/sessions` ouvre une grille plein écran où chaque session Claude Code en cours est une fenêtre qu'on peut réduire, agrandir, réordonner, masquer et à laquelle on peut écrire.

### `token-whip`

Mod cosmétique : une scène pixel-art au-dessus du prompt (un gant fouette une mascotte pendant que Claude travaille, compteurs parodiques). Commande `/whip` (`on`, `off`, `mute`, `unmute`). Détails dans [plugins/token-whip/README.md](plugins/token-whip/README.md).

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
  session-grid/
    .claude-plugin/plugin.json
    hooks/hooks.json
    hooks/register.tsx
    hooks/grid.tsx, layout.ts, boss.ts
    hooks/session-grid.test.tsx
    assets/whip.wav
    types/index.d.ts
  token-whip/
    .claude-plugin/plugin.json
    hooks/hooks.json
    hooks/register.tsx
    hooks/hitbox.tsx, logic.ts, sprites.ts
    hooks/whip.test.ts
    assets/whip.wav
    tools/make-whip.mjs
    types/index.d.ts
```
