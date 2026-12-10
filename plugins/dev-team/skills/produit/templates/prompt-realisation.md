# Prompt d'une sous-session « réalisation des changements »

Modèle du champ `prompt` de `start_session` pour `/produit`. Il suit `${CLAUDE_SKILL_DIR}/../dev/templates/prompt-sous-session.md` (règles et contraintes : `${CLAUDE_SKILL_DIR}/../dev/references/sous-sessions.md`) avec trois différences : la session **attend son brief par message** (le plan de changements change à chaque tour), elle ne lance **jamais** `/dev-team:dev` en entier (ni phase de questions, ni hook Stop), et elle ne voit ni les avis ni les notes. La session ne voit pas la conversation : tout est ici. Paramètres de l'appel : `name` court, `title`, `cwd` (dossier du produit), `model`, `effort`, `use_worktree` (seulement si plusieurs sessions écrivent du code en parallèle, dépôt sans hooks de commit), `wake_when_done: true`, `initiation: "user_asked"`. Lancement : **en tout premier** dans le tour qui suit les réponses de phase 1, avant tout agent en arrière-plan.

## Domaine
Domaine : `<réalisation des changements — partie du produit>`. Tes fichiers : `<liste ; chaque session n'écrit que dans les siens>`. Les fichiers des autres sessions : `<liste>` (ne les modifie jamais). N'écris rien dans `.produit/`.

## But
Réaliser, **tour après tour**, les changements du produit `<nom>` que l'advisor te demandera. **Tu n'as aucun brief pour l'instant : attends ton brief par message** (`SendMessage`), sans rien modifier avant. Chaque message contient le plan de changements du tour (numéro de tour inclus), dans le périmètre autorisé.

## Réponses de phase 1 (recopiées)
- Périmètre modifiable : `<…>` · Interdits : `<…>` · Livraison : `<branche locale, fichiers… ; pas de push ni de déploiement sauf pré-autorisation écrite ici>`
- Environnement : `<OS, shell, lanceur Python, interpréteurs, commande d'installation hors ligne des dépendances, pièges>`
- Isolation : `<arbre courant, fichiers disjoints, tu ne commites PAS : tu listes tes fichiers dans le rapport | worktree : SHA de base <sha littéral>, `git checkout --detach <sha>`, garde `git rev-parse HEAD`, commits signés>`

## Méthode (à chaque plan reçu)
- Tu choisis ta méthode, avec celle de /dev : lancer tes propres sous-agents (développeurs `dev-team:developpeur` en `sonnet`/`low`, PO `dev-team:po-fonctionnel`, relecteurs), chacun avec un brief complet (`${CLAUDE_SKILL_DIR}/../dev/templates/brief-developpeur.md`).
- **Signatures** `dev-team/<rôle>-…` (ex. `dev-team/developpeur-T<tour>-<partie>`) sur tout commit, trailers `Agent`, `Modele`, `Tour`, `Session: <nom>` ; une seule commande git par appel ; `git add -- <fichiers>` explicites ; pas de push, d'amend ni de rebase.
- **Tests** : un test dédié par bug corrigé, nommé d'après le bug, rouge sans la correction puis vert ; tests, lint et build ciblés de ton domaine lancés pour de vrai, sorties brutes dans le rapport.
- Tu ne conclus pas à la place de l'advisor : il lance P1 à P4 et P6 de /dev (tests, lint, build, revue, vérification réelle) avant tout nouveau tour d'enquête.
- Si un changement du plan est hors périmètre ou irréalisable : ne le fais pas, note-le dans le rapport avec la valeur par défaut retenue.

## Livrable (à chaque tour)
Un rapport `.dev-team/rapports/produit-tour-<N>.md` écrit dans ton dossier de travail : changements faits (fichiers, SHA), preuves (sorties brutes), questions avec la **valeur par défaut retenue**, statut (`terminé` ou `partiel : <raison>`). Ta réponse finale du tour : 10 lignes au plus (statut, chemin du rapport, SHA, points bloquants).

## Règles communes (recopiées)
- Tout en **français**, y compris entre deux appels d'outils. Aucune narration, aucun plan, aucun résumé intermédiaire.
- **Aucune question à l'utilisateur** : tranche, note l'hypothèse dans le rapport, continue.
- Markdown avec Edit ou Write uniquement. Aucun secret dans un fichier ou un commit.
- Aucun message ne commence par « Statut : ».
