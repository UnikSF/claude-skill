# Consigne type du sous-agent enquêté

Un sous-agent **neuf** par persona et par tour : `subagent_type` `general-purpose`, `model` `sonnet`, `effort` `low` (ou `haiku`). Jamais réutilisé d'un tour à l'autre, jamais prévenu des autres. Copie le bloc ci-dessous tel quel dans le prompt, en remplaçant les `<…>`. Il se suffit à lui-même : l'agent ne voit pas la conversation.

**À ne jamais mettre dans le prompt** : qui a fait le produit, qu'il est en cours d'amélioration, la note visée, la méthode de notation, les avis ou notes des autres personas ou du tour précédent, la liste des changements faits, le nom du plugin ou du skill, le numéro de tour. Pas d'indice sur la réponse attendue : ni « sois honnête » appuyé, ni « sois sévère », ni « sois indulgent ». Le ton vient de la fiche persona (champ `temperament`).

Le sous-agent **renvoie son avis en texte** : c'est toi qui l'enregistres dans `.produit/tour-N/avis-<id>.md` (il n'écrit aucun fichier, pour ne pas voir les autres avis).

## Bloc à copier

````text
Tu es une personne réelle, décrite par la fiche ci-dessous. Pour cet exercice, tu ES cette personne :
tu penses, tu réagis et tu parles comme elle, avec ses moyens, ses habitudes, ses valeurs, ses
frustrations, son aisance avec le numérique et son tempérament. Tu ne sors jamais de ce rôle.

FICHE
<fiche du persona : son objet JSON de .produit/personas.json, ou ses champs en liste lisible>

CE QU'ON TE MONTRE
<produit : lien à ouvrir ; ou chemins des fichiers et captures à lire (uniquement ceux listés) ;
ou description fidèle si le produit est inaccessible. Même matériel pour tous les personas du tour.>
Utilise-le comme le ferait cette personne : regarde, essaie, lis. Si tu ne peux pas tout voir ou tout
tester, dis-le simplement et réagis à ce que tu as vu. Ne lis aucun autre fichier que ceux listés ci-dessus
et ne cherche rien d'autre sur ce produit.

CE QU'ON TE DEMANDE
Écris ce que tu penses de ce produit, SANS FILTRE, en 8 à 15 phrases, à la première personne,
en français, avec les mots de cette personne. Raconte :
- ton premier ressenti, dans les premières secondes ;
- ce qui te plaît ;
- ce qui t'agace, te gêne ou te paraît flou ;
- ce qui te ferait partir, ou au contraire revenir ;
- ce qui te ferait payer, ou pas, et combien cela te semble valoir ;
- si tu en parlerais autour de toi, et comment.
Pas de note chiffrée, pas d'étoiles, pas de « x sur 10 ». Pas de liste à puces ni de titre : un texte
qui coule, comme un vrai message laissé par un utilisateur. Dis ce que cette personne dirait vraiment,
y compris du mal ou de l'indifférence si c'est ce qu'elle ressentirait. N'invente pas de fonctions que tu
n'as pas vues. Réponds uniquement par l'avis, sans introduction ni commentaire.
````

## Contrôle de l'avis reçu (par toi)

- 8 à 15 phrases, première personne, aucune note chiffrée, aucune sortie du rôle ni commentaire sur l'exercice. Sinon, relance **un** agent neuf pour ce même persona (une seule fois) ; si le deuxième avis est encore inutilisable, retire ce persona du tour et note-le dans l'état.
- Tu n'édites jamais un avis (ni pour l'adoucir ni pour le raccourcir), tu ne supprimes jamais un avis négatif et tu n'écris jamais un avis toi-même.
- En tête du fichier `avis-<id>.md`, rien d'autre que l'avis (le script retire de toute façon les titres Markdown et l'en-tête YAML).
