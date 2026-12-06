# Checklist de vérification

Deux niveaux : la **vérification d'un lot intermédiaire ou d'une vague de corrections** et la **passe finale complète** (obligatoire avant de conclure VERT ; la vérification du dernier lot, ou du lot unique, en est une). Les développeurs ne lancent pas ces portes : ils font seulement une vérification ciblée sur leur partie.

## Avant de commencer (les deux niveaux)
- [ ] Phase 0 faite (`${CLAUDE_SKILL_DIR}/checklists/phase-0.md`) : `git fetch`, environnement, `git --version` noté ; hooks de commit détectés (s'il y en a : pas de commits parallèles dans le même arbre), signature GPG/SSH testée (dépôt sans commit : `base` vide et test sur arbre vide), index vide et fichiers du plan non modifiés par l'utilisateur, sinon question posée en phase 1 ; jetons et accès contrôlés ; méthode de vérification réelle (P6) connue.
- [ ] Fichier d'état `.claude/dev/etat.md` à jour (tour, agents en cours, inventaire, décisions, état de la vérification).
- [ ] Inventaire exhaustif du PO sous les yeux (écrans, objets, fonctions, cas) : P5 et P6 le cochent élément par élément.
- [ ] Numéro du tour noté (n/5). Un tour = la vérification d'un lot ou d'une vague de corrections ; la passe finale complète compte comme un tour.
- [ ] Budget minimal tenu : k lots (3 au plus), k tours (la vérification du dernier lot est la passe finale) ; marge gardée pour les corrections. Si tours restants < lots restants + 1 : lots restants fusionnés en un seul (fichiers disjoints). S'il ne reste qu'un tour, le lot fusionné peut encore être implémenté puis vérifié comme passe finale au tour 5. Fusion impossible (lots dépendants) : sortie NON VERT, lots non livrés listés.
- [ ] État initial (phase 0) sous les yeux : commandes de vérification et échecs préexistants.
- [ ] Tous les développeurs du lot ont rendu la main **après avoir commité eux-mêmes** (SHA donnés dans leur sortie ; avec des hooks de commit, mode par défaut : l'advisor commite pour chacun, l'un après l'autre, d'après la liste exacte de ses fichiers, avec la même signature et le trailer `Commite-par: advisor` ; un hook en échec est corrigé par le développeur concerné avant la vérification, sans compter comme un tour, 2 essais au plus : au second échec, c'est un échec de la vérification du lot, attribué à ce développeur), et le lot est intégré dans l'arbre courant. Les agents parallèles qui écrivent travaillaient en `isolation: "worktree"` : leurs commits sont intégrés par `git cherry-pick <sha de base>..dev-team/L<lot>-<partie>` (auteur conservé ; pas de cherry-pick si rien n'a été commité), puis les worktrees et branches sont supprimés une fois le cherry-pick terminé, conflit résolu compris, **avant** la vérification ; les corrections se font ensuite dans l'arbre courant. Un conflit de cherry-pick est confié avant la vérification à un développeur désigné, qui le commite signé : ce n'est ni un échec de porte ni un tour. Procédure complète : `${CLAUDE_SKILL_DIR}/checklists/commits-et-isolation.md`.
- [ ] Dépôt sans aucun commit : pas de worktree (parties sur fichiers disjoints dans l'arbre courant ; avec des hooks, l'advisor commite pour chacun) jusqu'au premier commit signé.
- [ ] Budget : usage relevé (`get_usage` si l'outil existe) ; si le seuil (défaut 70 % de la fenêtre de 5 h) approche : commits signés, push si autorisé, état à jour, compte rendu NON VERT « budget atteint ».
- [ ] Le lot précédent et ses corrections sont vérifiés avant de démarrer ce lot (pas de chevauchement).
- [ ] `git rev-parse -q --verify HEAD` est noté avant **chaque** lot et chaque vague de corrections (`<sha>`, vide si le dépôt n'a aucun commit), ainsi que `<base>` en phase 0 avec `git status --porcelain` (fichiers de l'utilisateur à laisser intacts).
- [ ] Chaque critère dont l'outil de vérification prévu est N/A dans le dépôt a reçu une autre méthode de vérification, notée dans les hypothèses.

## Vérification d'un lot intermédiaire ou d'une vague de corrections
Lot intermédiaire : P1 à P4, sans P5 ni P6. Tours suivants (après une vague de corrections) : **les portes en échec + P4 allégée**, ou directement la passe finale complète (qui les inclut ; obligatoire à partir du tour 4 s'il ne reste plus de lot à faire). Le dernier lot (ou lot unique) passe directement par la passe finale complète.

- [ ] **P1 — Tests** : suite complète lancée (pas seulement les nouveaux tests). Nouveaux tests verts. Aucun échec absent de l'état initial.
- [ ] **P2 — Lint / typage** : lancé sur tout le périmètre habituel du dépôt. Aucune nouvelle erreur par rapport à l'état initial.
- [ ] **P3 — Build** : lancé et terminé sans erreur.
- [ ] **P4 — Revue technique** (avec le contrôle des signatures ci-dessous) : complète au premier lot et en passe finale (diff relu en entier : correction, sécurité, cohérence avec le plan ; relecteur `opus` indépendant si le changement est risqué). En passe finale : `code-review` niveau `high`, jamais `--fix`, sur l'**ensemble du diff** (une revue `/ship` après un VERT avait encore trouvé 8 constats), et `security-review` si une partie est sensible ; méthode et réglages dans `${CLAUDE_SKILL_DIR}/references/outils.md`. À chaque autre tour : P4 allégée, lecture du diff de la vague + contrôle anti-triche.
- [ ] **P5 — Recette PO** : lancée seulement en passe finale, dans le tour de sortie NON VERT, ou si P5 avait échoué (pas de recette, ou limitée aux critères déjà couverts, pour un lot intermédiaire). Critères d'acceptation passés un par un **et chaque élément de l'inventaire coché**, avec les dernières sorties de P1 à P3, les constats de P6 et le tour où ils ont été produits. Un critère à vérification « test automatique » ou « commande » ne peut pas être « Non vérifiable ». **Obligatoire dans tout tour qui conclut VERT et dans le tour de sortie NON VERT**.
- [ ] **P6 — Vérification réelle** : lancée seulement en passe finale, dans le tour de sortie NON VERT, ou si P6 avait échoué ; passe avant P5 quand c'est possible. Le changement est vu ou exécuté **là où l'utilisateur le regardera** (skill `run`, navigateur, Studio, app, URL de production si déployé), avec captures avant/après quand c'est visuel. Les hypothèses dont dépendent les tests sont contrôlées sur des **données réelles en lecture seule** (ex. test sur « Maxime Point » alors que la production avait « Maxime »). Chaque élément de l'inventaire est coché. Si le déploiement est autorisé : fusion, déploiement, puis contrôle en production (l'état réel, pas seulement le statut du job : un job rouge peut cacher un déploiement réussi). **N/A seulement s'il n'existe aucun environnement exécutable**, avec justification. **Obligatoire dans tout tour qui conclut VERT et dans le tour de sortie NON VERT**.
- [ ] Attente de CI ou de déploiement : outil `Monitor` (ou `subscribe_pr_activity` sur GitHub), pas de `sleep`.

Une porte sans outil dans le dépôt est notée **N/A**, jamais « OK ».

### Attribution des échecs
- [ ] Attribution d'abord par l'historique depuis `<sha>` : `git log --format='%h %an %s' <sha>..HEAD -- <fichier>` (`<sha>` vide : `… HEAD -- <fichier>`), puis `git blame` / `git log -L` ; l'échec revient à l'auteur du changement qui l'a introduit, y compris un échec dans le code d'un lot précédent apparu après le lot suivant ; sinon par fichiers touchés et sortie de la commande.
- [ ] Seuls les développeurs en échec sont relancés, avec **un brief de correction par développeur** listant tous ses échecs ; dans une vague, chacun garde des fichiers distincts. Ceux dont la partie est verte ne sont pas relancés.
- [ ] Un échec impossible à attribuer (ex. conflit entre deux parties) est confié à un seul développeur désigné (l'advisor ne code pas), avec un périmètre élargi explicite dans son brief ; il porte l'échec pour le décompte de l'escalade.
- [ ] Après les corrections, le tour suivant relance les portes en échec (+ P4 allégée), ou directement la passe finale complète.

## Passe finale complète
À faire **après la dernière modification** et avant de conclure VERT : c'est la vérification du dernier lot (ou du lot unique), ou la passe directe après une vague de corrections.

- [ ] **Toutes** les portes P1 à P6 sont relancées, une par une, sur l'arbre final (pas seulement celles qui avaient échoué), pour attraper les régressions. P4 complète (avec `code-review` sur l'ensemble du diff), P5 passée, P6 passée.
- [ ] Inventaire couvert : n/n éléments cochés en P5 et en P6 (un élément non coché est listé avec la raison).
- [ ] Le tour 5 est toujours une passe finale complète.
- [ ] Si un échec apparaît : retour à la vérification d'un lot (attribution, correction ciblée, relance des portes en échec + P4 allégée ou passe finale directe). Chaque passe compte comme un tour.

## Signatures (contrôlé en P4)
- [ ] `git diff --name-only <base>..HEAD` (`<base>` vide : `git log --name-only --format= HEAD | sort -u`) ne contient que des fichiers prévus au plan.
- [ ] Chaque commit du travail est signé `dev-team/<rôle>-L<lot>-<partie>` avec ses trailers (`Agent`, `Modele`, `Lot`, `Tour`) dans un seul dernier paragraphe ; aucun commit amendé, rebasé ou réécrit ; aucun contournement (`--no-verify`, `--no-gpg-sign`) sans accord donné par l'utilisateur en phase 1.
- [ ] `git status --porcelain` ne montre aucun changement non commité des agents (y compris anciens chemins de renommages et suppressions) ; les fichiers préexistants de l'utilisateur (notés en phase 0) sont intacts et jamais commités.

## Anti-triche (contrôlé dans le diff en P4)
- [ ] Aucun test supprimé, ni ignoré (`skip`, `only`, `xfail`, `@Ignore`…).
- [ ] Aucune assertion affaiblie (valeur attendue assouplie, `assert` retiré, tolérance élargie sans raison).
- [ ] Aucune règle de lint ou de typage désactivée (`eslint-disable`, `# type: ignore`, `@ts-ignore`, `noqa`, config assouplie…) pour passer.
- [ ] Aucun mock ajouté qui masque le comportement réellement testé.
- [ ] Aucun snapshot régénéré sans justification.
- [ ] Aucune exclusion ajoutée dans la config de test (`testPathIgnorePatterns`, `--passWithNoTests`…).
- [ ] Aucun seuil de couverture baissé.
- [ ] Aucun `|| true` ajouté dans les scripts ou la CI.
- [ ] Les commandes de vérification elles-mêmes (scripts, CI, config) ne sont pas modifiées pour passer.
- **Seule exception** : une modification de test, de configuration de test/lint/typage ou de commande de vérification qui est l'objet même d'un critère d'acceptation (fonctionnalité supprimée, comportement volontairement changé, migration Jest→Vitest, activation de `strict`, lint ajouté en CI…). La justification est vérifiée en P4 et listée dans la section « Tests et outillage de vérification modifiés » du compte rendu ; si possible, ancienne et nouvelle commande sont lancées pour comparer le nombre de tests.

## Hygiène Markdown (après un travail de sous-agents sur du Markdown)
- [ ] Titres `## ` uniques dans chaque fichier `.md` modifié (aucun doublon créé par une fusion ou une reprise d'agent) : `grep '^## ' <fichier> | sort | uniq -d` ne rend rien.
- [ ] Aucun caractère de contrôle (hors tabulation et fin de ligne) : `grep -nP '[\x00-\x08\x0B\x0C\x0E-\x1F]' <fichier>` ne rend rien.
- [ ] Le Markdown a été écrit avec Edit/Write, jamais par `sed` ou un script JS.

## Comparaison à l'état initial
- [ ] Chaque échec observé est classé : **nouveau** (régression à corriger) ou **préexistant** (déjà présent à l'état initial, à lister dans le compte rendu).
- [ ] Un échec préexistant qui change de message ou de portée est traité comme nouveau jusqu'à preuve du contraire.

## Instabilité
- [ ] Un test qui échoue de façon douteuse est relancé **une seule fois** pour confirmer.
- [ ] Si le résultat diffère entre les deux lancements, l'instabilité est classée :
  - **préexistante ou sans lien avec le diff** : signalée dans la section « Tests instables » du compte rendu (nom du test, deux résultats), elle ne bloque pas le VERT ;
  - **introduite par le diff** : KO, à corriger.
- [ ] Une instabilité n'est jamais masquée.

## Verdict
- [ ] **VERT** : seulement après une passe finale complète où toutes les portes applicables (P1 à P6) sont OK, aucune nouvelle régression, nouveaux tests verts, inventaire couvert, et (si le déploiement est autorisé) contrôle en production fait. Le statut ne repose jamais sur une hypothèse non vérifiée.
- [ ] Le compte rendu donne le modèle réel qui a servi l'advisor, les « Choix modifiés » (choix initial, raison, alternative) et au plus une proposition de suite ; aucune question ailleurs.
- [ ] Sinon : un brief de correction par développeur en échec (tous ses échecs dedans), puis tour suivant.
- [ ] Escalade **par échec et par développeur** : échec identique aux tours n et n+1 : tour n+2 avec le développeur concerné en effort `high` ; s'il persiste, tour n+3 avec lui en modèle `opus` (ou diagnostic d'un relecteur `opus`) ; s'il persiste encore, sortie en NON VERT.
- [ ] Tour 5 atteint sans VERT : sortie de boucle en NON VERT (P5 et P6 passées dans ce tour).
