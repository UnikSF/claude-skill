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
- quand les outils de session existent (Claude Code desktop : `mcp__ccd_session__start_session`, `mcp__ccd_session_mgmt__*`, `SendMessage` ; session cloud : `mcp__claude-code-remote__*`), il travaille en **sous-sessions** (détail : `skills/dev/references/sous-sessions.md`) : l'advisor est l'orchestrateur et la seule passerelle avec l'utilisateur, une sous-session par domaine ou gros lot (Opus `medium` par défaut, Sonnet `low` pour de l'implémentation simple), chacune pouvant lancer ses propres sous-agents et sous-sessions ; petits lots : sous-agents directs ; contrainte : une sous-session ne se lance que pendant un tour déclenché par un message de l'utilisateur, donc le plan de sous-sessions est annoncé dans le message de questions (une réponse est alors toujours attendue) et **toutes** les sessions partent **en tout premier** dans le tour qui suit les réponses, avant tout agent ou commande en arrière-plan (prompt « attends ton brief par message » si le brief dépend du plan), puis messages (`SendMessage` en desktop, `send_message` en cloud) ou sous-agents ; 6 sessions simultanées au plus, 3 agents simultanés par session, seuil de budget et pré-autorisations recopiés dans le prompt, usage relevé à chaque notification ; chaque lancement a une boucle `Monitor` à délai maximal (au-delà : interruption puis repli en sous-agents) ; sessions parallèles qui écrivent du code en `use_worktree: true` et intégrées par cherry-pick avec les gardes du worktree natif (worktree conservé jusqu'à la fermeture, `git checkout --detach <sha intégré>` gardé avant chaque nouveau brief) ; les agents d'une session sont intégrés par la session (signatures et branches avec le domaine) ; **mode cloud** (`create_session`, conteneur et clone séparés) : protocole dédié (branche `dev-team/L<lot>-<domaine>` poussée seule, `git fetch` et cherry-pick avec gardes par l'advisor, rapport dans un commit de la branche ou par `send_message`), sinon sous-agents ; rapport `.dev-team/rapports/<nom>.md` lu et vérifié avant d'annoncer, sans attente active ; registre `.dev-team/sessions.md` (mémoire en cas de compaction, état « fermée » après archivage) ; outil absent : tout en sous-agents. La vérification par lot, la passe finale, P1 à P6, les signatures et le compte rendu restent à l'advisor ;
- il ne revient qu'avec le résultat : livrable, portes P1 à P6, couverture de l'inventaire (n/n), captures, choix modifiés, hypothèses, limites, et au plus **une** proposition de suite (ex. « Déployer maintenant ? Oui / Non »).

Déroulé : préparation (dont l'état initial des tests, lint et build, les captures « avant » et l'inventaire des invariants) → questions → plan technique (critiqué par 2 ou 3 sous-agents si le changement est important) → implémentation par lots (dont le lot de réduction) → vérification à la fin de chaque lot → passe finale complète (P1 à P4, vérification réelle P6 en local ou en prévisualisation, puis recette P5) → livraison (fusion et déploiement si autorisés) → contrôle en production → compte rendu. Jamais de déploiement avant la recette.

Livraison : l'option proposée par défaut est **« MR + vérification réelle »** : push de la branche, MR/PR, revue, puis vérification dans l'environnement réel (app lancée, navigateur, captures avant/après). Ce choix vaut autorisation du push et de la MR ; la fusion et le déploiement se pré-autorisent à part en phase 1, puis contrôle en production. Un écart vu en production donne une nouvelle branche et une nouvelle MR de correction, jamais une réécriture de la branche fusionnée. Les autres choix restent proposés : « jusqu'au déploiement » et « push seulement ». Si un choix de l'utilisateur est devenu impossible (service payant, outil retiré), l'advisor prend l'alternative la plus proche (jamais payante, irréversible ni non pré-autorisée), sans question, et la signale dans la section « Choix modifiés ».

Fichier d'état et reprise : l'advisor tient `.dev-team/etat.md` à la racine du dépôt (exclu une seule fois via `info/exclude` avec `.claude/worktrees/`, jamais commité ; modèle `templates/etat.md`) : statut, demande, réponses de phase 1, règles de communication, budget, inventaire, plan et lots, agents en cours, tour de vérification, décisions, choix modifiés, état de la vérification, SHA en valeur littérale. Sur « reprend », « reprends », « continue », « reprise » (ou une invocation vide) avec un fichier « en cours » (`.dev-team/etat.md` pour `/dev`, `.produit/etat.md` pour `/produit` ; si les deux le sont, le plus récemment modifié), ou après une compaction, il relit ce fichier (et, avec des sous-sessions, le registre `.dev-team/sessions.md` avec `list_sessions {linked: true}` en desktop ou `{children: true}` en cloud, `get_session` et `list_events`), charge `SendMessage` et reprend les agents et sessions arrêtés (limite de 80 tours d'agent comprise) au lieu de les relancer, avant le nettoyage de leur worktree ; si `SendMessage` échoue après un redémarrage, il relance depuis l'état noté. Le fichier est marqué « terminé » juste avant d'écrire le compte rendu (dernier appel d'outil, le compte rendu étant le tout dernier message), et repassé « en cours » si le hook Stop fait reprendre la boucle ; une sortie « budget atteint » ou « blocage » le laisse « en cours ». Une vraie demande alors qu'un état est « en cours » archive l'ancien état dans `.dev-team/etat-<date>.md` et l'ancien inventaire dans `.dev-team/invariants-<date>.md`. Budget : arrêt vers 70 % de la fenêtre d'usage de 5 h (ou la valeur donnée, suivie par `get_usage`, sinon par le temps écoulé et le nombre d'agents) avec commits signés, push si autorisé, état à jour et compte rendu NON VERT « budget atteint » (P5 et P6 dispensées, portes non relancées déclarées). Pour un long travail, `/insomnia <durée>` (plugin pc-insomnia) est conseillé.

Commandes demandées à l'utilisateur : quand `/dev` lui demande de lancer une commande sur son PC, elle copie sa sortie dans le presse-papiers (Git Bash : `> /dev/clipboard 2>&1` ; PowerShell : `2>&1 | Set-Clipboard` ; macOS : `pbcopy` ; Linux : `xclip` ou `wl-copy`) pour qu'il la colle dans le chat, et ne copie jamais de secret.

Autres skills et outils : revue (`code-review` niveau high sans `--fix`, `security-review`), critique du plan, `run`, navigateurs, Figma, Notion, Drive/Gmail, `Monitor`, `SendMessage`, `get_usage`… sont décrits dans `skills/dev/references/outils.md`.

Parallélisme maximal (détail : `skills/dev/checklists/parallelisme.md`), sans retirer aucune vérification :
- tout ce qui est indépendant part dans **le même message** : parties d'un lot, relecteurs, agents Tests (un par commande P1 à P3), vérification réelle P6, critiques du plan, exploration ; la recette P5 part dès que les sorties de P1 à P3 et les constats de P6 sont arrivés ; les appels d'outils indépendants de l'advisor sont regroupés ;
- parties de plus en plus petites (fichiers disjoints, dans la limite de l'isolation) ; plus aucun plafond de lots : seul le budget de 5 tours de vérification compte ;
- agents et commandes longues en arrière-plan, `haiku` pour le mécanique, jamais de `sleep` dans la conversation de l'advisor (attente de CI, de déploiement ou de serveur : `subscribe_pr_activity` sur GitHub, sinon `Monitor` avec une boucle `until`, ou Bash en arrière-plan avec `timeout`) ; 8 agents simultanés au plus et usage relevé avant chaque vague ; seul est séquentiel ce qui partage une ressource (port, base, `dist/`, cache), P6 et développeurs compris, ou dont les tests lisent des fichiers d'autres parties en cours d'écriture ; en worktree, installation hors ligne des dépendances autorisée si notée en phase 0 (`npm ci --prefer-offline`, `uv sync`, `pip install -r` depuis le cache), sinon le développeur écrit ses tests sans les lancer et la preuve rouge/vert vient de l'arbre intégré ; pendant la vérification d'un lot, l'advisor prépare les briefs et l'exploration du lot suivant (sans lancer ses développeurs avant la vérification).

Qualité à chaque `/dev` (détail : `skills/dev/checklists/qualite.md`) :
- **inventaire des invariants implicites** : un sous-agent `Explore` (Opus, lecture seule) dresse, en phase 0, la liste des invariants de la zone touchée (formats, préconditions, unicité, ordres, bornes, idempotence, états impossibles…) dans `.dev-team/invariants.md` (exclu, jamais commité ; modèle `templates/invariants.md`). Dans chaque lot qui touche la zone, chaque invariant est **prouvé** (test de propriété, tests d'exemples aux bords, ou assertion + raisonnement) ou **contredit** par un contre-exemple (bug : correction et test, jamais dans un commit de réduction, ou reformulation si le comportement est voulu ; « contre-exemple signalé non corrigé (hors demande) » seulement si le code n'est pas touché ET qu'aucun critère d'acceptation ni élément de l'inventaire n'en dépend, sinon c'est un bug à corriger avec son test ; listé sans bloquer le VERT). Au plan, chaque invariant est attribué à une partie (au besoin une partie « invariants ») ; ceux qui restent sans partie (dépendances non modifiées, réduction non faite) sont listés « non traité (hors fichiers modifiés) » sans bloquer le VERT ; tests de propriété à graine fixe ;
- **lot de réduction** : objectif −50 % de lignes de code de production de la zone (code mort, doublons, abstractions inutiles, sur-ingénierie), comportement strictement identique prouvé par un filet exécutable (tests de caractérisation commités avant, inchangés ensuite), les tests et les invariants, sans sacrifier lisibilité, sécurité ni tests (supprimer un test reste soumis à l'anti-triche) ; sinon le maximum sûr, justifié. Il est **facultatif et sacrifiable**, avec une seule règle : il démarre s'il reste au moins 2 tours de vérification non utilisés (sinon « réduction non faite : budget de tours », sans NON VERT) et si son coût estimé (lot et passe finale) tient dans la marge d'usage (sinon « réduction non faite : budget d'usage », sans NON VERT, passe finale directe). Son échec n'est jamais escaladé : corrigé une fois si la marge le permet, sinon annulé par un revert signé (sous-agent `dev-team/mecanique-L<lot>-revert` : `git revert --no-commit` des commits de réduction et de leurs commits de correction (SHA littéraux notés dans l'état), du plus récent au plus ancien, puis `git commit --author=…` ; au cas hooks l'advisor commite avec `Commite-par: advisor`) et la fonctionnalité verte est livrée. Au cas hooks, deux vagues séquentielles : filet de caractérisation (comportement après la fonctionnalité) commité, puis réduction. Cible : `lignes de la zone après réduction ≤ 0,5 × lignes existantes à <base> + lignes ajoutées par la fonctionnalité` ; « Écart (%) » par rapport à la mesure d'avant réduction ; dépôt sans commit : avant = 0, pas d'objectif chiffré, delta net seulement. Lignes mesurées avec `cloc`, `tokei` ou `scc` (sinon `wc -l` hors lignes vides et commentaires), avec le delta net du dépôt ; dépendances directes réduites seulement si le filet les couvre (sinon « candidats à réduire ») ; rien de réduit parmi assertions d'invariant, validations, API publique, migrations, code généré ;
- **un test par bug** : tout bug corrigé (revue, recette, P6, contre-exemple d'invariant, signalement de l'utilisateur) donne un test de non-régression dédié, nommé d'après le bug, rouge sans la correction (échec d'assertion qui montre le symptôme, pas une erreur d'import) et vert avec (dérogation limitée à une régression introduite pendant ce `/dev` et détectée en P1 ; pas de test pour une correction de lint ou de build ; contrôle optionnel du rouge seulement au cas worktree avec dépendances, sinon par un agent `mecanique` seul dans l'arbre courant (retirer la correction, lancer, remettre), jamais en même temps que les portes de vérification : un agent Tests ne modifie rien) ; dépôt sans framework : signalé en phase 1 avec proposition d'en ajouter un minimal (pré-autorisation), sinon script de vérification reproductible ; contrôlé en P4, liste bug → test dans le compte rendu.

Boucle de vérification :
- **état initial** : les commandes de test, lint/typage et build du dépôt sont lancées avant toute modification ; les échecs préexistants sont notés à part et ne comptent pas comme des régressions ;
- **six portes** : P1 tests, P2 lint/typage, P3 build, P4 revue technique (advisor, `code-review` sur l'ensemble du diff en passe finale, `security-review` si sensible, plus un relecteur Opus indépendant si c'est risqué), P5 recette du PO (chaque élément de l'inventaire coché ; il n'est jamais « Non vérifiable » quand un environnement exécutable existe, il est KO), **P6 vérification réelle** : voir ou faire fonctionner le changement là où l'utilisateur le regardera (skill `run`, navigateur, Studio, app, prévisualisation, URL de production si déployé), chaque élément contrôlé par script, DOM ou données et par contrôle visuel sur un échantillon, avec données réelles en lecture seule pour contrôler les hypothèses des tests. P6 est N/A seulement s'il n'existe aucun environnement exécutable, avec justification ; environnement sans outil pour le piloter : « non vérifiable faute d'outil » seulement si accepté en phase 1, sinon NON VERT. La revue n'utilise jamais le skill `simplify` (il applique lui-même ses correctifs) : un relecteur sous-agent « simplification » rend des constats qui deviennent des briefs. Une porte sans outil dans le dépôt est « N/A », jamais « OK » ;
- **vérification par lot** : un lot est une vague de développeurs lancés en parallèle. Les développeurs ne lancent ni la suite de tests, ni le lint/typage, ni le build globaux (une seule vérification rapide et ciblée sur leur partie, sans boucle). Quand tous ont rendu la main, l'advisor intègre si besoin puis lance **une** vérification du lot : pour un lot intermédiaire, P1 à P3 sur l'arbre intégré puis P4 (complète au premier lot, allégée ensuite), sans recette du PO ni vérification réelle ; le lot de fonctionnalité suivi d'une réduction reçoit en plus P6 en local si la marge le permet, mais la garantie « fonctionnalité verte » n'est acquise qu'après la passe finale ; pour le **dernier lot (ou le lot unique)**, c'est directement la passe finale complète (P1 à P6). Les lots se suivent sans chevauchement des développeurs qui écrivent, sans plafond autre que les tours : un seul lot de fonctionnalité par défaut, suivi du lot de réduction, un lot de plus seulement pour une dépendance réelle ; au plan `k + 2 ≤ tours restants` (k lots de fonctionnalité, 1 lot de réduction, 1 tour de marge) ; sinon la réduction non lancée saute en premier puis les lots restants sont fusionnés (lots dépendants : vagues séquentielles, une seule vérification, jamais un motif de NON VERT) ;
- **relance ciblée** : l'advisor attribue chaque échec (d'abord par l'historique Git depuis le SHA noté avant chaque lot et chaque vague de corrections, avec `git log` et `git blame`, puis par fichiers touchés et sortie) et ne relance **que les développeurs en échec**, avec un brief de correction par développeur ; ceux dont la partie est verte ne sont pas relancés. Un échec impossible à attribuer (ex. conflit entre deux parties) est confié à un seul développeur désigné, avec un périmètre élargi. Au tour suivant, seules les **portes qui avaient échoué** (plus une revue P4 allégée) sont relancées, ou directement la passe finale complète (obligatoire à partir du tour 4 s'il ne reste plus de lot à faire) ;
- **VERT** = toutes les portes applicables (P1 à P6) OK, aucune nouvelle régression, nouveaux tests verts, inventaire couvert, **contrôles de qualité de P4 passés** (bug → test, invariants, réduction faite ou « non faite » / « annulée » justifiée), et contrôle en production fait si le déploiement est autorisé. Un statut ne repose jamais sur une hypothèse non vérifiée. Avant de conclure VERT, une **passe finale complète** de toutes les portes (P1 à P6) est obligatoire après la dernière modification, pour attraper les régressions ; si elle trouve un échec, on repart dans la boucle. La recette du PO et la vérification réelle sont obligatoires dans tout tour qui conclut VERT et dans **toute sortie NON VERT par escalade ou par limite de tours** ; les sorties NON VERT « budget atteint » et « blocage » en sont dispensées (portes non relancées déclarées dans le compte rendu) ;
- **5 tours de vérification maximum** (un tour de vérification = la vérification d'un lot ou d'une vague de corrections, à ne pas confondre avec les 80 tours d'agent `maxTurns` d'un sous-agent ; la passe finale compte comme un tour ; le tour 5 est toujours une passe finale complète). Un lot ajouté en cours de route suit la règle de fusion selon les tours restants (aucun plafond de lots). Un échec identique aux tours n et n+1 déclenche le tour n+2 avec le développeur concerné en effort élevé ; s'il persiste, le tour n+3 se fait avec lui en Opus (ou un diagnostic d'un relecteur Opus) ; s'il persiste encore, sortie en NON VERT ;
- **signature par commits Git** (rien dans le code source) : chaque développeur, et tout sous-agent qui modifie du code, commite lui-même (ou l'advisor pour eux si le dépôt a des hooks) ses fichiers (chemins explicites, jamais `git add -A`, `git add .` ni `git commit -a`) avant de rendre la main. Auteur : `dev-team/<rôle>-L<lot>-<partie> <dev-team@noreply.invalid>` (ex. `dev-team/developpeur-L1-api`), committer = configuration Git de l'utilisateur ; trailers `Agent`, `Modele`, `Lot`, `Tour`. Renommage ou suppression : ancien et nouveau chemin. Pas d'amend ni de rebase, pas de push par les agents, jamais de `--no-verify` ni de `--no-gpg-sign` sans accord donné par l'utilisateur en phase 1. En phase 0, l'advisor détecte les hooks de commit et teste la signature GPG/SSH de l'utilisateur ; un conflit de cherry-pick est résolu par un développeur désigné (trailer `Origine`). **Isolation, arbre de décision unique** : (a) dépôt avec hooks de commit : arbre courant, parties sur fichiers disjoints, l'advisor commite pour chacun, l'un après l'autre, avec la même signature et le trailer `Commite-par: advisor` ; (b) pas de hooks et parties parallèles qui écrivent : `isolation: "worktree"` natif (le harnais refuse d'écrire hors de l'arbre principal de la session) : le brief donne le SHA de base, l'agent commence par `git checkout --detach <sha>` et vérifie `git rev-parse HEAD`, commite signé puis `git branch -f dev-team/L<lot>-<partie> HEAD` ; l'advisor contrôle (`git merge-base --is-ancestor`, plage non vide, auteurs `dev-team/…`), intègre par cherry-pick (auteur conservé), puis nettoie (jamais de `git worktree remove --force` sans `git -C <wt> status --porcelain` vide ; branche `worktree-agent-*` du harnais supprimée aussi) ; (c) un seul développeur ou des parties séquentielles : arbre courant. Il n'y a pas de worktree créé à la main. Une correction se fait toujours dans l'arbre courant, par un nouveau brief ; on ne reprend un agent par `SendMessage` qu'avant le nettoyage de son worktree (détail dans `checklists/commits-et-isolation.md`). Les commits signés sont **gardés tels quels** à la livraison (pas de squash) et poussés par l'advisor. La revue (P4) contrôle que les fichiers modifiés sont ceux du plan, que chaque commit est signé et qu'aucun changement d'agent n'est resté non commité ; les fichiers non suivis de l'utilisateur ne sont jamais commités. Retrouver l'auteur : `git log --format='%h %an' -- <fichier>`, `git blame <fichier>`, `git log -L` ; le compte rendu a une section « Signatures » (fichier, agent, SHA, commité par l'agent lui-même ou par l'advisor) ;
- **anti-triche** : supprimer, ignorer ou affaiblir un test, désactiver lint/typage, régénérer des snapshots sans justification, ajouter des exclusions de test, baisser un seuil de couverture, ajouter `|| true` ou modifier les commandes de vérification pour obtenir le vert est interdit, et la revue le contrôle dans le diff. Seule exception : une modification de test, de config de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (ex. migrer Jest vers Vitest), justifiée dans le compte rendu et contrôlée en P4 ;
- **tests instables** : une instabilité préexistante ou sans lien avec le diff est signalée sans bloquer le VERT ; une instabilité introduite par le diff est un KO ;
- **actions manuelles et attentes** : avant de demander une action manuelle, l'advisor vérifie qu'elle est faisable en lisant l'état réel, donne des étapes exactes et regroupe ces demandes en phase 1 ; pendant l'attente il continue les autres lots. Pour une CI ou un déploiement, il utilise `subscribe_pr_activity` (GitHub) ou `Monitor` avec une boucle `until` (jamais de `sleep` au premier plan), et vérifie l'état réel : un job rouge peut cacher un déploiement réussi ;
- **hygiène Markdown** : après un travail de sous-agents sur du Markdown, titres `## ` uniques et aucun caractère de contrôle (voir la checklist) ;
- **statut** : le message final commence par `**Statut : VERT**` ou `**Statut : NON VERT**` (portes en échec et extraits de sortie à l'appui) et suit le modèle `templates/compte-rendu.md` : tableau des portes P1 à P6, captures, couverture de l'inventaire, choix modifiés, modèle réel qui a servi l'advisor ;
- **hook Stop** : un script (`scripts/stop-gate.sh`) détecte cette ligne de statut et bloque l'arrêt **au plus une fois, puis se réarme après un message qui ne commence pas par la ligne de statut**, pour faire confirmer que la passe finale complète (P1 à P6) a été faite après la dernière modification (VERT), ou que les portes en échec, la recette et la vérification réelle ont été relancées (NON VERT, sauf sortie « budget atteint » ou « blocage » dont les portes non relancées sont déclarées). Il reste actif jusqu'à la fin de la session et ne réagit qu'à un message qui **commence** par la ligne de statut (aucun autre message ne doit commencer par « Statut : »).

#### `/produit`

`/produit <produit> [cible N/10]` améliore un produit jusqu'à une note cible (défaut 9/10), mesurée par une enquête auprès d'utilisateurs simulés. Une série de questions au départ, puis travail autonome.
- Mesure, identique à chaque tour pour que les notes soient comparables : 200 personas créés pour la cible par 10 générateurs qui ne voient pas le produit ; 20 tirés par tour (`tirage.py`, au plus 30 % repris) ; un agent neuf par persona, sans connaître l'auteur ni la note visée, écrit un avis sans filtre ; note par Semantic Similarity Rating calibré (`ssr.py`, fastembed + `intfloat/multilingual-e5-large`, 2,24 Go téléchargés une fois, local et gratuit ; Spearman 0,96, erreur moyenne 0,6 en validation).
- Fin : cible atteinte puis confirmée sur un tour sans changement (VERT), sinon NON VERT après 6 tours, au budget (~70 % de la fenêtre de 5 h) ou sur blocage. Entre les tours, Claude choisit et réalise les changements (critères de fin de /dev).
- Limites : notes simulées, donc indicatives ; le sarcasme et un ton joyeux hors sujet gonflent la note ; un avis « 9 » vaut ~7,5 calibré.
- Installation : `py -m pip install fastembed`.

`/dev` et `/produit` travaillent en sous-sessions (voir `skills/dev/references/sous-sessions.md`).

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
    skills/dev/checklists/parallelisme.md
    skills/dev/checklists/qualite.md
    skills/dev/references/outils.md
    skills/dev/references/sous-sessions.md
    skills/dev/templates/prompt-sous-session.md
    skills/dev/templates/sessions.md
    skills/dev/templates/brief-developpeur.md
    skills/dev/templates/brief-correction.md
    skills/dev/templates/compte-rendu.md
    skills/dev/templates/etat.md
    skills/dev/templates/invariants.md
    skills/dev/scripts/stop-gate.sh
    skills/dev/scripts/test-stop-gate.sh
    skills/produit/SKILL.md
    skills/produit/references/ssr.md
    skills/produit/scripts/        (personas.py, tirage.py, ssr.py, ancres.json, test_*.py)
    skills/produit/scripts/calibration.json
    skills/produit/scripts/corpus-calibration/
    skills/produit/templates/      (persona-brief.md, persona-generateur.md, etat.md, compte-rendu.md, prompt-realisation.md)
    skills/produit/personas/exemple.json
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
