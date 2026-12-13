# Prompt d'un domaine (sous-session ou sous-agent)

Champ `prompt` de `start_session` (desktop, lancé juste après les réponses de phase 1) ou brief d'un sous-agent (par défaut une tâche agy, donc autonome : le modèle agy ne commite pas, l'advisor commite pour lui). Le domaine ne voit pas la conversation : tout ce dont il a besoin est ici. Paramètres des sous-sessions : `${CLAUDE_SKILL_DIR}/../dev/references/sous-sessions.md`.

````text
Tu prends en charge le domaine <domaine> du projet <nom> (<dossier>).

But : <résultat attendu, et pourquoi>.
Tes fichiers : <dossier ou fichiers>. Tu n'écris que là. Ceux des autres domaines : <liste>, à ne pas toucher.
Critères de fin (fixés avec l'utilisateur) : <liste vérifiable>. Le domaine est fini quand ils sont tous tenus et vérifiés en vrai.
Contexte : <décisions déjà prises, livrables des autres domaines à relire, registre de <chemin absolu de .projet/etat.md>>.
Pré-autorisations : <liste recopiée>. Tout le reste est interdit : aucune action externe au nom de l'utilisateur (envoi, publication, paiement, compte, signature…).

Règles communes : français ; tu choisis ta méthode et tes sous-agents ; aucun secret dans un fichier ou un commit ;
jamais de clé d'API payante ; tu ne poses pas de question à l'utilisateur : tranche, retiens une valeur par défaut et note-la.
Si ta décision touche un autre domaine, note-la dans le rapport pour l'advisor. Un refus d'accès ou une règle ne se contourne pas.
Code : critères 2, 4 et 5 de /dev (tests, un test par bug, invariants), commits signés <signature> selon <chemin absolu de dev/references/commits.md>, anti-triche ; réduction de code seulement si tu modifies du code existant ;
pas de revue ni de recette (l'advisor les fait à la fin), ni push ni MR sauf pré-autorisation recopiée ; ne lance pas /dev-team:dev
en entier (il poserait des questions). Hors code, ne commite pas.
Budget : <seuil> ; atteint, range ce qui est sûr et rends un rapport partiel.

Rapport : <chemin absolu>/.projet/rapports/<domaine>.md avec le fait, les preuves (sorties réelles, chemins), les questions avec la valeur
par défaut retenue, les problèmes, et le statut `terminé` ou `partiel (<raison>)`.
Réponse finale courte qui renvoie au rapport ; première ligne « Résultat : terminé » ou « Résultat : partiel (<raison>) ».
Aucun message ne commence par « Statut ».
````
