# Parallélisme maximal

Consigne permanente de l'utilisateur : travailler le plus vite possible **sans retirer aucune vérification**. On ne supprime aucune porte : on lance en même temps tout ce qui ne dépend pas d'autre chose. Les chemins vers les autres fichiers du skill sont relatifs au dossier du skill (`skills/dev/`).

## 1. Un seul message pour tout ce qui est indépendant
Avant chaque appel, demande-toi : « qu'est-ce qui peut partir dans ce même message ? ». Les appels d'outils de l'advisor sans dépendance entre eux (lectures, `grep`, `git status`, `git log`, tests d'accès `gh api` ou SSH, relevé d'usage, lancement d'agents) sont **regroupés dans un même message**, pas lancés l'un après l'autre.

| Moment | Part ensemble, dans un seul message |
|---|---|
| Phase 0 | exploration (un `Explore` par zone du dépôt), état initial (P1 à P3, un agent Tests par commande), cadrage du PO, inventaire des invariants, détection du framework de test, tests d'accès (jetons, SSH, NAS), captures « avant », lecture de la maquette ou de la spec |
| Plan technique | les 2 ou 3 critiques du plan, l'exploration des candidats à la réduction de code |
| Un lot | **toutes** les parties du lot (développeurs), avec dans le même message l'exploration et les briefs utiles à la suite |
| Vérification d'un lot | P1, P2, P3 (un agent Tests par commande), P4 (`code-review`, `security-review`, relecteurs `opus`, relecteur « simplification », contrôles mécaniques par un agent `haiku`) et P6 (sauf ressource partagée, § 3), tous lancés ensemble ; P5 dès que ses entrées sont là (voir § 3) |
| Vague de corrections | tous les briefs de correction de la vague (un par développeur en échec) |

- **Plafond : 8 agents simultanés** au plus. Au-delà, les suivants partent dès qu'une place se libère (d'abord les parties du lot, puis les portes de vérification, puis l'exploration).
- **Coût** : relève l'usage (`get_usage` si l'outil existe, sinon temps écoulé et nombre d'agents) **avant chaque vague**, pas seulement à des points fixes ; le parallélisme consomme le budget plus vite. Seuil atteint : voir « Reprise et budget » de `SKILL.md`.
- Ce qui reste **séquentiel** (dépendance réelle) : les commits de l'advisor en cas 1 et les cherry-pick (verrou de l'index) ; le lot N+1 après la vérification du lot N ; la livraison après P5 ; une partie de réduction après son filet de tests (`checklists/qualite.md`) ; une partie « socle de test » avant les parties qui s'en servent.

## 2. Découper plus petit
- Une partie = le plus petit groupe de fichiers **disjoints** qui a un sens (un module, un écran, un fichier de test). Plus il y a de parties disjointes, plus le lot va vite ; chaque partie tient largement dans les 80 tours d'agent.
- Limites inchangées : fichiers disjoints entre parties (jamais un fichier partagé par deux développeurs), arbre de décision d'isolation (`checklists/commits-et-isolation.md`). Au cas 1 (hooks) les parties se découpent aussi, l'advisor commite ensuite pour chacune.
- **Ressource partagée** : des développeurs qui lancent des tests (tests de bug, d'invariants, réduction) dans le même arbre courant (cas 1 sans commit parallèle, cas 3) ne doivent pas se disputer un port, une base, un `dist/` ou un cache. Ces parties sont **séquentielles** (ou sur des ressources distinctes) ; en cas 1, l'advisor commite le filet de tests avant de lancer la partie de réduction.
- **Worktree sans dépendances installées** : une partie de réduction, de bug ou d'invariant (elle lance des tests) ne va pas en worktree ; repli : arbre courant, en séquentiel.
- Une partie mécanique (renommage, migration répétitive, documentation) va à un sous-agent `haiku` ou `sonnet`, effort `low`.

## 3. Vérification : tout ce qui est indépendant ensemble
- **P1, P2, P3** : un agent Tests (`haiku`, `low`) par commande, en parallèle. Si deux commandes partagent une **ressource** (dossier de sortie, port, base, cache : ex. tests et build qui écrivent dans le même `dist/`), elles restent dans le même agent, l'une après l'autre. Cette règle vaut aussi pour les développeurs (§ 2) et pour P6 : **pas de P6 en même temps que P1 ou P3 sur la même ressource** (serveur local sur le même port ou le même dossier de sortie) ; P6 part alors juste après.
- **P4** : `code-review`, `security-review` (si sensible), relecteur `opus` indépendant, relecteur « simplification », contrôle des signatures, comptage de lignes et hygiène Markdown (agent `haiku` qui rend les sorties brutes) : tous dans le même message.
- **P6** ne dépend pas de P1 à P4 (il lance et regarde le résultat) : il part **dans le même message** que P1 à P4 (sauf ressource partagée, ci-dessus), un agent par groupe d'éléments de l'inventaire si l'inventaire est grand.
- **P5** a besoin des sorties de P1 à P3 et des constats de P6 : il part **dès qu'ils sont arrivés**, sans attendre la fin de P4. **Un PO par tranche de l'inventaire seulement si l'inventaire dépasse environ 30 éléments** (un PO pour les critères, un par tranche, en parallèle) ; sinon un seul PO. La livraison attend toutes les portes.
- Si une porte lancée en parallèle échoue et qu'une correction change le code, les portes concernées sont relancées après la correction (règle « après la dernière modification » inchangée).

## 4. Arrière-plan et attentes
- Agents et commandes longues sont lancés **en arrière-plan** (`run_in_background: true`) : l'advisor est relancé à leur fin, sans les interroger.
- **Attente de CI, de déploiement ou de serveur** : jamais de `sleep` au premier plan, jamais d'interrogation répétée à la main. GitHub : `subscribe_pr_activity` si l'outil existe. Sinon (GitLab, autre CI, serveur local) : `Monitor` (`ToolSearch select:Monitor`) avec une boucle `until` qui interroge toutes les 60 s au moins, s'arrête sur tout état terminal (success, failed, canceled, skipped, manual) et a un délai maximal explicite. À défaut de `Monitor`, la même boucle en Bash `run_in_background` avec un `timeout`. Le `sleep` n'est permis qu'à l'intérieur de cette boucle d'arrière-plan (et pour la courte attente des développeurs sur `index.lock`). Pendant ce temps l'advisor prépare le lot suivant ou termine son tour ; à la notification, il lit l'état réel. L'interdiction du `sleep` vise la conversation de l'advisor.
- Modèles rapides pour le mécanique : `haiku`, effort `low` (tests, lint, build, exploration, comptages, captures « avant », contrôles de signatures et de Markdown). Les décisions (OK ou KO d'une porte) restent à l'advisor.

## 5. Préparer le suivant pendant la vérification
Pendant la vérification du lot en cours, l'advisor prépare le lot suivant : briefs développeurs (parties, fichiers, invariants copiés, objectifs de réduction), exploration des candidats à la réduction, mise à jour du fichier d'état, brouillon du compte rendu (sections déjà connues). Il ne **lance pas** les développeurs d'un lot qui dépend du lot en cours : ils démarrent après sa vérification, sur l'arbre intégré, avec le SHA de base noté (un lot sans dépendance est une partie du lot en cours, pas un lot suivant). Les briefs préparés d'avance sont **relus avant le lancement** si la vérification a changé le plan (correction, fichier ajouté, invariant reformulé, partie annulée).

## 6. Règle de fusion des lots (aucun plafond de lots)
- Par défaut : **un seul lot de fonctionnalité** avec toutes les parties indépendantes, **suivi du lot de réduction** (facultatif, ci-dessous). Un lot de fonctionnalité de plus seulement pour une dépendance réelle (une partie exige le résultat vérifié d'une autre).
- Le seul plafond est celui des **tours de vérification** (5). Au plan : k lots de fonctionnalité + 1 lot de réduction + 1 tour de marge pour les corrections, soit `k + 2 ≤ tours restants` (donc `k ≤ tours restants − 2`) ; sans réduction : `k + 1 ≤ tours restants`. La vérification du dernier lot est la passe finale.
- Si ce n'est pas tenu : fusionne d'abord les lots de fonctionnalité en un seul. Lots **dépendants** : ils se fusionnent en **vagues séquentielles** dans un seul lot (la vague A est intégrée, puis la vague B ; **une seule** vérification pour A puis B, sans vérification intermédiaire ; le SHA de HEAD est noté avant chaque vague pour l'attribution). Ce n'est jamais un motif de sortie NON VERT. S'il reste moins de 3 tours de vérification, pas de réduction.
- En cours de route (dont une nouvelle demande de l'utilisateur) : si `tours restants < lots restants + 1`, la réduction non encore lancée est abandonnée en premier, puis les lots de fonctionnalité restants sont fusionnés comme ci-dessus.
- **Le lot de réduction est facultatif et sacrifiable** : il ne doit jamais faire échouer une fonctionnalité verte.
  - Il ne démarre que s'il reste **au moins 2 tours de vérification non utilisés** au moment de son lancement (sa vérification, plus un tour pour le corriger ou l'annuler). Sinon : « réduction non faite : budget de tours » dans le compte rendu, **sans rendre le statut NON VERT**.
  - S'il casse quelque chose : une correction seulement s'il reste au moins 2 tours après ce tour ; sinon on l'**annule** (`git revert` de ses seuls commits signés, nouveau commit signé, sans réécriture d'historique), la passe finale est relancée et on livre la fonctionnalité verte avec « réduction annulée : <raison> ». Les commits de réduction sont donc séparés des commits de filet de tests et de correction de bug.
