# Compte rendu final

Un seul message, en français, sans récit de la démarche. Première ligne exactement `**Statut : VERT**` ou `**Statut : NON VERT**` (VERT seulement si la note calibrée a atteint la cible sur un tour et sur le tour de confirmation qui suit). Pas de question, sauf la proposition de suite à la fin.

## Résultat
- Produit : `<nom, où le voir>` · cible d'utilisateurs : `<description>`
- Note cible : `<N>/10` · meilleure note calibrée : `<n>` (tour `<k>`) · confirmation : `<tour, note, confirmée ou non>`
- Livré : `<changements en une ou deux lignes ; où (branche, fichiers, lien)>`
- Si NON VERT : motif (`<6 tours | budget atteint | blocage>`) et ce qui reste à faire.

## Note par tour
| Tour | Type | Graine | Avis | `moyenne_brute` | `moyenne_calibree` | `ecart_type_calibre` | `ic90_calibre` | Repris | Changements ensuite |
|---|---|---|---|---|---|---|---|---|---|
| 1 | mesure | `<g>` | `<20>` | `<n>` | `<n>` | `<n>` | `<a–b>` | 0 | `<résumé>` |

Graine de session `<g>` ; ids tirés par tour : `<tour : P…>` ; avis redemandés ou personas sans avis : `<…, ou aucun>`.

## Les 200 personas
`personas.py valider` : `<OK>` ; compléments : `<…, ou aucun>` ; répartition : `<âge, genre, pays, ville, revenu, aisance, tempérament, attitude ; critiques n/200 ; accessibilité n/200>`.

## Principaux retours
`<problèmes par fréquence (sur 20) et gravité, une citation courte chacun ; ce qui plaît>`

## Changements faits
| Après le tour | Changement | Retour visé | Vérifié par |
|---|---|---|---|
| `<k>` | `<…>` | `<…>` | `<test, essai réel…>` |

## Limites
- Personas simulés : la note ne remplace pas de vrais utilisateurs ; la progression à protocole constant est plus fiable que la valeur absolue.
- La note dépend aussi du tempérament imposé aux personas (au moins 30 % de profils critiques).
- La méthode mesure le ton : sarcasme et ton joyeux hors sujet gonflent la note. Un avis « 9 » vaut ~7,5 calibré, un « 10 » ~9,3 : une moyenne de 9 demande des avis presque tous sans réserve.
- `<autres : écart-type élevé, matériel limité (description au lieu du produit réel)…>`

## Problèmes signalés
`<contenu de .produit/problemes.md, ou « aucun »>`

## Choix modifiés, hypothèses, actions manuelles
`<choix initial → raison → alternative ; hypothèses retenues ; actions demandées à l'utilisateur avec étapes exactes et sortie copiée dans le presse-papiers ; « aucun » sinon>`

## Proposition de suite
`<une seule, facultative, avec ses choix>`
