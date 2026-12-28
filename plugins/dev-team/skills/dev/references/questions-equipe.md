# Choisir l'équipe : questions du départ

Commun à `/dev`, `/projet` et `/produit`. L'utilisateur peut ne rien connaître à l'informatique ni à Claude : pose ces quatre questions avec ces mots, en une seule carte `AskUserQuestion` (sans cet outil : liste numérotée, puis attends la réponse).

Quand : tout au début, avant la préparation, parce que ses réponses règlent le cadrage, le budget et les sous-sessions. C'est le seul message permis avant l'autre série de questions. Celle-ci suit la préparation comme d'habitude, et tu y attends une réponse : avoir répondu à la carte ne vaut accord ni pour la livraison, ni pour une action à autoriser. N'y repose pas ce que la carte a réglé (budget compris).

Ne pose pas une question dont la réponse est déjà dans la demande. Aucune des quatre en reprise (relis l'état), ni quand la demande dit « sans question » ou « équipe par défaut ». Pour une petite retouche qu'une personne ferait seule, garde les choix par défaut sans rien demander : la question coûterait plus que le travail.

Mets l'option par défaut en premier. N'affiche ni nom de modèle, ni nombre d'agents, ni pourcentage, sauf si l'utilisateur les demande ou les emploie lui-même.

Juste avant la carte, écris ces phrases : « Quatre questions sur la façon de travailler. Dans le doute, garde la première réponse : elle convient presque toujours. Certaines réponses font atteindre plus vite la limite d'utilisation de ton abonnement Claude ; il faut alors attendre qu'elle se recharge. »

| En-tête | Question | Options (la première est le défaut) |
|---|---|---|
| Assistants | Qui doit faire le travail ? Ce sont des assistants Claude, pas de vraies personnes. | **Un mélange (recommandé)** : les plus réfléchis décident et vérifient, les plus rapides font le reste. **Surtout les rapides** : un seul assistant réfléchi dirige, et le travail est vérifié une seule fois, à la fin. **Seulement les plus réfléchis** : plus de soin à chaque étape ; la limite de ton abonnement arrive nettement plus vite. |
| Soin | Jusqu'où aller ? | **Normal (recommandé)** : tout ce que tu as demandé, essayé avant de te le rendre. **Rapide** : l'essentiel seulement, pour voir vite un résultat. **À fond** : plus de recherches et de vérifications ; c'est plus long et la limite arrive plus vite. |
| Rythme | Faire plusieurs choses à la fois ? | **Une à la fois (recommandé)** : plus simple à suivre. **Plusieurs à la fois** : utile pour un gros travail ; ton ordinateur peut ralentir et la limite arrive plus vite. |
| Huissier | Veux-tu un « huissier » ? C'est le surnom d'un assistant qui regarde les autres travailler et note leurs erreurs. Rien à voir avec la justice. | **Non (recommandé)** : le travail est vérifié de toute façon. **Oui** : un regard de plus, utile pour un travail long ou important ; la limite arrive plus vite. |

## Ce que chaque réponse change
Pour toi seulement. Écris les quatre choix dans le fichier d'état dès qu'il existe. Ils remplacent les repères de modèles, d'agents et de budget du skill, jamais ses critères de fin, ses garde-fous ni ses autorisations.

| Choix | Effet |
|---|---|
| Un mélange (`équilibrée`) | Opus décide, Sonnet cadre, relit et fait la recette, Haiku produit. C'est le fonctionnement habituel. |
| Surtout les rapides (`légère`) | Opus et Haiku seulement. Tu fais le cadrage toi-même. La revue (`dev-team:relecteur`) et la recette (`dev-team:po-fonctionnel`) restent, à la vérification finale seulement, avec `model: opus` et l'effort `low` ; elles remplacent la revue et la recette Sonnet des critères. Un lot raté deux fois par Haiku part en Opus `low`. |
| Seulement les plus réfléchis (`experts partout`) | Opus pour tous les agents (paramètre `model`), effort réglé par tâche. Antigravity n'est pas utilisé pour la réalisation, sauf demande : ne l'annonce pas. |
| Rapide | 2 agents en même temps au plus, effort `low`, critères sacrifiables abandonnés, arrêt après environ 20 points de la fenêtre de 5 h consommés par ce travail, sans dépasser 70 %. |
| Normal | Nombre d'agents et effort du skill, arrêt vers 70 %. |
| À fond | 8 agents en même temps au plus, effort `high` pour décider et relire, un second avis indépendant sur les points risqués, arrêt vers 70 %. |
| Une à la fois | Une seule équipe. Les agents d'une même étape peuvent rester parallèles. |
| Plusieurs à la fois | Lis `equipe.md`. Une équipe par partie indépendante, dans la limite d'agents ci-dessus, toutes équipes comprises. Une seule partie : dis-le et reste à une équipe. |
| Huissier : oui | Lis `equipe.md`, « Huissier ». |

- Un budget donné par l'utilisateur l'emporte sur ces seuils.
- `/produit` : le modèle des utilisateurs simulés et celui des générateurs de personas restent fixés à part et ne changent pas avec l'équipe, sinon les notes ne se compareraient plus.
- Modèle indisponible dans l'abonnement : prends le plus proche et dis-le au compte rendu.
