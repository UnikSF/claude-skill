# Registre des sous-sessions — `.dev-team/sessions.md`

Fichier de l'advisor, à la racine du dépôt dans `.dev-team/` (déjà exclu comme le fichier d'état : jamais commité). Écrit avec Write ou Edit par l'advisor seul. C'est sa **mémoire en cas de compaction** (il ne peut pas lancer `/compact` lui-même) : à relire avec `.dev-team/etat.md` sur une reprise. Règles : `references/sous-sessions.md` (dans le dossier du skill).

- Mode et outils de session détectés en phase 0 : `<desktop : start_session, list_sessions {linked: true}, get_session, list_events, set_session_model, set_session_effort, SendMessage, interrupt_session, archive_session | cloud : create_session, send_message, list_sessions {children: true}, get_session, list_events (protocole § 10) | aucun : tout en sous-agents>`
- Plafonds : 6 sous-sessions simultanées, 3 agents simultanés par session. Seuil de budget recopié dans les prompts : `<valeur>`. Usage relevé avant le lancement : `<valeur, heure>`.
- Lancées **en tout premier** pendant le tour du `<date, heure>`, qui suit les réponses de phase 1 (avant tout agent ou commande en arrière-plan) : `<oui | non : repli en sous-agents, raison>`.
- Mode de permission des sessions : `<mode | non exposé par l'outil (pré-autorisations recopiées dans le prompt)>`.

| Domaine | Nom | Identifiant de session | Dossier ou fichiers | Rapport attendu | Modèle / effort | Délai max (Monitor) | État |
|---|---|---|---|---|---|---|---|
| `<domaine>` | `<name>` | `<id>` | `<cwd ; fichiers ; branche dev-team/L1-… si worktree ou cloud>` | `<.dev-team/rapports/nom.md ; cloud : dernier commit de la branche ou send_message>` | `<opus / medium>` | `<60 min>` | `<lancée / en attente de brief / en cours / rendue / vérifiée / intégrée / fermée>` |

« Fermée » = rapport final lu, worktree nettoyé (`git -C <wt> status --porcelain` vide), session archivée (`archive_session` si disponible).

Messages envoyés (session occupée : mis en file, à vérifier par `list_events` ; numéro de tour dans chaque message) : `<date, session, objet, tour, pris en compte oui/non>`.
