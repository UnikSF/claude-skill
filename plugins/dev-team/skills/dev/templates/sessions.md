# Registre des sous-sessions — `.dev-team/sessions.md`

Fichier de l'advisor, à la racine du dépôt dans `.dev-team/` (déjà exclu comme le fichier d'état : jamais commité). Écrit avec Write ou Edit par l'advisor seul. C'est sa **mémoire en cas de compaction** (il ne peut pas lancer `/compact` lui-même) : à relire avec `.dev-team/etat.md` sur une reprise. Règles : `references/sous-sessions.md` (dans le dossier du skill).

- Outils de session détectés en phase 0 : `<desktop : start_session, list_sessions, get_session, list_events, set_session_model, set_session_effort, SendMessage | cloud : create_session, send_message, list_events, get_session | aucun : tout en sous-agents>`
- Plafond : 6 sous-sessions simultanées. Usage relevé avant le lancement : `<valeur, heure>`.
- Lancées pendant le tour du `<date, heure>`, qui suit les réponses de phase 1 : `<oui | non : repli en sous-agents, raison>`.

| Domaine | Nom | Identifiant de session | Dossier ou fichiers | Rapport attendu | Modèle / effort | État |
|---|---|---|---|---|---|---|
| `<domaine>` | `<name>` | `<id>` | `<cwd ; fichiers ; branche dev-team/L1-… si worktree>` | `<.dev-team/rapports/nom.md>` | `<opus / medium>` | `<lancée / en cours / rendue / vérifiée / intégrée / nettoyée>` |

Messages envoyés (session occupée : mis en file, à vérifier par `list_events`) : `<date, session, objet, pris en compte oui/non>`.
