# Consigne type du sous-agent générateur de personas

10 générateurs **indépendants** par session (`G01` à `G10`), chacun crée **20 personas** : `subagent_type` `general-purpose`, `model` `sonnet`, `effort` `low`. Lancés en parallèle, **8 au plus par vague** (8 puis 2) ; tous les agents d'une vague partent dans un même message. Jamais réutilisés, jamais prévenus des autres.

**À ne jamais mettre dans le prompt** : le produit (nom, lien, description), son auteur, l'enjeu, la note visée, la méthode de notation, ce que les personas auront à juger. Le générateur ne connaît que la description de la cible et ses fiches de cadrage. Les personas ne sont pas écrits « pour » le produit : ce sont des personnes réelles de la cible.

Le générateur écrit **son fichier** `.produit/personas-brut/<Gxx>.json` (liste JSON de 20 objets) et répond seulement « Fichier écrit : <chemin> ». Tu ne modifies jamais ses personas : `scripts/personas.py fusionner` écarte ceux qui ne respectent pas leur fiche et les doublons, puis renumérote.

## Bloc à copier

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

## Après les générateurs (par toi)

Ordre de commande : `<py>` est le lanceur noté en phase 0 ; chemins entre guillemets (ils peuvent contenir des espaces).

1. `<py> "${CLAUDE_SKILL_DIR}/scripts/personas.py" fusionner --entrees .produit/personas-brut --quotas .produit/personas-quotas --sortie .produit/personas.json`. Le script lit chaque fichier séparément (un bloc ```` ```json ```` est toléré), contrôle chaque persona comme `valider`, retire `id_provisoire` et `age_tranche`, ignore les éléments qui ne sont pas des objets (avertissement) et écrit `.produit/personas-quotas/a-completer.json`. Un fichier illisible est rejeté **en le nommant** : relance **ce** générateur (même fiche de cadrage).
2. Si des personas manquent (fichier rejeté, persona invalide, quota non respecté, doublon) : le script imprime la commande complète, avec le même dossier de quotas : `<py> "…/personas.py" quotas --completer --sortie ".produit/personas-quotas"`. Elle régénère **exactement** les fiches rejetées ou absentes dans de nouveaux fichiers `quotas-Gxx.json` (20 fiches au plus chacun, premier numéro libre ; `resume.json` et les autres fichiers ne sont pas touchés). Un générateur par nouveau fichier (même brief, même dossier `.produit/personas-brut/`), puis `fusionner` de nouveau avec **les mêmes arguments**.
3. `<py> "${CLAUDE_SKILL_DIR}/scripts/personas.py" valider --personas .produit/personas.json` : doit répondre « OK ». Sinon, ne retouche rien à la main : complément comme ci-dessus.
4. Note dans l'état la graine, le chemin, les compléments et la répartition affichée.
