# Checklist d'un tour de vérification

À dérouler à **chaque tour**, après la dernière modification du code. Toutes les portes sont relancées, pas seulement celle qui a échoué au tour précédent.

## Avant de commencer
- [ ] Numéro du tour noté (n/5).
- [ ] État initial (phase 0) sous les yeux : commandes de vérification et échecs préexistants.
- [ ] Les lots parallèles en worktree sont intégrés ; si oui, ce tour est un tour complet.

## Portes
- [ ] **P1 — Tests** : suite complète lancée (pas seulement les nouveaux tests). Nouveaux tests verts. Aucun échec absent de l'état initial.
- [ ] **P2 — Lint / typage** : lancé sur tout le périmètre habituel du dépôt. Aucune nouvelle erreur par rapport à l'état initial.
- [ ] **P3 — Build** : lancé et terminé sans erreur.
- [ ] **P4 — Revue technique** : diff relu en entier (correction, sécurité, cohérence avec le plan). Relecteur `opus` indépendant si le changement est risqué.
- [ ] **P5 — Recette PO** : critères d'acceptation passés un par un, avec les sorties de P1 à P3 fournies au PO. Un critère à vérification « test automatique » ou « commande » ne peut pas être « Non vérifiable ». Peut être sautée si le comportement n'a pas changé depuis la dernière recette OK ; **obligatoire dans tout tour qui conclut VERT et dans le tour de sortie NON VERT**.

Une porte sans outil dans le dépôt est notée **N/A**, jamais « OK ».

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
- **Seule exception** : un test supprimé ou modifié parce qu'un critère d'acceptation l'exige (fonctionnalité supprimée, comportement volontairement changé). La justification est vérifiée en P4 et listée dans la section « Tests modifiés ou supprimés » du compte rendu.

## Comparaison à l'état initial
- [ ] Chaque échec observé est classé : **nouveau** (régression à corriger) ou **préexistant** (déjà présent à l'état initial, à lister dans le compte rendu).
- [ ] Un échec préexistant qui change de message ou de portée est traité comme nouveau jusqu'à preuve du contraire.

## Instabilité
- [ ] Un test qui échoue de façon douteuse est relancé **une seule fois** pour confirmer.
- [ ] Si le résultat diffère entre les deux lancements, l'instabilité est classée :
  - **préexistante ou sans lien avec le diff** : signalée dans la section « Tests instables » du compte rendu (nom du test, deux résultats), elle ne bloque pas le VERT ;
  - **introduite par le diff** : KO, à corriger.
- [ ] Une instabilité n'est jamais masquée.

## Verdict du tour
- [ ] **VERT** : toutes les portes applicables OK, aucune nouvelle régression, nouveaux tests verts.
- [ ] Sinon : un brief de correction par échec, puis tour suivant.
- [ ] Échec identique aux tours n et n+1 : tour n+2 avec le développeur en effort `high` ; s'il persiste, tour n+3 avec le développeur en modèle `opus` (ou diagnostic d'un relecteur `opus`) ; s'il persiste encore, sortie en NON VERT.
- [ ] Tour 5 atteint sans VERT : sortie de boucle en NON VERT (P5 passée dans ce tour).
