# Invariants, réduction du code et test par bug

Trois consignes permanentes de l'utilisateur, appliquées à **chaque** `/dev`. Elles ne remplacent aucune porte : elles ajoutent des objectifs aux lots et des contrôles à P4. Les chemins vers les autres fichiers du skill sont relatifs au dossier du skill (`skills/dev/`).

**Zone** = le code touché par la demande **et ses dépendances directes** (ce qu'il appelle et ce qui l'appelle). L'advisor la liste en phase 0 puis la complète au plan technique.

## 1. Inventaire des invariants implicites

### Au début (phase 0, complété au plan technique)
- Un sous-agent **`Explore`** (`opus`, `medium`, lecture seule par construction) dresse l'inventaire des **invariants implicites** de la zone : formats de données, préconditions, unicité, ordres, bornes, idempotence, relations entre champs, états impossibles, conventions d'API, règles que le code suppose sans les écrire. Il est lancé en parallèle du cadrage du PO et de l'état initial ; zone vaste : un agent par sous-zone, dans le même message.
- Un invariant est **implicite** s'il n'est garanti ni par un type, ni par une validation, ni par un test existant. Chaque entrée cite sa source (fichier:ligne, commentaire, donnée) : un invariant sans source est écarté.
- L'agent **rend la liste** ; l'advisor l'écrit avec Write dans `.dev-team/invariants.md` (modèle `templates/invariants.md`). Le dossier `.dev-team/` est déjà exclu comme le fichier d'état : rien à ajouter, jamais commité. L'advisor est seul à l'écrire (les développeurs rendent leurs constats, il met les statuts à jour après chaque vérification de lot).
- Si le plan technique touche une zone nouvelle, un second passage limité à cette zone complète le fichier.
- Pour chaque invariant : **énoncé**, **où**, **statut** (`à prouver`, `prouvé`, `contre-exemple`, `reformulé`).

### Par zone (dans chaque lot qui touche la zone, réduction comprise)
- Le brief copie les invariants de la zone de la partie (le fichier `.dev-team/invariants.md` n'est pas dans un worktree).
- Chaque invariant `à prouver` est **prouvé** par un test : test de propriété si le dépôt a l'outil (Hypothesis, fast-check, proptest, QuickCheck, jqwik…), sinon tests d'exemples couvrant les bords (vide, un, plusieurs, borne, borne + 1, valeur invalide) ; s'il n'est pas testable, assertion dans le code **plus** raisonnement écrit (dans la sortie du développeur et dans la preuve du fichier).
- Ou il est **contredit** par un **contre-exemple concret** (entrée → résultat obtenu, résultat attendu). Un contre-exemple est un bug : correction **et** test de non-régression (§ 3) ; ou, si le comportement est voulu, l'invariant est **reformulé** et noté (nouvel énoncé, raison).
- Un test d'invariant porte l'identifiant dans son nom (ex. `test_inv_03_total_jamais_negatif`). Il reste dans le dépôt (anti-triche : on ne le supprime ni ne l'affaiblit).
- Un invariant déjà `prouvé` n'est pas reprouvé : ses tests tournent en P1. Si un lot change le code qui le garantit, le lot le confirme ou le reformule.
- Les invariants sont aussi le **filet du lot de réduction** (§ 2).

## 2. Lot de réduction
À chaque `/dev`, un lot de **réduction** sur la zone : objectif **−50 % de lignes** de code de production de la zone (code mort, doublons, abstractions inutiles, sur-ingénierie, configuration superflue), **comportement strictement identique**.

- **Filet d'abord** : une partie de réduction ne démarre que lorsque les tests existants de sa zone sont verts (état initial) **et** que ses invariants sont `prouvés` ou `reformulés`. Sinon, le développeur écrit d'abord ces tests (verts sur le code non réduit), les commite, puis réduit. Une partie de réduction sur des fichiers que le lot de fonctionnalité modifie va dans le lot suivant ; sur des fichiers disjoints, elle part dans le même message que les parties de fonctionnalité.
- **Petits pas** : une suppression à la fois, tests de la zone relancés (ciblés) après chacune. Un symbole exporté n'est supprimé que s'il n'a aucun usage dans le dépôt (`grep` du nom, des appels dynamiques, de la configuration, de la documentation d'API publique).
- **Interdits** : réduire au prix de la lisibilité (pas de golf, pas de code compressé), de la sécurité (validations, contrôles d'accès, gestion d'erreur utile) ou des tests. **Supprimer un test reste soumis à l'anti-triche** : le nombre de tests ne baisse pas (comparé à l'état initial), sauf test dont le code est supprimé avec sa fonctionnalité (critère d'acceptation, justifié dans la section « Tests et outillage… »).
- **−50 % impossible sans risque** : le développeur fait le **maximum sûr** et explique pourquoi, fichier par fichier, dans sa sortie ; le compte rendu le reprend.
- **Mesure** : lignes avant/après par fichier. Avant le lot de réduction, l'advisor note le SHA littéral. Par fichier : `git show <sha>:<fichier> | wc -l` (avant) et `wc -l <fichier>` (après) ; pour la zone entière : `git diff --shortstat <base>..HEAD -- <zone>`. Tests, documentation et code ajouté par la fonctionnalité sont comptés **à part** (le −50 % vise le code de production existant de la zone).
- C'est un lot comme un autre : briefs (`templates/brief-developpeur.md`, type « réduction »), signature `dev-team/developpeur-L<lot>-<partie>`, vérification par lot. P4 y ajoute un relecteur `opus` indépendant (comportement identique, lisibilité, sécurité) en parallèle des autres relecteurs.

## 3. Un test par bug
Tout bug corrigé pendant `/dev` donne un **test de non-régression dédié**, nommé d'après le bug (ex. `test_bug_panier_vide_total_nul`). Sont des bugs : ceux trouvés en revue (P4), en recette (P5), en vérification réelle (P6), par un contre-exemple d'invariant, ou signalés par l'utilisateur.

1. Le test **reproduit le bug** : il **échoue sans la correction**. Le développeur écrit le test, le lance (rouge, sortie brute), corrige, relance (vert, sortie brute). Les deux lancements sont autorisés en plus de sa vérification ciblée. Si le rouge est impossible (bug visuel, d'infrastructure ou de donnée), il l'explique et fournit le contrôle le plus proche (test d'intégration, vérification DOM par script, script reproductible).
2. Un échec de P1 dû à une régression déjà couverte par un test existant (rouge avant la correction) n'exige pas de nouveau test : ce test est cité dans la liste.
3. L'advisor décrit chaque bug dans le brief de correction (symptôme, reproduction, source : revue, recette, P6, invariant, utilisateur) et y demande le test.
4. **Dépôt sans framework de test** : détecté en phase 0, signalé en phase 1 avec la proposition d'ajouter un framework **minimal** (choix pré-autorisé, listé dans les actions à pré-autoriser). Accepté : une partie « socle de test » (un développeur) est la première du lot 1, commitée avant les autres parties qui s'en servent ; l'ajout est listé dans « Tests et outillage de vérification modifiés » (c'est un ajout, pas un affaiblissement). Refusé ou impossible : un **script de vérification reproductible** par bug (code de sortie non nul sans la correction), rangé dans le dépôt.
5. **P4** contrôle chaque bug de la liste : test dédié présent, nommé d'après le bug, preuve rouge avant / vert après (ou explication acceptée). Un bug sans test est un KO.
6. Le compte rendu liste bug → test (section « Bugs → tests »), le fichier d'état la tient à jour au fil des corrections.
