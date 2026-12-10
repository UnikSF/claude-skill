# Prompt d'une sous-session

Modèle du champ `prompt` de `start_session` (détail et contraintes : `references/sous-sessions.md`, dans le dossier du skill). La sous-session ne voit pas la conversation : tout doit être ici. Le champ `background` donne en plus le contexte : qui est l'utilisateur, l'objectif général, les dossiers, les règles, la liste des autres sessions en parallèle et leurs fichiers. Paramètres de l'appel : `name` court, `title`, `cwd`, `model`, `effort`, `use_worktree` (sessions parallèles qui écrivent du code, dépôt sans hooks), `wake_when_done: true`, `initiation: "user_asked"`.

## Domaine
Domaine : `<nom du domaine>`. Tes fichiers : `<liste ; chaque session n'écrit que dans les siens>`. Les fichiers des autres sessions : `<liste>` (ne les modifie jamais).

## But
`<une ou deux phrases : ce que le domaine doit livrer>`

## Exigences
- Critères d'acceptation et inventaire de ton domaine : `<liste, avec la façon de vérifier>`.
- Invariants de ta zone (copiés de `.dev-team/invariants.md`) : `<ID, énoncé, où, statut>` ; **attribués à toi** : `<ID>`.
- Objectifs de qualité : un test dédié par bug corrigé, nommé d'après le bug, rouge sans la correction puis vert ; invariants prouvés ou contredits ; réduction **seulement quand l'advisor te l'ordonne par message** (filet de caractérisation d'abord, commits de réduction séparés).
- Méthode : tu choisis. Tu peux lancer tes propres sous-agents (développeurs `dev-team:developpeur`, PO, relecteurs, agents Tests) et, si l'outil l'accepte, des sous-sessions. Chaque sous-agent reçoit un brief complet (modèle `templates/brief-developpeur.md`).
- Environnement : `<OS, shell, interpréteurs, fins de ligne, pièges, commande d'installation hors ligne des dépendances si notée en phase 0>`.
- Isolation : `<arbre courant, fichiers disjoints, tu ne commites PAS : tu listes tes fichiers dans le rapport | worktree : SHA de base <sha littéral>, `git checkout --detach <sha>`, garde `git rev-parse HEAD`, commits signés, `git branch -f dev-team/L<lot>-<domaine> HEAD`>`.
- Signature : auteur `dev-team/session-L<lot>-<domaine> <dev-team@noreply.invalid>` pour toi, `dev-team/developpeur-L<lot>-<domaine>-<partie>` pour tes développeurs ; trailers `Agent`, `Modele`, `Lot`, `Tour`, `Session: <nom>` dans un seul dernier paragraphe.

## Preuves attendues
`<sorties brutes des vérifications ciblées de ton domaine ; test rouge puis vert par bug ; statut de chaque invariant ; lignes avant/après si réduction>`. Ne lance pas la suite globale, le lint ou le build globaux sauf consigne : l'advisor les lance.

## Livrable
Un rapport `.dev-team/rapports/<nom>.md`, écrit dans ton dossier de travail : ce qui est fait (fichiers, SHA des commits), preuves, questions avec la **valeur par défaut retenue**, statut (`terminé` ou `partiel : <raison>`).

## Terminé quand
`<conditions observables : fichiers livrés, tests verts, rapport écrit, commits signés, git status vide pour tes fichiers>`

## Règles communes (recopiées)
- Tout en **français**, y compris entre deux appels d'outils. Aucune narration, aucun plan, aucun résumé intermédiaire.
- Signatures `dev-team/…` sur tous les commits ; une seule commande git par appel ; `git add -- <fichiers>` explicites, jamais `-A`, `.` ni `-a` ; pas d'amend, de rebase ni de push ; pas de `--no-verify` ni `--no-gpg-sign`.
- Markdown avec Edit ou Write uniquement. Aucun secret dans un fichier ou un commit.
- **Aucune question à l'utilisateur** : tranche, note l'hypothèse dans le rapport, continue. Un message de l'advisor arrive par `SendMessage` : il peut t'envoyer la suite (réduction, corrections).
- Aucun message ne commence par « Statut : ».

## Réponse finale
10 lignes au plus : statut, chemin du rapport, SHA des commits, points bloquants.
