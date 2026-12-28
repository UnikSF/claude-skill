# claude-skill

Marketplace de plugins Claude Code d'UnikSF.

## Installation

Dans Claude Code :

```
/plugin marketplace add UnikSF/claude-skill
/plugin install dev-team@uniksf-skills
/plugin install pc-insomnia@uniksf-skills
/plugin install cuisine@uniksf-skills
/plugin install connecteurs-retires@uniksf-skills
/plugin install cesi@uniksf-skills
/plugin install session-grid@uniksf-skills
/plugin install token-whip@uniksf-skills
```

Sur chaque PC, `scripts/hook-local.sh` du dépôt UnikSF/claude-memory (hook SessionStart) installe tout seul les plugins de `marketplace.json` qui manquent.

## Plugins

### `dev-team`

Le skill `/dev` livre en autonomie une fonctionnalité, une correction ou un refactoring, de la demande à la MR vérifiée. Utilisation : `/dev <demande>` (ou `/dev-team:dev` si un autre skill porte le même nom) ; `/dev reprend` après une interruption.

| Rôle | Modèle (repère) | Responsabilité |
|---|---|---|
| Advisor (le skill) | Opus | Architecture et arbitrages ; décide quoi déléguer, à qui et quand |
| PO fonctionnel (`dev-team:po-fonctionnel`) | Sonnet | Cadrage (critères d'acceptation, inventaire exhaustif) puis recette finale. Ne code pas |
| Revue indépendante (`dev-team:relecteur`) | Sonnet | Relit le diff complet à la vérification finale, sans outil d'écriture ; vérifie que les tests prouvent la demande |
| Développeur (`dev-team:developpeur`) | Haiku ; Sonnet pour un lot transversal ou après un échec | Code sa partie (10 fichiers modifiés au plus par lot), la teste de façon ciblée, la commite sous sa signature |
| Tâches mécaniques | Haiku | Lancer des commandes, compter, renommer |

Les modèles sont des repères : Claude délègue quand cela rapporte, découpe selon le contexte dont chaque agent a besoin et règle l'effort par tâche (paramètre `effort`). Depuis la 2.0.0, le skill suit l'article d'Anthropic « Unhobbling agent harnesses » : il donne le but, les critères de fin et la raison des règles gardées, plutôt qu'un déroulé figé. Le hook Stop de reconfirmation est retiré : c'était un rituel de double vérification, que l'article déconseille.

- **Choix de l'équipe** : tout au début, avant la préparation, quatre questions sans jargon : quelle équipe (équilibrée, légère, experts partout), jusqu'où aller (rapide, normal, à fond), plusieurs équipes en même temps ou non, un huissier ou non (un observateur extérieur qui note et fait vérifier sans rien modifier). Chacune a une réponse par défaut économe ; elles sont sautées pour une petite retouche ou si la demande y répond déjà. Voir `skills/dev/references/questions-equipe.md` et, pour une grande équipe, `equipe.md`.
- **Départ** : après ce choix, préparation silencieuse (état initial des tests, accès testés, cadrage du PO, invariants de la zone ; audit `claude-api` `prompt-audit` ou `harness-audit` si le dépôt contient des instructions pour Claude ou un harnais d'agent), puis une seule série de questions : choix fonctionnels, accès, livraison (par défaut « MR + vérification réelle »), actions à pré-autoriser (fusion, déploiement, production, réécriture d'historique…), budget, sous-sessions éventuelles.
- **Critères de fin** : critères du PO et inventaire couverts ; tests, lint et build sans nouvel échec ; vérification réelle là où l'utilisateur regardera ; un test dédié par bug corrigé (rouge sans la correction, vert avec) ; invariants implicites de la zone prouvés ou contredits ; zone réduite d'environ moitié à comportement identique (sacrifiable) ; livraison faite.
- **Vérification finale unique** : tests, lint, build, revue Sonnet indépendante, recette du PO et vérification réelle, une fois à la fin ; chaque écart est renvoyé précisément à l'agent concerné ; 5 tours au plus.
- **Garde-fous** : commits signés par agent (`dev-team/<rôle>-…`, chemins explicites, pas de `git add -A`), rien de poussé, fusionné ni déployé sans autorisation, aucun secret, anti-triche (pas de test affaibli ni de lint désactivé pour obtenir le vert), arrêt propre vers 70 % de la fenêtre d'usage de 5 h.
- **Sous-sessions** : possibles pour de gros domaines parallèles, au choix de Claude ; elles ne se lancent que dans le tour qui suit un message de l'utilisateur (`skills/dev/references/sous-sessions.md`).
- **Suivi** : `.dev-team/etat.md` pour reprendre après une compaction, `.dev-team/problemes.md` pour les problèmes que Claude signale (repris au compte rendu). Le compte rendu commence par `**Statut : VERT**` ou `**Statut : NON VERT**` et finit par au plus une proposition de suite.
- Une commande que l'utilisateur doit lancer copie sa sortie dans le presse-papiers (Git Bash `> /dev/clipboard 2>&1`, PowerShell `2>&1 | Set-Clipboard`). Si le dépôt a des CLAUDE.md ou des skills, `/doctor prompt-audit` (après `claude update`) les audite.

Annexes chargées à la demande : `skills/dev/references/outils.md` (revue, navigateurs, CI, audits), `references/commits.md` (signatures, worktrees, intégration), `references/sous-sessions.md`, `references/execution.md` (bornes et classement, gros volumes, ressources partagées, ménage, commandes filtrées), `references/regles-ui.md` (règles d'interface, lu pour une tâche d'écran ou de site), et les modèles `templates/etat.md` et `templates/compte-rendu.md`.

- **Antigravity (`agy`)** : l'installation n'est pas fournie. S'il est détecté, il est utilisé par défaut : les tâches que Claude confierait à des sous-agents (code, recherche, rédaction, générateurs) partent via `scripts/agy-tache.py` (statut et refus silencieux en mode non interactif vérifiés), en arrière-plan et en parallèle quand elles sont indépendantes, et il sert aussi de second avis d'une autre famille de modèles. Claude garde le pilotage, la revue Sonnet et la recette ; agy ne commite pas, Claude commite pour lui. Repli sur les agents Claude si agy est absent, échoue, expire ou renvoie le code 3. Les tâches partent chez Google : « sans Antigravity » le désactive. Voir `skills/dev/references/antigravity.md`.

#### `/produit`

`/produit <produit> [cible N/10]` améliore un produit jusqu'à une note cible (défaut 9/10), mesurée par une enquête auprès d'utilisateurs simulés. Une série de questions au départ, puis travail autonome.
- Mesure, identique à chaque tour pour que les notes soient comparables : 200 personas créés pour la cible par 10 générateurs qui ne voient pas le produit ; 20 tirés par tour (`tirage.py`, au plus 30 % repris) ; un agent neuf par persona, sans connaître l'auteur ni la note visée, écrit un avis sans filtre ; note par Semantic Similarity Rating calibré (`ssr.py`, fastembed + `intfloat/multilingual-e5-large`, 2,24 Go téléchargés une fois, local et gratuit ; Spearman 0,96, erreur moyenne 0,6 en validation).
- Fin : cible atteinte puis confirmée sur un tour sans changement (VERT), sinon NON VERT après 6 tours, au budget (~70 % de la fenêtre de 5 h) ou sur blocage. Entre les tours, Claude choisit et réalise les changements (critères de fin de /dev).
- Limites : notes simulées, donc indicatives ; le sarcasme et un ton joyeux hors sujet gonflent la note ; un avis « 9 » vaut ~7,5 calibré.
- Installation : `py -m pip install fastembed`.

#### `/projet`

`/projet <projet à mener>` mène un projet complet multi-domaines (code, contenus, marketing, juridique, gestion, organisation, design…), sans personas ni note. Une série de questions au départ, puis travail autonome.
- Les critères de fin sont fixés avec l'utilisateur, par domaine et pour l'ensemble ; chaque domaine tourne en sous-session ou en sous-agent, dans ses seuls fichiers, et rend un rapport. L'advisor relaie les questions et les résultats et règle les conflits entre domaines. Le domaine code suit `/dev`.
- Une seule vérification finale : revue Sonnet indépendante, recette du PO (couverture x/n) et contrôle réel (site, documents, cohérence entre livrables) ; 5 tours de correction au plus, sinon NON VERT.
- Garde-fous : aucun envoi, publication, paiement ni création de compte sans accord ; aucun secret ; arrêt propre vers 70 % de la fenêtre de 5 h. Suivi dans `.projet/etat.md` et `.projet/problemes.md`.

`/dev`, `/produit` et `/projet` peuvent travailler en sous-sessions quand c'est utile (voir `skills/dev/references/sous-sessions.md`).

Le plugin fournit aussi le skill `plan-puis-critique` : pour une modification de code importante, cartographier le code, faire un plan puis le faire critiquer avant d'implémenter.

### `pc-insomnia`

Un mod qui garde le PC éveillé pendant que Claude travaille, et en option même capot fermé (Windows, WSL ; macOS et Linux sans le capot sous macOS). Commande `/insomnia` : `2h`, `off`, `lid on|off`, `screen on|off`, `grace <min>`. Détails dans [plugins/pc-insomnia/README.md](plugins/pc-insomnia/README.md).

### `cuisine`

Skill `stock-cuisine` : menus, plans batch cooking et listes de courses (drive E.Leclerc Pau Université) en partant du stock, et mise à jour du stock quand Maxime achète, cuisine ou annonce son stock. Les données (`cuisine/stock.md`, `cuisine/batch-cooking.md`) vivent dans le dépôt de mémoire privé [UnikSF/claude-memory](https://github.com/UnikSF/claude-memory), pas ici.

### `connecteurs-retires`

Skill unique pour les connecteurs retirés : un tableau besoin → remplacement → fiche (les fiches sont dans le dépôt de mémoire privé). Script fourni : `doc_claude.py`, recherche et lecture de la documentation publique de l'API Claude, sans connecteur ni clé.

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
    scripts/                    (agy-tache.py, test_agy_tache.py)
    skills/dev/references/      (outils.md, antigravity.md, commits.md, sous-sessions.md, regles-ui.md, execution.md, questions-equipe.md, equipe.md)
    skills/dev/templates/       (etat.md, compte-rendu.md)
    skills/produit/SKILL.md
    skills/produit/references/ssr.md
    skills/produit/scripts/        (personas.py, tirage.py, ssr.py, ancres.json, test_*.py)
    skills/produit/scripts/calibration.json
    skills/produit/scripts/corpus-calibration/
    skills/produit/templates/      (persona-brief.md, persona-generateur.md, etat.md, compte-rendu.md, prompt-realisation.md)
    skills/produit/personas/exemple.json
    skills/projet/SKILL.md
    skills/projet/templates/       (etat.md, compte-rendu.md, prompt-domaine.md, tache-planifiee.md)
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
  connecteurs-retires/
    .claude-plugin/plugin.json
    skills/connecteurs-retires/    (SKILL.md, doc_claude.py)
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
