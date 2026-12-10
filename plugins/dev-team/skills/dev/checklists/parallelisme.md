# Parallélisme maximal

Consigne permanente de l'utilisateur : travailler le plus vite possible **sans retirer aucune vérification**. On ne supprime aucune porte : on lance en même temps tout ce qui ne dépend pas d'autre chose. Les chemins vers les autres fichiers du skill sont relatifs au dossier du skill (`skills/dev/`).

## 1. Un seul message pour tout ce qui est indépendant
Avant chaque appel, demande-toi : « qu'est-ce qui peut partir dans ce même message ? ». Les appels d'outils de l'advisor sans dépendance entre eux (lectures, `grep`, `git status`, `git log`, tests d'accès `gh api` ou SSH, relevé d'usage, lancement d'agents) sont **regroupés dans un même message**, pas lancés l'un après l'autre.

| Moment | Part ensemble, dans un seul message |
|---|---|
| Phase 0 | exploration (un `Explore` par zone du dépôt), état initial (P1 à P3, un agent Tests par commande), cadrage du PO, inventaire des invariants, détection du framework de test, tests d'accès (jetons, SSH, NAS), captures « avant », lecture de la maquette ou de la spec |
| Plan technique | les 2 ou 3 critiques du plan, l'exploration des candidats à la réduction de code |
| Un lot | **toutes** les parties du lot (développeurs), avec dans le même message l'exploration et les briefs utiles à la suite |
| Vérification d'un lot | P1, P2, P3 (un agent Tests par commande), P4 (`code-review`, `security-review`, relecteurs `opus`, relecteur « simplification », contrôles mécaniques par un agent `haiku`) et P6, tous lancés ensemble ; P5 dès que ses entrées sont là (voir § 3) |
| Vague de corrections | tous les briefs de correction de la vague (un par développeur en échec) |

Ce qui reste **séquentiel** (dépendance réelle) : les commits de l'advisor en cas 1 et les cherry-pick (verrou de l'index) ; le lot N+1 après la vérification du lot N ; la livraison après P5 ; une partie de réduction après son filet de tests (`checklists/qualite.md`) ; une partie « socle de test » avant les parties qui s'en servent.

## 2. Découper plus petit
- Une partie = le plus petit groupe de fichiers **disjoints** qui a un sens (un module, un écran, un fichier de test). Plus il y a de parties disjointes, plus le lot va vite ; chaque partie tient largement dans les 80 tours d'agent.
- Limites inchangées : fichiers disjoints entre parties (jamais un fichier partagé par deux développeurs), arbre de décision d'isolation (`checklists/commits-et-isolation.md`). Au cas 1 (hooks) les parties se découpent aussi, l'advisor commite ensuite pour chacune.
- Une partie mécanique (renommage, migration répétitive, documentation) va à un sous-agent `haiku` ou `sonnet`, effort `low`.

## 3. Vérification : tout ce qui est indépendant ensemble
- **P1, P2, P3** : un agent Tests (`haiku`, `low`) par commande, en parallèle. Si deux commandes partagent un dossier de sortie, un port, une base ou un cache (ex. tests et build qui écrivent dans le même `dist/`), elles restent dans le même agent, l'une après l'autre.
- **P4** : `code-review`, `security-review` (si sensible), relecteur `opus` indépendant, relecteur « simplification », contrôle des signatures, comptage de lignes et hygiène Markdown (agent `haiku` qui rend les sorties brutes) : tous dans le même message.
- **P6** ne dépend pas de P1 à P4 (il lance et regarde le résultat) : il part **dans le même message** que P1 à P4, en parallèle, un agent par groupe d'éléments de l'inventaire si l'inventaire est grand.
- **P5** a besoin des sorties de P1 à P3 et des constats de P6 : il part **dès qu'ils sont arrivés**, sans attendre la fin de P4. Pour un grand inventaire, un PO pour les critères et un PO par tranche de l'inventaire, en parallèle. La livraison attend toutes les portes.
- Si une porte lancée en parallèle échoue et qu'une correction change le code, les portes concernées sont relancées après la correction (règle « après la dernière modification » inchangée).

## 4. Arrière-plan et aucune attente passive
- Agents et commandes longues sont lancés **en arrière-plan** (`run_in_background: true`) : l'advisor est relancé à leur fin, sans les interroger.
- **Ni `sleep`, ni `Monitor`** dans la conversation de l'advisor. Pendant qu'un agent travaille, l'advisor fait autre chose d'utile (section 5), jamais rien. Pour une CI ou un déploiement : `subscribe_pr_activity` (GitHub), sinon une commande en arrière-plan qui rend la main quand la condition est vraie, et l'advisor continue ailleurs en attendant.
- Modèles rapides pour le mécanique : `haiku`, effort `low` (tests, lint, build, exploration, comptages, captures « avant », contrôles de signatures et de Markdown). Les décisions (OK ou KO d'une porte) restent à l'advisor.

## 5. Préparer le suivant pendant la vérification
Pendant la vérification du lot en cours, l'advisor prépare le lot suivant : briefs développeurs (parties, fichiers, invariants copiés, objectifs de réduction), exploration des candidats à la réduction, mise à jour du fichier d'état, brouillon du compte rendu (sections déjà connues). Il ne **lance pas** les développeurs d'un lot qui dépend du lot en cours : ils démarrent après sa vérification, sur l'arbre intégré, avec le SHA de base noté (un lot sans dépendance est une partie du lot en cours, pas un lot suivant).

## 6. Règle de fusion des lots (aucun plafond de lots)
- Par défaut : **un seul lot** avec toutes les parties indépendantes. Un lot de plus seulement pour une dépendance réelle (une partie exige le résultat vérifié d'une autre) ou pour la réduction du code touché par le lot précédent.
- Le seul plafond est celui des **tours de vérification** (5) : il faut garder `tours restants ≥ lots restants + 1` (un tour de marge pour les corrections ; la vérification du dernier lot est la passe finale). Au plan, k lots au plus, avec k + 1 ≤ tours restants.
- Si tours restants < lots restants + 1 : fusionne les lots restants en un seul (parties sur fichiers disjoints). S'il ne reste qu'un tour, le lot fusionné peut encore être implémenté puis vérifié comme passe finale au tour 5. Fusion impossible (lots dépendants) : sortie NON VERT, les lots non livrés sont listés.
- Un lot ajouté en cours de route (nouvelle demande) suit la même règle.
