# Modèle du compte rendu final

La **première ligne** du message est exactement l'une de ces deux formes :

```
**Statut : VERT**
```
```
**Statut : NON VERT**
```

VERT = la note moyenne d'un tour mesuré (avis de personas neufs, tirage conforme) est supérieure ou égale à la cible. NON VERT = 6 tours faits sans atteindre la cible, budget atteint, ou blocage (outil de notation indisponible, produit inaccessible…). Il est interdit d'annoncer un succès si le statut est NON VERT. Aucun autre message ne commence par « Statut : ».

Le compte rendu est en français, sans récit de la démarche, sans question, sauf **une seule** proposition de suite en dernière section.

## Résultat
- Produit : `<nom et où le voir>` · Cible d'utilisateurs : `<description>`
- Note cible : `<N>/10` · Meilleure note atteinte : `<n>/10 au tour <k>` · Dernier tour : `<n>/10`
- Livré : `<ce qui a été changé en une ou deux lignes ; où (branche, fichiers, lien) ; livraison choisie>`
- Si NON VERT : motif (`<6 tours / budget atteint / blocage>`) et ce qui reste à faire.
- Modèle réel de l'advisor : `<modèle qui a réellement servi>`

## Note par tour
| Tour | Graine | Avis | Note moyenne | Écart-type | Min–max | Repris du tour précédent | Changements faits ensuite |
|---|---|---|---|---|---|---|---|
| 1 | `<graine>` | `<20>` | `<n>` | `<n>` | `<a–b>` | 0 | `<résumé>` |
| `<k>` | `<graine>` | `<20>` | `<n>` | `<n>` | `<a–b>` | `<r>` (plafond `<p>`) | `<résumé>` |

Protocole constant : température `<T>`, modèle `<nom>`, jeux d'ancres `<5>`, notes calculées par `scripts/ssr.py`.

## Personas tirés
| Tour | Ids |
|---|---|
| 1 | `<P…, P…>` |

## Les 200 personas de la session
Créés par cette session pour la cible, par 10 générateurs indépendants qui ne connaissaient ni le produit ni la note visée. Graine des quotas : `<graine>` ; fichier `.produit/personas.json` ; générateurs de complément : `<G11…, ou « aucun »>` ; fiches écartées à la fusion (doublon ou quota non respecté) : `<nombre>`. Résultat de `personas.py valider` : `<OK / échec et suite>`.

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

Personas retirés d'un tour (avis inutilisable) : `<ids, ou « aucun »>`.

## Principaux retours
`<problèmes classés par fréquence et gravité, avec fréquence sur les 20 avis et une citation courte chacun ; ce que les personas ont aimé>`

## Changements faits
| Tour (après) | Changement | Retour visé | Vérifié par |
|---|---|---|---|
| `<k>` | `<changement>` | `<problème>` | `<test, lancement réel, relecture>` |

## Limites
- Les notes viennent de personas **simulés**, pas de vrais utilisateurs : elles ne remplacent pas une étude réelle.
- La valeur absolue est indicative (dépend du modèle d'embedding, des ancres et de la température) ; la progression d'un tour à l'autre, à protocole constant, est plus fiable.
- `<écart-type élevé, tirage petit, matériel montré aux personas (produit non testable en vrai, description fidèle…), autres limites>`

## Choix modifiés
`<choix initial → raison → alternative ; « aucun » sinon>`

## Actions manuelles demandées
`<action, étapes exactes ; « aucune » sinon>`. Une commande à lancer sur le PC de l'utilisateur copie sa sortie dans le presse-papiers (Git Bash : `> /dev/clipboard 2>&1` ; PowerShell : `2>&1 | Set-Clipboard` ; macOS : `2>&1 | pbcopy` ; Linux : `2>&1 | xclip -selection clipboard` ou `wl-copy`), avec la ligne « lance ceci puis colle-moi le résultat », sans secret.

## Hypothèses retenues
- `<hypothèse>`. Aucune hypothèse non vérifiée ne fonde le statut.

## Proposition de suite (une seule, facultative)
`<une proposition avec ses choix, ex. « Lancer une enquête de contrôle auprès de vrais utilisateurs ? Oui / Non » ; jamais d'autre question dans le message>`
