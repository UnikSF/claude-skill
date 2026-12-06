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
- l'advisor prépare en silence : `git fetch`, exploration, environnement (OS, shell, interpréteurs, fins de ligne), jetons et accès, navigateurs et outils disponibles, maquettes et specs (Figma, Notion, Drive), méthode de vérification réelle, liste des actions à pré-autoriser, budget, cadrage du PO avec un **inventaire exhaustif** de tous les éléments couverts par la demande ;
- il pose **toutes** ses questions, demandes d'accès, pré-autorisations et actions manuelles **en une seule série**, avant de commencer ; une nouvelle demande en cours de travail devient un lot supplémentaire, sans nouvelle série de questions ;
- il travaille ensuite seul, sans écrire ses réflexions, en créant autant de sous-agents que nécessaire avec le modèle et l'effort adaptés ; tout texte visible est en français ;
- il ne revient qu'avec le résultat : livrable, portes P1 à P6, couverture de l'inventaire (n/n), captures, choix modifiés, hypothèses, limites, et au plus **une** proposition de suite (ex. « Déployer maintenant ? Oui / Non »).

Déroulé : préparation (dont l'état initial des tests, lint et build) → questions → plan technique (critiqué par 2 ou 3 sous-agents si le changement est important) → implémentation par lots → vérification à la fin de chaque lot → passe finale complète (dont la vérification réelle) → push, MR et compte rendu.

Livraison : l'option proposée par défaut est **« MR + vérification réelle »** : push de la branche, MR/PR, revue, puis vérification dans l'environnement réel (app lancée, navigateur, captures avant/après) ; fusion et déploiement seulement s'ils sont autorisés en phase 1, puis contrôle en production. Les autres choix restent proposés : « jusqu'au déploiement » et « push seulement ». Si un choix de l'utilisateur est devenu impossible (service payant, outil retiré), l'advisor prend l'alternative la plus proche, sans question, et la signale dans la section « Choix modifiés ».

Fichier d'état et reprise : l'advisor tient `.claude/dev/etat.md` dans le dépôt (exclu via `.git/info/exclude`, jamais commité ; modèle `templates/etat.md`) : demande, réponses de phase 1, règles de communication, budget, inventaire, plan et lots, agents en cours, tour, décisions, choix modifiés, état de la vérification. Après « reprend » ou une compaction, il relit ce fichier, charge `SendMessage` et reprend les agents arrêtés (limite de 80 tours comprise) au lieu de les relancer. Budget : arrêt vers 70 % de la fenêtre d'usage de 5 h (ou la valeur donnée, suivie par `get_usage`) avec commits signés, push si autorisé, état à jour et compte rendu NON VERT « budget atteint ».

Autres skills et outils : revue (`code-review` niveau high sans `--fix`, `security-review`), critique du plan, `run`, navigateurs, Figma, Notion, Drive/Gmail, `Monitor`, `SendMessage`, `get_usage`… sont décrits dans `skills/dev/references/outils.md`.

Boucle de vérification :
- **état initial** : les commandes de test, lint/typage et build du dépôt sont lancées avant toute modification ; les échecs préexistants sont notés à part et ne comptent pas comme des régressions ;
- **six portes** : P1 tests, P2 lint/typage, P3 build, P4 revue technique (advisor, `code-review` sur l'ensemble du diff en passe finale, `security-review` si sensible, plus un relecteur Opus indépendant si c'est risqué), P5 recette du PO (chaque élément de l'inventaire coché), **P6 vérification réelle** : voir ou faire fonctionner le changement là où l'utilisateur le regardera (skill `run`, navigateur, Studio, app, URL de production si déployé), avec données réelles en lecture seule pour contrôler les hypothèses des tests. P6 est N/A seulement s'il n'existe aucun environnement exécutable, avec justification. Une porte sans outil dans le dépôt est « N/A », jamais « OK » ;
- **vérification par lot** : un lot est une vague de développeurs lancés en parallèle. Les développeurs ne lancent ni la suite de tests, ni le lint/typage, ni le build globaux (une seule vérification rapide et ciblée sur leur partie, sans boucle). Quand tous ont rendu la main, l'advisor intègre si besoin puis lance **une** vérification du lot : pour un lot intermédiaire, P1 à P3 sur l'arbre intégré puis P4 (complète au premier lot, allégée ensuite), sans recette du PO ni vérification réelle ; pour le **dernier lot (ou le lot unique)**, c'est directement la passe finale complète (P1 à P6). Les lots se suivent sans chevauchement, 3 au plus, et sont fusionnés si le nombre de tours restants devient trop juste ;
- **relance ciblée** : l'advisor attribue chaque échec (d'abord par l'historique Git depuis le SHA noté avant chaque lot et chaque vague de corrections, avec `git log` et `git blame`, puis par fichiers touchés et sortie) et ne relance **que les développeurs en échec**, avec un brief de correction par développeur ; ceux dont la partie est verte ne sont pas relancés. Un échec impossible à attribuer (ex. conflit entre deux parties) est confié à un seul développeur désigné, avec un périmètre élargi. Au tour suivant, seules les **portes qui avaient échoué** (plus une revue P4 allégée) sont relancées, ou directement la passe finale complète (obligatoire à partir du tour 4 s'il ne reste plus de lot à faire) ;
- **VERT** = toutes les portes applicables (P1 à P6) OK, aucune nouvelle régression, nouveaux tests verts, inventaire couvert, et contrôle en production fait si le déploiement est autorisé. Un statut ne repose jamais sur une hypothèse non vérifiée. Avant de conclure VERT, une **passe finale complète** de toutes les portes (P1 à P6) est obligatoire après la dernière modification, pour attraper les régressions ; si elle trouve un échec, on repart dans la boucle. La recette du PO et la vérification réelle sont obligatoires dans tout tour qui conclut VERT et dans le tour de sortie NON VERT ;
- **5 tours maximum** (un tour = la vérification d'un lot ou d'une vague de corrections ; la passe finale compte comme un tour ; le tour 5 est toujours une passe finale complète). Un échec identique aux tours n et n+1 déclenche le tour n+2 avec le développeur concerné en effort élevé ; s'il persiste, le tour n+3 se fait avec lui en Opus (ou un diagnostic d'un relecteur Opus) ; s'il persiste encore, sortie en NON VERT ;
- **signature par commits Git** (rien dans le code source) : chaque développeur, et tout sous-agent qui modifie du code, commite lui-même (ou l'advisor pour eux si le dépôt a des hooks) ses fichiers (chemins explicites, jamais `git add -A`, `git add .` ni `git commit -a`) avant de rendre la main. Auteur : `dev-team/<rôle>-L<lot>-<partie> <dev-team@noreply.invalid>` (ex. `dev-team/developpeur-L1-api`), committer = configuration Git de l'utilisateur ; trailers `Agent`, `Modele`, `Lot`, `Tour`. Renommage ou suppression : ancien et nouveau chemin. Pas d'amend ni de rebase, pas de push par les agents, jamais de `--no-verify` ni de `--no-gpg-sign` sans accord donné par l'utilisateur en phase 1. En phase 0, l'advisor détecte les hooks de commit (alors pas de commits parallèles dans le même arbre : par défaut l'advisor commite pour chacun, l'un après l'autre, avec la même signature et le trailer `Commite-par: advisor` ; un worktree par développeur reste possible) et teste la signature GPG/SSH de l'utilisateur ; un conflit de cherry-pick est résolu par un développeur désigné (trailer `Origine`). **Isolation** : les agents parallèles qui écrivent travaillent en `isolation: "worktree"` natif (le harnais refuse d'écrire hors de l'arbre principal de la session) : le brief donne le SHA de base, l'agent commence par `git checkout --detach <sha>`, commite signé puis `git branch -f dev-team/L<lot>-<partie> HEAD` ; l'advisor intègre par cherry-pick (auteur conservé) puis nettoie ; un worktree manuel sous `.claude/worktrees/` n'est qu'un repli ; un développeur seul ou des parties séquentielles travaillent dans l'arbre courant (détail dans `checklists/commits-et-isolation.md`). Les commits signés sont **gardés tels quels** à la livraison (pas de squash) et poussés par l'advisor. La revue (P4) contrôle que les fichiers modifiés sont ceux du plan, que chaque commit est signé et qu'aucun changement d'agent n'est resté non commité ; les fichiers non suivis de l'utilisateur ne sont jamais commités. Retrouver l'auteur : `git log --format='%h %an' -- <fichier>`, `git blame <fichier>`, `git log -L` ; le compte rendu a une section « Signatures » (fichier, agent, SHA, commité par l'agent lui-même ou par l'advisor) ;
- **anti-triche** : supprimer, ignorer ou affaiblir un test, désactiver lint/typage, régénérer des snapshots sans justification, ajouter des exclusions de test, baisser un seuil de couverture, ajouter `|| true` ou modifier les commandes de vérification pour obtenir le vert est interdit, et la revue le contrôle dans le diff. Seule exception : une modification de test, de config de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (ex. migrer Jest vers Vitest), justifiée dans le compte rendu et contrôlée en P4 ;
- **tests instables** : une instabilité préexistante ou sans lien avec le diff est signalée sans bloquer le VERT ; une instabilité introduite par le diff est un KO ;
- **actions manuelles et attentes** : avant de demander une action manuelle, l'advisor vérifie qu'elle est faisable en lisant l'état réel, donne des étapes exactes et regroupe ces demandes en phase 1 ; pendant l'attente il continue les autres lots. Pour une CI ou un déploiement, il utilise `Monitor` (ou `subscribe_pr_activity`) plutôt que des `sleep`, et vérifie l'état réel : un job rouge peut cacher un déploiement réussi ;
- **hygiène Markdown** : après un travail de sous-agents sur du Markdown, titres `## ` uniques et aucun caractère de contrôle (voir la checklist) ;
- **statut** : le message final commence par `**Statut : VERT**` ou `**Statut : NON VERT**` (portes en échec et extraits de sortie à l'appui) et suit le modèle `templates/compte-rendu.md` : tableau des portes P1 à P6, captures, couverture de l'inventaire, choix modifiés, modèle réel qui a servi l'advisor ;
- **hook Stop** : un script (`scripts/stop-gate.sh`) détecte cette ligne de statut et bloque l'arrêt **au plus une fois, puis se réarme après un message qui ne commence pas par la ligne de statut**, pour faire confirmer que la passe finale complète (P1 à P6) a été faite après la dernière modification (VERT), ou que les portes en échec, la recette et la vérification réelle ont été relancées (NON VERT). Il reste actif jusqu'à la fin de la session et ne réagit qu'à un message qui **commence** par la ligne de statut (aucun autre message ne doit commencer par « Statut : »).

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
    skills/dev/checklists/phase-0.md
    skills/dev/checklists/commits-et-isolation.md
    skills/dev/references/outils.md
    skills/dev/templates/brief-developpeur.md
    skills/dev/templates/brief-correction.md
    skills/dev/templates/compte-rendu.md
    skills/dev/templates/etat.md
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
