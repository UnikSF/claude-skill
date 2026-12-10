# Fichier d'état — `.produit/etat.md`

Fichier de reprise de l'advisor, à la racine du projet, exclu une seule fois si c'est un dépôt git : `mkdir -p "$(git rev-parse --git-common-dir)/info"`, puis les lignes `.produit/` **et** `.dev-team/` (rapports des sessions) ajoutées à `"$(git rev-parse --git-common-dir)/info/exclude"` (jamais commité). Créé en phase 0, **mis à jour à chaque étape** (fin de phase, lancement de vague, notes d'un tour, changements). Sur « /produit reprend » ou après une compaction, c'est la première chose à relire. Écris-le avec Edit/Write, en français, sans secret.

## Statut du travail
`<en cours | terminé (marqué « terminé » avant le compte rendu, dernier appel d'outil ; reste « en cours » pour budget atteint ou blocage)>`

## Règles de communication (rappel, à relire après chaque compaction)
- Tout texte visible en français, y compris entre deux appels d'outils ; aucun texte hors questions de phase 1 et résultats.
- Une seule série de questions (phase 1). Nouvelle demande en cours de travail : trancher, noter l'hypothèse, pas de nouvelle question.
- Le compte rendu final commence par `**Statut : VERT**` ou `**Statut : NON VERT**` et peut finir par UNE proposition de suite avec ses choix, jamais par une autre question.
- Un statut ne repose jamais sur une hypothèse non vérifiée.
- Commande à lancer par l'utilisateur : sortie copiée dans le presse-papiers (Git Bash `> /dev/clipboard 2>&1`, PowerShell `2>&1 | Set-Clipboard`, macOS `2>&1 | pbcopy`, Linux `2>&1 | xclip -selection clipboard` ou `2>&1 | wl-copy`), avec « lance ceci puis colle-moi le résultat », jamais de secret.
- Markdown : Edit/Write seulement.
- Commandes : chemins entre guillemets (ils peuvent contenir des espaces) ; lanceur Python noté ci-dessous.

## Règles d'impartialité (rappel)
- Un sous-agent neuf par persona et par tour, qui ne reçoit que sa fiche et le matériel (`templates/persona-brief.md`) ; jamais l'auteur, l'enjeu, la note visée ni d'autre avis ; jamais `.produit/` (matériel copié **hors du projet**, dans un dossier temporaire du tour).
- Description du produit (si inaccessible) rédigée par un sous-agent neutre à partir des faits, jamais par l'advisor.
- Tirage par `scripts/tirage.py` seulement, graine du tour N = graine de session + N ; avis jamais édités, écartés ni écrits par l'advisor (un avis rejeté est redemandé au même persona par un agent neuf, aucun persona retiré) ; T, ancres, calibration, modèle, cible, critère d'arrêt figés pour toute la session.
- Note utilisée partout : la note **calibrée** de `ssr.py` (la brute est notée à côté).

## Demande
`<demande de l'utilisateur, mot pour mot>`

## Réponses de phase 1
`<question → réponse (ou hypothèse retenue) : produit et accès, cible d'utilisateurs, note cible, périmètre modifiable et interdits, livraison, installation de l'outil de notation, actions pré-autorisées, budget>`

## Cible et protocole (figés)
- Produit et où le voir : `<lien, dépôt, fichiers, captures ; dossier temporaire hors du projet, un par tour (voir § Tours)>`
- Cible d'utilisateurs : `<description>` ; fichier de cible `.produit/cible.json` (description sans le produit ; poids éventuels de répartition)
- **Modèle des enquêtés (figé)** : `<modèle et effort des sous-agents qui donnent les avis, défaut sonnet low>` (distinct du modèle d'embedding)
- Note cible : `<N>/10` · Température T et modèle d'embedding : lus dans `scripts/calibration.json` (`<0.5>`, `<intfloat/multilingual-e5-large>`), jamais forcés · Ancres : `scripts/ancres.json`
- Commande Python : `<py (Windows) | python | python3>`, dans cet ordre selon ce qui existe ; chemins entre guillemets
- **Graine de session** : `<graine, tirée une fois en phase 1 puis figée>` ; graine du tour N = graine de session + N (aucun choix libre) ; graine des quotas = graine de session
- **Critère d'arrêt (figé)** : la cible est atteinte quand la note calibrée moyenne ≥ cible sur un tour **et** sur un **tour de confirmation** qui suit (nouveau tirage, aucun changement entre les deux) ; 6 tours au plus, confirmation comprise. Variante écrite mais non retenue : borne basse de l'intervalle de confiance à 90 % > cible. `<critère retenu si différent>`
- Sous-sessions (phase 0) : `<outils détectés : start_session / create_session / SendMessage / send_message … | aucun>`
- Personas de la session (créés par cette session, jamais partagés) : fichier `.produit/personas.json` ; graine des quotas `<graine>` ; quotas `.produit/personas-quotas/` ; fichiers des générateurs `.produit/personas-brut/` ; compléments : `<G11…, ou aucun>` ; `valider` : `<OK>`
- Répartition des 200 personas (sortie de `personas.py valider`) : `<âge, genre, pays, ville, revenu, aisance, tempérament, attitude, critiques n/200, accessibilité n/200>`
- Périmètre modifiable : `<…>` · Interdits : `<…>` · Livraison : `<…>`

## Sous-sessions de réalisation
- Plan annoncé en phase 1 : `<1 ou 2 sessions « réalisation des changements » : domaine, fichiers, modèle, effort>`
- Lancées **en tout premier** dans le tour qui a suivi les réponses de phase 1 (avant tout agent en arrière-plan), en attente de brief : `<oui, date et heure | non>`
- Registre : `.produit/sessions.md` (format `../dev/templates/sessions.md` du plugin ; une ligne par session : identifiant, fichiers, rapport attendu, état).
- **Repli en sous-agents** : `<non | OUI : outil absent ou lancement refusé le <date> (raison) ; la réalisation se fait par sous-agents développeurs, avec la méthode de /dev>`
- Plan de changements du tour N envoyé à chaque session par message : `<tour, session, pris en compte oui/non (list_events)>`

## Budget
- Valeur : `<défaut : s'arrêter vers 70 % de la fenêtre d'usage de 5 h, ou la valeur donnée>`
- Dernier relevé : `<valeur, heure>`
- Au plus 6 tours d'enquête, tour de confirmation compris.

## Tours
| Tour | Type | Graine (session + N) | Personas tirés (ids) | Repris / plafond | `moyenne_brute` | `moyenne_calibree` | `ecart_type_calibre` | `ic90_calibre` | Min–max | Changements faits ensuite | SHA intégré |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | mesure | `<graine>` | `<P…>` | 0 / 0 | `<n>` | `<n>` | `<n>` | `<a–b>` | `<a–b>` | `<résumé, ou « aucun (confirmation) »>` | `<sha, transmis dans le message du tour suivant>` |
| `<k>` | `<mesure / confirmation>` | `<graine>` | `<P…>` | `<r> / <plafond>` | `<n>` | `<n>` | `<n>` | `<a–b>` | `<a–b>` | `<…>` | `<sha>` |

Dossiers : `.produit/tour-N/avis-<id>.md`, `.produit/tour-N/tirage.json`, `.produit/tour-N/notes.json`, `.produit/synthese-N.md`. Matériel montré aux personas : dossier temporaire **hors du projet**, un par tour (chemin noté ici, supprimé après le tour) : `<chemin>`.

Confirmation : `<tour de mesure ≥ cible : n° ; tour de confirmation : n° ; résultat>`. Avis rejetés puis redemandés : `<persona, nombre d'essais, ou « aucun »>`.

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
