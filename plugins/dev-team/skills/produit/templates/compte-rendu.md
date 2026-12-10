# Modèle du compte rendu final

La **première ligne** du message est exactement l'une de ces deux formes :

```
**Statut : VERT**
```
```
**Statut : NON VERT**
```

VERT = la note **calibrée** moyenne est supérieure ou égale à la cible sur un tour mesuré **et** sur le tour de confirmation qui le suit (avis de personas neufs, nouveau tirage conforme, aucun changement entre les deux). NON VERT = 6 tours faits sans atteindre la cible ou sans la confirmer, budget atteint, ou blocage (outil de notation indisponible, produit inaccessible…). Il est interdit d'annoncer un succès si le statut est NON VERT. Aucun autre message ne commence par « Statut : ».

Le compte rendu est en français, sans récit de la démarche, sans question, sauf **une seule** proposition de suite en dernière section.

## Résultat
- Produit : `<nom et où le voir>` · Cible d'utilisateurs : `<description>`
- Note cible : `<N>/10` (note calibrée) · Meilleure note calibrée atteinte : `<n>/10 au tour <k>` · Dernier tour : `<n>/10` · Tour de confirmation : `<tour k+1 : n/10, confirmée ou non>`
- Graine de session : `<graine>` (graine du tour N = graine de session + N)
- Livré : `<ce qui a été changé en une ou deux lignes ; où (branche, fichiers, lien) ; livraison choisie>`
- Si NON VERT : motif (`<6 tours / budget atteint / blocage>`) et ce qui reste à faire.
- Modèle réel de l'advisor : `<modèle qui a réellement servi>`

## Note par tour
| Tour | Type | Graine | Avis | `moyenne_brute` | `moyenne_calibree` | `ecart_type_calibre` | `ic90_calibre` | Min–max calibré | Repris du tour précédent | Changements faits ensuite |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | mesure | `<graine>` | `<20>` | `<n>` | `<n>` | `<n>` | `<a–b>` | `<a–b>` | 0 | `<résumé>` |
| `<k>` | `<mesure / confirmation>` | `<graine>` | `<20>` | `<n>` | `<n>` | `<n>` | `<a–b>` | `<a–b>` | `<r>` (plafond `<p>`) | `<résumé, ou « aucun » pour une confirmation>` |

Protocole constant : température `<T>` et modèle `<nom>` (lus dans `calibration.json`, jamais forcés), jeux d'ancres `<6>`, calibration `scripts/calibration.json`, notes calculées par `scripts/ssr.py` ; `moyenne_calibree` fonde le statut, la note brute est donnée pour mémoire. Critère d'arrêt : `<confirmation sur un second tour / autre>`.

## Personas tirés
| Tour | Ids | Repris |
|---|---|---|
| 1 | `<P…, P…>` | aucun |
| `<k>` | `<P…, P…>` | `<ids des personas déjà vus au tour précédent, au plus 30 %>` |

## Les 200 personas de la session
Créés par cette session pour la cible, par 10 générateurs indépendants qui ne connaissaient ni le produit ni la note visée. Graine des quotas (= graine de session) : `<graine>` ; fichier `.produit/personas.json` ; générateurs de complément : `<G11…, ou « aucun »>` ; fiches écartées à la fusion (doublon ou quota non respecté) : `<nombre>`. Résultat de `personas.py valider` : `<OK / échec et suite>`.

| Dimension | Répartition (effectifs) |
|---|---|
| Âge (par décennie) | `<20-29 : n · 30-39 : n …>` |
| Genre | `<femme : n · homme : n · non binaire : n>` |
| Pays | `<France : n · …>` |
| Ville | `<grande ville : n · ville moyenne : n · rural : n>` |
| Revenu | `<faible : n · moyen : n · élevé : n>` |
| Aisance numérique | `<faible : n · moyenne : n · forte : n>` |
| Tempérament | `<bavard : n · …>` |
| Attitude d'achat | `<économe : n · …>` |
| Profils critiques, méfiants, sceptiques ou exigeants | `<n>` sur 200 (minimum 60) |
| Besoin d'accessibilité | `<n>` sur 200 (environ 10 %) |

Avis rejetés puis redemandés à un agent neuf (aucun persona n'est retiré) : `<ids et nombre d'essais, ou « aucun »>` ; persona resté sans avis utilisable : `<ids, ou « aucun »>`.

## Principaux retours
`<problèmes classés par fréquence et gravité, avec fréquence sur les 20 avis et une citation courte chacun ; ce que les personas ont aimé>`

## Changements faits
| Tour (après) | Changement | Retour visé | Vérifié par |
|---|---|---|---|
| `<k>` | `<changement>` | `<problème>` | `<test, lancement réel, relecture>` |

## Limites
- Les notes viennent de personas **simulés**, pas de vrais utilisateurs : elles ne remplacent pas une étude réelle.
- La valeur absolue est indicative (dépend du modèle d'embedding, des ancres, de la température et de la calibration) ; la progression d'un tour à l'autre, à protocole constant, est plus fiable.
- **La note dépend en partie du tempérament imposé aux personas** (répartition fixée par les quotas, dont au moins 30 % de profils critiques, méfiants, sceptiques ou exigeants) : une autre répartition donnerait une autre note.
- **Limites de la notation** : l'ironie, le sarcasme et un ton joyeux hors sujet gonflent la note ; un avis « 9 » vaut en moyenne ~7,5 calibré et un « 10 » ~9,3, donc une moyenne de 9 exige des avis presque tous sans réserve. Calibration sur 76 textes d'un seul auteur : métriques optimistes.
- `<écart-type élevé, tirage petit, matériel montré aux personas (produit non testable en vrai, description fidèle…), autres limites>`

## Choix modifiés
`<choix initial → raison → alternative ; « aucun » sinon>`
Exemple prérempli si e5-large a servi : « Modèle de notation : MiniLM (220 Mo) prévu → e5-large (2,24 Go), car MiniLM ne permettait pas d'atteindre 9/10 (avis maximal plafonné à ~7,9 pour un avis de niveau 10, mesuré en validation) ». Si e5-large est absent : NON VERT « outil de notation incomplet » (notes brutes seules, cible non jugeable, jamais de VERT sur une note brute).

## Actions manuelles demandées
`<action, étapes exactes ; « aucune » sinon>`. Une commande à lancer sur le PC de l'utilisateur copie sa sortie dans le presse-papiers (Git Bash : `> /dev/clipboard 2>&1` ; PowerShell : `2>&1 | Set-Clipboard` ; macOS : `2>&1 | pbcopy` ; Linux : `2>&1 | xclip -selection clipboard` ou `2>&1 | wl-copy`), avec la ligne « lance ceci puis colle-moi le résultat », sans secret.

## Hypothèses retenues
- `<hypothèse>`. Aucune hypothèse non vérifiée ne fonde le statut.

## Proposition de suite (une seule, facultative)
`<une proposition avec ses choix, ex. « Lancer une enquête de contrôle auprès de vrais utilisateurs ? Oui / Non » ; jamais d'autre question dans le message>`
