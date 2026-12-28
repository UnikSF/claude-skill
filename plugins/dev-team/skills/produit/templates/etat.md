# Fichier d'état — `.produit/etat.md`

Sert à reprendre après une coupure ou une compaction : c'est la première chose à relire. Mis à jour à chaque étape (questions, personas, vague d'agents, notes d'un tour, changements). En français, sans secret.

## Statut
`<en cours | terminé>` · Début : `<date et heure>`

## Préférences de l'utilisateur (rappel après compaction)
Français concis ; plus de question après la phase de questions ; pas de récit ; compte rendu commençant par `**Statut : VERT**` ou `**Statut : NON VERT**`, une seule proposition de suite ; commandes pour l'utilisateur avec sortie copiée dans le presse-papiers.

## Demande et réponses aux questions
- Demande : `<mot pour mot>`
- Réponses (ou hypothèses retenues) : `<produit et accès, cible, note cible, périmètre et interdits, livraison, pré-autorisations, budget, modèle des enquêtés>`
- Équipe : `<équilibrée | légère | experts partout>` ; ampleur `<rapide | normal | à fond>` ; en parallèle `<oui | non>` ; huissier `<oui | non>`

## Protocole fixé (ne change plus)
- Note cible : `<N>/10` (calibrée) · fin : cible atteinte puis confirmée sur un tour sans changement ; 6 tours au plus
- Graine de session : `<graine>` (tour N : graine + N)
- Enquêtés : `<modèle, effort>` · notation : réglages de `scripts/calibration.json`, jamais forcés · `<py>` : `<lanceur>`
- Cible : `.produit/cible.json` · personas : `.produit/personas.json`, `valider` `<OK>`, compléments `<…>`, répartition `<…>`
- Matériel montré aux personas : `<lien | dossier temporaire du tour | texte | description par agent neutre>`
- Sous-sessions : `<aucune | noms>` (une ligne par session dans « Agents en cours »)

## Budget
`<70 % de la fenêtre de 5 h, ou valeur donnée>` · dernier relevé : `<valeur, heure>`

## Tours
| Tour | Type | Graine | Ids tirés | Repris | `moyenne_brute` | `moyenne_calibree` | `ic90_calibre` | Changements ensuite | SHA ou version |
|---|---|---|---|---|---|---|---|---|---|
| 1 | mesure | `<g>` | `<P…>` | 0 | `<n>` | `<n>` | `<a–b>` | `<…>` | `<…>` |

## Agents en cours
`<agent, rôle (persona P… ou changements), tour, état>`

À la reprise, relance seulement ce qui manque (avis d'un persona tiré, fichier d'un générateur) avec un agent neuf et la même fiche. Un tirage fait ou des personas validés ne se refont pas : refaire donnerait une autre mesure.

## Décisions, hypothèses, choix modifiés
- `<décision ou choix modifié, avec sa raison>`

## Actions manuelles demandées
- `<action, état>`

## Suite
`<prochaine étape exacte>`
