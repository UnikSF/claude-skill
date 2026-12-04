# Checklist de vérification

Deux niveaux : la **vérification d'un lot** (à la fin de chaque lot, ou de chaque vague de corrections) et la **passe finale complète** (obligatoire avant de conclure VERT). Les développeurs ne lancent pas ces portes : ils font seulement une vérification ciblée sur leur partie.

## Avant de commencer (les deux niveaux)
- [ ] Numéro du tour noté (n/5). Un tour = la vérification d'un lot ou d'une vague de corrections ; la passe finale complète compte comme un tour.
- [ ] Budget minimal tenu : k lots (3 au plus) + 1 passe finale ; marge gardée pour les corrections.
- [ ] État initial (phase 0) sous les yeux : commandes de vérification et échecs préexistants.
- [ ] Tous les développeurs du lot ont rendu la main, et le lot est intégré dans l'arbre courant. Un worktree éventuel est intégré puis supprimé (`git worktree remove --force <chemin>` et `git worktree prune`) **avant** la vérification ; les corrections se font ensuite dans l'arbre courant.
- [ ] Le lot précédent est vérifié et ses corrections relancées avant de démarrer ce lot (pas de chevauchement).
- [ ] Un instantané de l'arbre est pris avant chaque vague de corrections, pour attribuer les échecs par `git diff`.
- [ ] Chaque critère dont l'outil de vérification prévu est N/A dans le dépôt a reçu une autre méthode de vérification, notée dans les hypothèses.

## Vérification d'un lot
Première vérification d'un lot : P1 à P4. Tours suivants : **seulement les portes qui avaient échoué**, ou directement la passe finale complète (qui les inclut ; obligatoire à partir du tour 4).

- [ ] **P1 — Tests** : suite complète lancée (pas seulement les nouveaux tests). Nouveaux tests verts. Aucun échec absent de l'état initial.
- [ ] **P2 — Lint / typage** : lancé sur tout le périmètre habituel du dépôt. Aucune nouvelle erreur par rapport à l'état initial.
- [ ] **P3 — Build** : lancé et terminé sans erreur.
- [ ] **P4 — Revue technique** : complète au premier lot et en passe finale (diff relu en entier : correction, sécurité, cohérence avec le plan ; relecteur `opus` indépendant si le changement est risqué). À chaque autre tour : P4 allégée, lecture du diff de la vague + contrôle anti-triche.
- [ ] **P5 — Recette PO** : lancée seulement en passe finale, dans le tour de sortie NON VERT, ou si P5 avait échoué (pas de recette, ou limitée aux critères déjà couverts, pour un lot intermédiaire). Critères d'acceptation passés un par un, avec les dernières sorties de P1 à P3 et le tour où elles ont été produites. Un critère à vérification « test automatique » ou « commande » ne peut pas être « Non vérifiable ». **Obligatoire dans tout tour qui conclut VERT et dans le tour de sortie NON VERT**.

Une porte sans outil dans le dépôt est notée **N/A**, jamais « OK ».

### Attribution des échecs
- [ ] Attribution d'abord par le diff de la vague de corrections (`git diff` entre deux tours) : l'auteur de la correction qui a introduit l'échec ; sinon par fichiers touchés et sortie de la commande.
- [ ] Seuls les développeurs en échec sont relancés, avec **un brief de correction par développeur** listant tous ses échecs ; dans une vague, chacun garde des fichiers distincts. Ceux dont la partie est verte ne sont pas relancés.
- [ ] Un échec impossible à attribuer (ex. conflit entre deux parties) est confié à un seul développeur désigné (l'advisor ne code pas), avec un périmètre élargi explicite dans son brief ; il porte l'échec pour le décompte de l'escalade.
- [ ] Après les corrections, le tour suivant relance les portes en échec, ou directement la passe finale complète.

## Passe finale complète
À faire une fois les portes du lot toutes vertes, **après la dernière modification** et avant de conclure VERT.

- [ ] **Toutes** les portes P1 à P5 sont relancées, une par une, sur l'arbre final (pas seulement celles qui avaient échoué), pour attraper les régressions. P4 complète, P5 passée.
- [ ] Une vérification de lot qui a lancé P1 à P5 sur l'arbre final, sans modification depuis, vaut passe finale (même tour, pas de seconde passe).
- [ ] Le tour 5 est toujours une passe finale complète.
- [ ] Si un échec apparaît : retour à la vérification d'un lot (attribution, correction ciblée, relance des portes en échec ou passe finale directe). Chaque passe compte comme un tour.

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
- [ ] **VERT** : seulement après une passe finale complète où toutes les portes applicables sont OK, aucune nouvelle régression, nouveaux tests verts.
- [ ] Sinon : un brief de correction par développeur en échec (tous ses échecs dedans), puis tour suivant.
- [ ] Escalade **par échec et par développeur** : échec identique aux tours n et n+1 : tour n+2 avec le développeur concerné en effort `high` ; s'il persiste, tour n+3 avec lui en modèle `opus` (ou diagnostic d'un relecteur `opus`) ; s'il persiste encore, sortie en NON VERT.
- [ ] Tour 5 atteint sans VERT : sortie de boucle en NON VERT (P5 passée dans ce tour).
