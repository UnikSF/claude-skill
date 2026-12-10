# Fichier d'état — `.produit/etat.md`

Fichier de reprise de l'advisor, à la racine du projet, exclu une seule fois si c'est un dépôt git : `mkdir -p "$(git rev-parse --git-common-dir)/info"`, puis la ligne `.produit/` ajoutée à `"$(git rev-parse --git-common-dir)/info/exclude"` (jamais commité). Créé en phase 0, **mis à jour à chaque étape** (fin de phase, lancement de vague, notes d'un tour, changements). Sur « /produit reprend » ou après une compaction, c'est la première chose à relire. Écris-le avec Edit/Write, en français, sans secret.

## Statut du travail
`<en cours | terminé (marqué « terminé » avant le compte rendu, dernier appel d'outil ; reste « en cours » pour budget atteint ou blocage)>`

## Règles de communication (rappel, à relire après chaque compaction)
- Tout texte visible en français, y compris entre deux appels d'outils ; aucun texte hors questions de phase 1 et résultats.
- Une seule série de questions (phase 1). Nouvelle demande en cours de travail : trancher, noter l'hypothèse, pas de nouvelle question.
- Le compte rendu final commence par `**Statut : VERT**` ou `**Statut : NON VERT**` et peut finir par UNE proposition de suite avec ses choix, jamais par une autre question.
- Un statut ne repose jamais sur une hypothèse non vérifiée.
- Commande à lancer par l'utilisateur : sortie copiée dans le presse-papiers (Git Bash `> /dev/clipboard 2>&1`, PowerShell `2>&1 | Set-Clipboard`, macOS `| pbcopy`, Linux `| xclip -selection clipboard` ou `wl-copy`), avec « lance ceci puis colle-moi le résultat », jamais de secret.
- Markdown : Edit/Write seulement.

## Règles d'impartialité (rappel)
- Un sous-agent neuf par persona et par tour, qui ne reçoit que sa fiche et le produit (`templates/persona-brief.md`) ; jamais l'auteur, l'enjeu, la note visée ni d'autre avis.
- Tirage par `scripts/tirage.py` seulement ; avis jamais édités, écartés ni écrits par l'advisor ; T, ancres, modèle, cible et critères de cible figés pour toute la session.

## Demande
`<demande de l'utilisateur, mot pour mot>`

## Réponses de phase 1
`<question → réponse (ou hypothèse retenue) : produit et accès, cible d'utilisateurs, note cible, périmètre modifiable et interdits, livraison, installation de l'outil de notation, actions pré-autorisées, budget>`

## Cible et protocole (figés)
- Produit et où le voir : `<lien, dépôt, fichiers, captures ; dossier montré aux personas : .produit/produit/>`
- Cible d'utilisateurs : `<description>` ; fichier de cible `.produit/cible.json` (description sans le produit ; poids éventuels de répartition)
- Note cible : `<N>/10` · Température T : `<0.2>` · Modèle d'embedding : `<nom>` · Ancres : `scripts/ancres.json`
- Commande Python : `<py | python3>`
- Personas de la session (créés par cette session, jamais partagés) : fichier `.produit/personas.json` ; graine des quotas `<graine>` ; quotas `.produit/personas-quotas/` ; fichiers des générateurs `.produit/personas-brut/` ; compléments : `<G11…, ou aucun>` ; `valider` : `<OK>`
- Répartition des 200 personas (sortie de `personas.py valider`) : `<âge, genre, pays, ville, revenu, aisance, tempérament, attitude, critiques n/200, accessibilité n/200>`
- Périmètre modifiable : `<…>` · Interdits : `<…>` · Livraison : `<…>`

## Budget
- Valeur : `<défaut : s'arrêter vers 70 % de la fenêtre d'usage de 5 h, ou la valeur donnée>`
- Dernier relevé : `<valeur, heure>`
- Au plus 6 tours d'enquête.

## Tours
| Tour | Graine | Personas tirés (ids) | Repris / plafond | Note moyenne | Écart-type | Min–max | Changements faits ensuite |
|---|---|---|---|---|---|---|---|
| 1 | `<graine>` | `<P…>` | 0 / 0 | `<n>` | `<n>` | `<a–b>` | `<résumé, ou « aucun (VERT) »>` |

Dossiers : `.produit/tour-N/avis-<id>.md`, `.produit/tour-N/tirage.json`, `.produit/tour-N/notes.json`, `.produit/synthese-N.md`.

## Synthèse du dernier tour
`<problèmes classés par fréquence et gravité, citations courtes, plan de changements>`

## Agents en cours
| Agent | Rôle (persona P…, ou développeur) | Tour | État |
|---|---|---|---|
| `<nom>` | `<…>` | `<n>` | `<en cours / rendu>` |

Reprise : relance seulement les personas du tour dont l'avis manque (agents neufs, même fiche).

## Décisions et hypothèses
- `<décision ou hypothèse tranchée seul, avec sa raison>`

## Choix modifiés
- `<choix initial → raison → alternative retenue (jamais payante, irréversible ni non pré-autorisée)>`

## Actions manuelles demandées
- `<action, étapes, état>`

## Suite
`<prochaine étape exacte à faire en cas de reprise>`
