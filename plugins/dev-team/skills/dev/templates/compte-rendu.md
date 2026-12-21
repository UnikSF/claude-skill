# Modèle du compte rendu final

Première ligne, exactement l'une des deux :

```
**Statut : VERT**
```
```
**Statut : NON VERT**
```

En français, sans récit de la démarche. Garde les sections utiles et écris « aucun » plutôt que de les remplir. Pas de question, sauf une seule proposition de suite à la fin.

## Livré
- `<ce qui a été fait, en quelques lignes>`
- Branche `<nom>`, MR `<lien | aucune>`, fusion et déploiement `<faits | non autorisés>`, commits `<premier>..<dernier>`.
- NON VERT : `<critère manquant, raison, extrait de la dernière sortie, suite à faire>`.

## Vérification finale
| Contrôle | Résultat | Preuve |
|---|---|---|
| Tests | OK / KO / N/A | `<commande — compte ou extrait>` |
| Lint / typage | OK / KO / N/A | `<commande — extrait>` |
| Build | OK / KO / N/A | `<commande — extrait>` |
| Revue Sonnet indépendante | OK / KO | `<relecteur, outils de revue lancés, points relevés et suite donnée>` |
| Recette du PO | Accepté / À reprendre | `<couverture x/n de l'inventaire, critères KO ou non vérifiables avec raison>` |
| Vérification réelle | OK / KO / N/A / non vérifiable faute d'outil (accepté) | `<où, comment, captures avant/après, hypothèses contrôlées sur données réelles>` |

## Critères de qualité
- Bugs → tests : `<bug → test (fichier), rouge sans la correction, vert avec | aucun bug corrigé>`.
- Invariants : `<p prouvés, c contre-exemples (corrigés / signalés hors demande), r reformulés ; liste courte des non prouvés>`.
- Réduction : `<lignes de la zone au départ → après (méthode de comptage), objectif atteint ou maximum sûr et raison | non faite : budget | annulée : raison>`.

## Ressources
`<temps écoulé, usage final, tours de vérification n/5, sous-sessions utilisées>`

## Problèmes signalés
`<contenu de .dev-team/problemes.md, en bref | aucun>`

## À savoir
- Hypothèses retenues et choix modifiés : `<…>`
- Échecs préexistants, tests instables : `<…>`
- Tests ou outillage de vérification modifiés, et le critère qui le justifie : `<…>`
- Actions manuelles demandées : `<…>`
- Signatures : `git log --format='%h %an' <base>..HEAD` ; auteur d'un fichier : `git log --format='%h %an' -- <fichier>`.

## Proposition de suite
`<une seule, avec ses choix, ex. « Fusionner maintenant ? Oui / Non »>`
