---
name: plan-puis-critique
description: "Pour une modification de code importante (ou tout plan écrit : brief, projet de cours, plan business) : cartographier le code touché, rédiger un plan, le faire critiquer par 2 ou 3 sous-agents sans contexte, attendre l'accord de Maxime avant de coder, puis résumer les changements fichier par fichier. À lancer à la main avec /plan-puis-critique <tâche>, pas pour les petites retouches."
disable-model-invocation: true
---

# Plan puis critique

Méthode tirée de vidéos enregistrées par Maxime (« Elephant Goldfish Model » de @nick_saraev, carte d'architecture de @constructionbearai, revue des changements de @motionreel.dev). Écrite à la main, sans plugin tiers.

La tâche à faire est dans les arguments : `$ARGUMENTS`. S'ils sont vides, demander la tâche avant de commencer (en proposant la variante « audit »). Si l'argument est `audit` (variante sans tâche), ne rien modifier et ne rien planifier : parcourir tout le dépôt en lecture seule, présenter les zones emmêlées avec un schéma avant/après (ce qui est lié à quoi, ce qui devrait l'être), puis poser les questions avant toute modification ; la suite se lance ensuite comme une tâche ordinaire. Si l'argument est un plan déjà écrit (fichier ou texte), partir de l'étape 3.

## Étapes

1. **Carte du terrain (lecture seule).** Lire le code concerné par la tâche. Produire une carte courte : fichiers touchés, rôle de chacun en une ligne, flux concernés (qui appelle quoi), et ce qui pourrait casser ailleurs. Ne rien modifier.

2. **Plan.** Rédiger le plan : changements fichier par fichier, ordre, tests ou vérifications prévus, hypothèses faites. L'écrire dans un fichier temporaire du dossier scratchpad (ou à défaut le garder dans la conversation) pour pouvoir le transmettre tel quel.

3. **Critique par des regards neufs.** Lancer 2 sous-agents (3 si le changement touche plus de 5 fichiers ou une partie sensible : authentification, paiement, données, sécurité), en parallèle, dans un seul message.
   - Chacun reçoit uniquement : la tâche, le plan, la liste des fichiers à lire. Pas l'historique de la conversation, pas mon avis sur le plan.
   - Angles différents, un par agent :
     - A : angles morts et cas limites (entrées vides, erreurs, concurrence, compatibilité) ;
     - B : ce qui casse ailleurs (appelants, tests existants, données déjà stockées, configuration) ;
     - C (si lancé) : sécurité et secrets.
   - Consigne commune : lire le code, ne rien modifier, rendre une liste courte de problèmes concrets, chacun avec le fichier et la ligne, et dire « rien à signaler » si c'est le cas. Chaque agent termine par la partie la plus faible du plan et ce qui casserait en premier ; l'angle A relève aussi les hypothèses du plan que personne n'a vérifiées.

4. **Plan corrigé et accord.** Trier les retours : retenus (avec la correction apportée au plan) et écartés (avec la raison en une ligne). Présenter le plan corrigé à Maxime et **attendre son accord explicite avant d'écrire du code**. S'il demande des changements, revenir à l'étape 2 sans relancer la critique sauf s'il le demande.

5. **Exécution.** Appliquer le plan validé. Si un écart au plan devient nécessaire, s'arrêter et le signaler avant de continuer.

6. **Résumé des changements.** Finir par :
   - un tableau fichier par fichier : ce qui a changé, pourquoi ;
   - les points qui méritent l'attention de Maxime (comportement modifié, risque, choix fait à sa place) ;
   - ce qui a été vérifié (tests lancés et résultats) et ce qui ne l'a pas été.

Contexte des sous-agents critiques : seulement le plan et la carte, pas le reste de la conversation (méthode par couches : `${CLAUDE_SKILL_DIR}/../dev/references/contexte.md`).

## Pièges

- Coût : 2 à 3 agents de plus par tâche. Réserver aux changements importants.
- Ne pas transmettre aux sous-agents ma propre conclusion sur le plan : ils doivent le juger à froid.
- Un sous-agent qui « confirme » le plan sans citer de fichier n'apporte rien : le noter comme tel.
- Les retours des sous-agents sont des avis, pas des ordres : vérifier dans le code avant de corriger le plan.
- Ne jamais coder avant l'accord de l'étape 4, même si le plan semble évident.

## Sources
- @nick_saraev, « Elephant Goldfish Model » : `Documents\claude\veille-reels\transcripts\instagram_DfbwmLmv8_z.md`
- @constructionbearai, carte d'architecture : `transcripts\instagram_DYP-TkppmPM.md` (même dossier)
- @motionreel.dev, revue des changements (Visual Explainer) : `transcripts\instagram_Dfln8JRFbBE.md` (même dossier)
- Veille de décembre 2026 : « partie la plus faible du plan » (sheni `DfF-6RlxvZH`) et variante « audit » (chrome `DfuzRILxQoB`, principe seulement : le paquet tiers n'est pas utilisé).

## À vérifier
- L'« Elephant Goldfish Model » est présenté comme « open source par Google » : affirmation non vérifiée ; ce skill n'utilise aucun plugin, seulement le principe.
- Coût réel en tokens d'une passe complète : à mesurer au premier essai.
