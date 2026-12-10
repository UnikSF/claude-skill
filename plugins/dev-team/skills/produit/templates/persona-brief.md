# Consigne type du sous-agent enquêté

Un sous-agent **neuf** par persona et par tour : `subagent_type` `general-purpose`, `model` `sonnet`, `effort` `low` (ou `haiku`). Jamais réutilisé d'un tour à l'autre, jamais prévenu des autres. Copie le bloc ci-dessous tel quel dans le prompt, en remplaçant les `<…>` (`<N>` vaut 8, ou 5 si le tempérament de la fiche est « laconique »). Il se suffit à lui-même : l'agent ne voit pas la conversation.

**À ne jamais mettre dans le prompt** : qui a fait le produit, qu'il est en cours d'amélioration, la note visée, la méthode de notation, les avis ou notes des autres personas ou du tour précédent, la liste des changements faits, le nom du plugin ou du skill, le numéro de tour, le dossier `.produit/` (ni son nom, ni un chemin qui y mène). Pas d'indice sur la réponse attendue : ni « sois honnête » appuyé, ni « sois sévère », ni « sois indulgent ». Le ton vient de la fiche persona (champ `temperament`).

## Matériel montré (impartialité)
Le matériel est **hors du projet**, pour que l'agent ne puisse pas tomber sur `.produit/etat.md`, les synthèses, les avis ni la note visée :
- **Produit accessible directement** (lien, application installée) : donne le lien ou la façon de l'ouvrir ; rien d'autre.
- **Fichiers ou captures** : copie **seulement** ces fichiers dans un dossier temporaire **dédié au tour**, hors du projet (`mktemp -d` sous Linux ou macOS, `$env:TEMP` sous PowerShell, `$TMPDIR` sous Git Bash), sans `.produit/`, `.git/`, `.dev-team/`, état, synthèses ni avis ; donne à l'agent les chemins de ce dossier. Un nouveau dossier à chaque tour ; le même contenu pour tous les personas du tour ; supprime-le après le tour.
- **Petit matériel** (quelques lignes de texte, un court extrait) : passe-le directement dans le prompt, sans fichier.
- **Produit non accessible ou non testable en vrai** : une **description fidèle** (faits seulement, aucun jugement, aucune mention de l'auteur, des tours ni des changements), **rédigée par un sous-agent neutre** (`general-purpose`, `sonnet`, `low`) à qui tu ne donnes que les faits (fichiers, captures, extraits). Tu ne la rédiges ni ne la retouches toi-même. Même description pour tous les personas du tour.

Le sous-agent **renvoie son avis en texte** : c'est toi qui l'enregistres dans `.produit/tour-N/avis-<id>.md` (il n'écrit aucun fichier, pour ne pas voir les autres avis).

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

## Contrôle de l'avis reçu (par toi)

- Longueur : 8 à 15 phrases, **5 à 15 pour un persona « laconique »** (tempérament de la fiche). Première personne, aucune note chiffrée, aucune sortie du rôle ni commentaire sur l'exercice, aucune mention de `.produit/` ou d'un fichier hors matériel, texte hors sujet (qui ne parle pas du produit). Sinon l'avis est **rejeté** : redemande-le **au même persona** (même fiche, même matériel) à un agent **neuf**, autant de fois qu'il faut (5 essais au plus).
- **Aucun persona n'est jamais retiré** du tour par toi : un retrait non aléatoire biaiserait la note. Si après 5 essais un persona reste sans avis utilisable, ne le remplace pas à la main : le tour garde ce nombre d'avis, et le compte rendu le dit (personas concernés, raison).
- Tu n'édites jamais un avis (ni pour l'adoucir ni pour le raccourcir), tu ne supprimes jamais un avis négatif et tu n'écris jamais un avis toi-même.
- En tête du fichier `avis-<id>.md`, rien d'autre que l'avis (le script retire de toute façon les titres Markdown et l'en-tête YAML).
