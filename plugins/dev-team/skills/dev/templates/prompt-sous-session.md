# Prompt d'une sous-session

Modèle du champ `prompt` de `start_session` (desktop) ou `create_session` (cloud) ; détail et contraintes : `references/sous-sessions.md`, dans le dossier du skill. La sous-session ne voit pas la conversation : tout doit être ici. Desktop : le champ `background` donne en plus le contexte (qui est l'utilisateur, l'objectif général, les dossiers, les règles, la liste des autres sessions en parallèle et leurs fichiers) et les paramètres sont `name` court, `title`, `cwd`, `model`, `effort`, `use_worktree` (sessions parallèles qui écrivent du code, dépôt sans hooks), `wake_when_done: true`, `initiation: "user_asked"`, mode de permission si l'outil l'expose. Cloud : pas de `cwd`, `use_worktree`, `wake_when_done` ni `background` : mettre ce contexte dans le prompt, joindre les modèles (§ 10).

Lancement dans le tour qui suit les réponses de phase 1, **en tout premier** : si le brief dépend du plan, utilise (desktop seulement) la variante « brief par message » ci-dessous, et envoie le brief ensuite (`SendMessage` en desktop, `send_message` en cloud), avec le numéro de tour dans chaque message.

## Domaine
Domaine : `<nom du domaine>`. Tes fichiers : `<liste ; chaque session n'écrit que dans les siens>`. Les fichiers des autres sessions : `<liste>` (ne les modifie jamais).

## But
`<une ou deux phrases : ce que le domaine doit livrer>`

## Brief
**Cloud : variante A obligatoire** (la session ne traite que ce brief : « pousse ta seule branche puis termine »). `<variante A : le brief est ci-dessous (exigences, preuves, terminé quand) | variante B, brief par message : « Attends ton brief par message : lis les modèles ci-dessous, lis le dépôt si utile, puis arrête-toi sans rien modifier. Le brief arrivera avec son numéro de tour et son SHA de base. »>`

## Modèles à lire
`<chemins absolus : <dossier du skill résolu>/templates/brief-developpeur.md, <…>/templates/brief-correction.md, <…>/checklists/commits-et-isolation.md ; ou « joints ci-dessous » (obligatoire en cloud)>`

## Exigences
- Critères d'acceptation et inventaire de ton domaine : `<liste, avec la façon de vérifier>`.
- Invariants de ta zone (copiés de `.dev-team/invariants.md`) : `<ID, énoncé, où, statut>` ; **attribués à toi** : `<ID>`.
- Objectifs de qualité : un test dédié par bug corrigé, nommé d'après le bug, rouge sans la correction puis vert ; invariants prouvés ou contredits ; réduction **seulement quand l'advisor te l'ordonne par message** (filet de caractérisation d'abord, commits de réduction séparés).
- Méthode : tu choisis. Tu peux lancer tes propres sous-agents (développeurs `dev-team:developpeur`, PO, relecteurs, agents Tests) et, si l'outil l'accepte, des sous-sessions. **3 agents simultanés au plus.** Chaque sous-agent reçoit un brief complet (modèle `brief-developpeur.md`).
- Environnement : `<OS, shell, interpréteurs, fins de ligne, pièges, commande d'installation hors ligne des dépendances si notée en phase 0>`.
- Isolation : `<arbre courant, fichiers disjoints, tu ne commites PAS : tu listes tes fichiers dans le rapport | worktree : SHA de base <sha littéral>, `git checkout --detach <sha>`, garde `git rev-parse HEAD`, commits signés, `git branch -f dev-team/L<lot>-<domaine> HEAD` | cloud : SHA de base <sha littéral> présent sur le distant, branche créée par `git checkout -B dev-team/L<lot>-<domaine>`, push de cette seule branche sans `--force`, puis tu termines : aucun autre brief ne te sera envoyé>`. Tes sous-agents : arbre de décision de `commits-et-isolation.md` dans ton arbre ; **c'est toi qui intègres leurs commits** (gardes, cherry-pick) ; signatures `dev-team/<rôle>-L<lot>-<domaine>-<partie>`, branches `dev-team/L<lot>-<domaine>-<partie>` ; tu ne nettoies que les branches `worktree-agent-*` des parties intégrées.
- Worktree réutilisé par un nouveau brief (desktop seulement ; jamais en cloud) : avant de commencer, `git checkout --detach <sha intégré donné dans le message>`, garde `git rev-parse HEAD`, `git status --porcelain` vide ; sinon arrête-toi et signale-le.
- Signature : auteur `dev-team/session-L<lot>-<domaine> <dev-team@noreply.invalid>` pour toi ; trailers `Agent`, `Modele`, `Lot`, `Tour` (numéro du tour de vérification, **donné dans chaque message de l'advisor**), `Session: <nom>` dans un seul dernier paragraphe.
- Permissions : pré-autorisations de l'utilisateur utiles à ton domaine : `<liste recopiée>` ; toute autre action sensible est interdite. Mode de permission de la session : `<mode>`.
- Budget : seuil `<valeur>`. Atteint (relevé d'usage ou signal de l'advisor) : arrête-toi, range ce qui est sûr, écris le rapport avec le statut `partiel : budget`.

## Preuves attendues
`<sorties brutes des vérifications ciblées de ton domaine ; test rouge puis vert par bug ; statut de chaque invariant ; lignes avant/après si réduction>`. Ne lance pas la suite globale, le lint ou le build globaux sauf consigne : l'advisor les lance.

## Livrable
Un rapport `.dev-team/rapports/<nom>.md`, écrit dans ton dossier de travail : ce qui est fait (fichiers, SHA des commits), preuves, questions avec la **valeur par défaut retenue**, statut (`terminé` ou `partiel : <raison>`). Cloud : `<rapport dans le dernier commit de la branche, qui ne touche que ce fichier (git add -f si le dossier est ignoré), puis push | rapport envoyé par send_message>`.

## Terminé quand
`<conditions observables : fichiers livrés, tests verts, rapport écrit, commits signés, git status vide pour tes fichiers>`

## Règles communes (recopiées)
- Tout en **français**, y compris entre deux appels d'outils. Aucune narration, aucun plan, aucun résumé intermédiaire.
- Signatures `dev-team/…` sur tous les commits ; une seule commande git par appel ; `git add -- <fichiers>` explicites, jamais `-A`, `.` ni `-a` ; pas d'amend ni de rebase ; pas de push (sauf cloud : ta seule branche) ; pas de `--no-verify` ni `--no-gpg-sign`.
- Markdown avec Edit ou Write uniquement. Aucun secret dans un fichier ou un commit.
- **Aucune question à l'utilisateur** : tranche, note l'hypothèse dans le rapport, continue. Un message de l'advisor arrive par message : il peut t'envoyer le brief, la suite (réduction, corrections) ou un ordre d'arrêt.
- Aucun de tes messages ne commence par le mot « statut » (ni « Statut : ») : reformule.

## Réponse finale
10 lignes au plus : première ligne `Résultat : terminé` ou `Résultat : partiel (<raison>)`, puis chemin du rapport, SHA des commits, points bloquants. Ne commence jamais par « statut ».
