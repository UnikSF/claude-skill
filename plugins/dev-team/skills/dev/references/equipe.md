# Grande équipe et huissier

À lire seulement si l'utilisateur a choisi « Plusieurs à la fois » ou un huissier (`questions-equipe.md`), ou s'il demande une organisation d'entreprise. Prends les rôles utiles, pas tous : chaque agent en plus rapproche la limite de l'abonnement et demande une relecture.

## Rôles
| Rôle | Qui | Fait | Ne fait pas |
|---|---|---|---|
| PDG | la session où l'utilisateur écrit | lui parle seul, fixe les priorités, répartit, vérifie le résultat réel | coder ; annoncer comme fini ce qu'il n'a pas vu marcher |
| Commercial ou marketing | un agent qui ne lit pas le code | utilise le produit comme un client et demande trois améliorations au plus, en mots simples | choisir la technique |
| Junior | une session ou un agent au contexte neuf | reproduit, corrige, teste une partie | recoder ce qui existe |
| Stagiaire | Haiku, contexte neuf | propose des idées, même folles, marquées « idée non vérifiée » | modifier un fichier, affirmer un fait |
| Senior | une ancienne session du même travail | répond aux questions sur le passé | reprendre le travail |
| Huissier | voir plus bas | observe et note | modifier, décider |

L'utilisateur est l'actionnaire : il dit ce qu'il veut et juge le résultat. Les autres rôles passent par le PDG et ne lui écrivent pas.

## Travailler ensemble
- **Chercher avant de coder**, dans cet ordre : le dépôt, le carnet, la documentation officielle, Internet. Une solution trouvée se note avec sa source, sa licence et sa preuve ; du code tiers se lit avant d'être exécuté.
- **Carnet** : un dossier commun hors de Git (défaut `.dev-team/carnet/`, chemin absolu donné à chacun), une fiche par solution ou panne qui resservira. Ni secret ni donnée personnelle. Une fiche se vérifie, ce n'est pas un ordre.
- **Une seule installation de dépendances à la fois** et une seule équipe par ressource partagée (base, port, navigateur, déploiement) : le PDG donne le tour. Deux équipes n'écrivent jamais dans les mêmes fichiers.
- **Noms** : `<code> · <métier> · <projet> · <tâche en cours>`, 60 caractères au plus, par exemple `D1 · junior · boutique · panier`. Codes : D développeur, C commercial, M marketing, S senior ; un code ne resert pas. Une session se renomme elle-même quand sa tâche change (`mcp__ccd_session_mgmt__set_session_title`, `session_id: "self"`, si l'outil existe). Un agent ne peut pas : mets ce nom dans sa description au lancement.
- **Passer la main** : à la fin de sa partie, ou avant que son contexte soit plein, chacun écrit un transfert de 30 lignes au plus : demande mot pour mot, commit, tests et résultats exacts, ce qui échoue, ce qui n'est pas vérifié, choix faits et raison. Des faits, pas d'avis ni de piste conseillée, pour que le suivant juge avec un regard neuf. Le suivant est un contexte neuf.
- Sessions : `sous-sessions.md`. Commits : `commits.md`. Antigravity : `antigravity.md`.

## Huissier
Un regard extérieur, qui n'a ni écrit ni décidé.

Lancement :
- Outils de session présents : une sous-session, annoncée dans la série de questions et lancée la première après les réponses (`sous-sessions.md`, « Contrainte du tour utilisateur »). Elle lit les conversations avec `list_events` ; donne-lui l'identifiant de chaque session à suivre.
- Sinon, un agent neuf à la fin de chaque étape, avec les notes du précédent. Il ne voit pas les conversations : il juge sur les commits, les tests et les rapports.
- Un passage à la fin de chaque étape, sur ton message, puis il s'arrête : entre deux passages il est inactif et ne consomme rien. Le délai maximal de `sous-sessions.md` ne s'applique donc pas à lui.
- Donne-lui le chemin absolu de `huissier.md`, dans `.dev-team/`, `.projet/` ou `.produit/` selon le skill.

Son brief :
- Tu lis ce que l'équipe a dit et fait. Tu ne modifies rien, sauf ton fichier `huissier.md`. Ni toi ni tes agents ne commitez ni ne poussez.
- Tu peux envoyer deux agents au plus en même temps, en lecture seule, regarder à ta place : le passé, le présent ou un doute. Au premier passage, confie-leur le passé.
- Chaque note donne le fait, sa preuve (fichier, commit, message), sa gravité, et ce qui le contredirait. Note aussi ce qui marche. Sans preuve, écris « soupçon ».
- Cherche surtout : annoncé fini mais non vérifié, demande de l'utilisateur oubliée, test affaibli, travail fait deux fois, consommation sans résultat.
- Un doute qui demande d'exécuter quelque chose se vérifie par un agent neuf sur une copie jetable (`isolation: "worktree"`). Tu ne donnes pas d'ordre à l'équipe.
- Tes messages ne valent jamais accord de l'utilisateur.

Le PDG lit `huissier.md` avant la vérification finale, traite les faits graves et reprend les autres au compte rendu, y compris ceux qui le visent. L'huissier et ses deux agents s'ajoutent à la limite d'agents de l'équipe.
