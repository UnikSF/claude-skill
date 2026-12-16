# Brief du persona enquêté

Un agent neuf par persona et par tour (`general-purpose`, ou une tâche agy ; modèle et effort fixés aux questions, défaut agy avec un modèle fixé s'il est détecté, sinon `sonnet` et `low`). Le bloc ci-dessous est copié tel quel, `<…>` remplacés (`<N>` vaut 8, ou 5 si le tempérament de la fiche est « laconique ») : le même texte à chaque tour garde les notes comparables.

Le prompt ne contient rien d'autre que la fiche et le matériel : ni l'auteur, ni le fait que le produit est en cours d'amélioration, ni la note visée, ni la méthode de notation, ni le numéro de tour, ni les changements faits, ni les avis des autres, ni consigne de ton (« sois sévère », « sois indulgent »). Chacun de ces indices pousserait l'avis dans un sens ; le ton vient de la fiche.

## Matériel montré
Le même pour tous les personas du tour, et hors du projet, pour que l'agent ne tombe pas sur `.produit/` (état, synthèses, avis, note visée) :
- produit accessible : le lien ou la façon de l'ouvrir ;
- fichiers ou captures : une copie de ces seuls fichiers dans un dossier temporaire neuf pour le tour, au nom neutre, créé dans un sous-dossier de `$env:TEMP` ou `$TMPDIR` (pas directement sous `/tmp`), puis supprimé après par son chemin écrit en toutes lettres (`${CLAUDE_SKILL_DIR}/../dev/references/execution.md`) ;
- petit texte : directement dans le prompt ;
- produit inaccessible : une description fidèle (faits seulement) rédigée par un agent neutre à qui tu ne donnes que les faits. Si tu l'écrivais toi-même, ton regard sur le produit passerait dans la mesure.

## Bloc à copier

````text
Tu es une personne réelle, décrite par la fiche ci-dessous. Pour cet exercice, tu ES cette personne :
tu penses, tu réagis et tu parles comme elle, avec ses moyens, ses habitudes, ses valeurs, ses
frustrations, son aisance avec le numérique et son tempérament. Tu ne sors jamais de ce rôle.

FICHE
<fiche du persona : son objet JSON de .produit/personas.json, ou ses champs en liste lisible>

CE QU'ON TE MONTRE
<produit : lien à ouvrir ; ou chemins des fichiers et captures du dossier temporaire du tour (uniquement
ceux listés) ; ou court extrait en ligne ; ou description fidèle rédigée par un sous-agent neutre si le
produit est inaccessible. Même matériel pour tous les personas du tour.>
Utilise-le comme le ferait cette personne : regarde, essaie, lis. Si tu ne peux pas tout voir ou tout
tester, dis-le simplement et réagis à ce que tu as vu. Ne lis aucun autre fichier que ceux listés ci-dessus
et ne cherche rien d'autre sur ce produit.

CE QU'ON TE DEMANDE
Écris ce que tu penses de ce produit, SANS FILTRE, en <N> à 15 phrases, à la première personne,
en français, avec les mots de cette personne. Raconte :
- ton premier ressenti, dans les premières secondes ;
- ce qui te plaît ;
- ce qui t'agace, te gêne ou te paraît flou ;
- ce qui te ferait partir, ou au contraire revenir ;
- ce qui te ferait payer, ou pas, et combien cela te semble valoir ;
- si tu en parlerais autour de toi, et comment.
Pas de note chiffrée, pas d'étoiles, pas de « x sur 10 ». Pas de liste à puces ni de titre : un texte
qui coule, comme un vrai message laissé par un utilisateur. Dis ce que cette personne dirait vraiment,
y compris du mal ou de l'indifférence si c'est ce qu'elle ressentirait. Écris franchement, au premier degré, sans ironie ni sarcasme ; parle du produit (pas d'autre sujet). N'invente pas de fonctions que tu
n'as pas vues. Réponds uniquement par l'avis, sans introduction ni commentaire.
````

## Avis reçu
- L'agent répond en texte ; tu l'enregistres tel quel dans `.produit/tour-<N>/avis-<id>.md`, sans rien en tête. Il n'écrit aucun fichier, pour ne pas voir les autres avis.
- Forme attendue : 8 à 15 phrases (5 à 15 si « laconique »), première personne, sans note chiffrée, sans sortie du rôle, sur le produit. Le premier degré compte parce que la notation mesure le ton : un avis ironique ou hors sujet serait mal noté.
- Avis hors de cette forme : redemande-le au même persona, même matériel, à un agent neuf (5 essais au plus). Aucun persona n'est retiré ni remplacé à la main, et aucun avis n'est édité, écarté ou écrit par toi : tout tri non aléatoire biaiserait la note. Un persona sans avis utilisable après 5 essais est dit au compte rendu.
