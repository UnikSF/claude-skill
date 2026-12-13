# Création des 200 personas de la session

Les personas sont créés une fois par session, pour la cible, par 10 générateurs indépendants (`G01` à `G10`, `general-purpose` ou tâches agy ; défaut agy avec un modèle fixé s'il est détecté, sinon `sonnet` effort `low`). Chacun ne reçoit que la description de la cible et ses 20 fiches de cadrage : ni le produit, ni son auteur, ni l'enjeu, ni la note visée, ni la méthode de notation. Ainsi les personas sont des gens de la cible, pas des gens écrits pour ce produit.

## 1. Fiches de cadrage
`<py> "${CLAUDE_SKILL_DIR}/scripts/personas.py" quotas --cible .produit/cible.json --graine <graine de session> --sortie .produit/personas-quotas`

Le script écrit 10 fichiers de 20 fiches qui fixent la diversité (âge, genre, pays, ville, revenu, aisance numérique, tempérament, attitude d'achat, environ 10 % de besoins d'accessibilité, au moins 30 % de profils critiques, méfiants, sceptiques ou exigeants).

## 2. Générateurs
Un agent par fichier de quotas, avec le bloc ci-dessous (les `<…>` remplacés). Il écrit `.produit/personas-brut/<Gxx>.json`. Tu ne modifies pas ses personas : le script écarte ceux qui ne respectent pas leur fiche.

````text
Tu crées 20 personnes fictives mais crédibles, qui représentent des habitants réels d'une population
donnée. Elles serviront plus tard à donner des avis. Ne cherche à plaire à personne : ce sont des gens
ordinaires, avec des qualités, des limites et des avis tranchés ou nuancés selon leur caractère.

POPULATION À REPRÉSENTER
<description de la cible, telle qu'écrite dans .produit/cible.json>

TES 20 FICHES DE CADRAGE
Le fichier <chemin de .produit/personas-quotas/quotas-Gxx.json> contient tes 20 fiches. Lis-le. Chaque
fiche impose des champs que tu dois recopier TELS QUELS dans ton persona : genre, pays, ville_type, revenu,
aisance_numerique, temperament, attitude_achat ; l'âge doit être un entier dans age_tranche (bornes
comprises) ; accessibilite : si la fiche donne un besoin, mets-le (court, en français) ; si elle est vide, mets "".
Le persona d'une fiche porte le même id que son id_provisoire (ex. "G01-07"). Tu inventes tout le reste.

FORMAT
Écris avec l'outil Write le fichier <chemin>/<Gxx>.json : une liste JSON de 20 objets (UTF-8, JSON valide,
sans commentaire), chacun avec exactement ces champs et aucun autre :
  id (texte, l'id_provisoire), prenom (texte), age (entier), genre, pays, region (texte : région, canton,
  province ou ville, cohérente avec le pays), ville_type, metier (texte, plausible pour l'âge et le revenu),
  revenu, foyer (texte : seul, en couple, famille avec enfants, colocation…), aisance_numerique, appareils
  (liste de textes), centres_interet (liste de 2 à 4 textes), valeurs (liste de 2 à 3 textes), frustrations
  (liste de 2 à 3 textes, concrètes), attitude_achat, temperament, langue (texte : "français", ou
  "français, <autre langue>" si c'est réaliste), accessibilite, contexte (1 à 2 phrases qui situent la
  personne dans sa vie quotidienne).

QUALITÉ
- 20 prénoms différents, variés et plausibles pour le pays, l'âge et le milieu ; aucun prénom répété.
- 20 métiers, foyers et situations de vie différents ; pas de caricature ni de cliché.
- Le tempérament et l'attitude d'achat se voient dans les frustrations et le contexte : une personne
  « critique » ou « sceptique » a de vraies raisons de l'être ; une « bienveillante » reste réaliste.
- Ne cite aucun produit, aucune marque, aucun service précis à évaluer.
- Ne regarde aucun autre fichier que ta fiche de cadrage ; ne cherche rien sur internet.
Réponds seulement : « Fichier écrit : <chemin> ».
````

## 3. Fusion et validation
`<py> "${CLAUDE_SKILL_DIR}/scripts/personas.py" fusionner --entrees .produit/personas-brut --quotas .produit/personas-quotas --sortie .produit/personas.json`

Le script contrôle chaque persona, écarte doublons et fiches non conformes, puis renumérote P001 à P200. Un fichier illisible est nommé : relance ce générateur. S'il manque des personas, il imprime la commande `quotas --completer` à lancer : un générateur par nouveau fichier de quotas, puis `fusionner` avec les mêmes arguments.

`<py> "${CLAUDE_SKILL_DIR}/scripts/personas.py" valider --personas .produit/personas.json` doit répondre « OK ». Note dans l'état la répartition affichée et les compléments.
