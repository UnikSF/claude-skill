#!/usr/bin/env bash
# stop-gate.sh - hook Stop du skill /dev.
#
# Quand l'agent s'apprete a terminer avec un compte rendu final qui COMMENCE
# par une ligne "Statut : VERT" / "Statut : NON VERT", bloque l'arret au plus une
# fois, puis se rearme apres un message sans statut en tete, pour lui faire
# confirmer la verification : passe finale complete apres la derniere
# modification (VERT, portes P1 a P6 dont la verification reelle), ou portes en
# echec, recette et verification reelle relancees (NON VERT ; sauf sortie pour
# budget atteint ou blocage, ou les portes non relancees sont declarees).
#
# Les hooks declares dans un skill restent actifs jusqu'a la fin de la session :
# le gate doit donc etre tres precis et ne jamais gener les autres arrets
# (questions de la phase 1, "Verification confirmee.", conversation ordinaire...).
#
# Marqueur : un REPERTOIRE dev-stop-gate-<session_id>, cree par mkdir (atomique,
# ne suit pas les liens symboliques, n'ouvre jamais rien donc ne peut pas
# bloquer sur une FIFO). Si quelque chose occupe deja ce chemin (repertoire,
# fichier, lien, FIFO), la session est consideree "deja marquee".
#
# Contrat :
#   - laisser s'arreter : exit 0, rien sur stdout ;
#   - bloquer          : exit 0, stdout = {"decision":"block","reason":"..."} ;
#   - toute erreur inattendue -> laisser s'arreter. Le script sort TOUJOURS en 0.
#
# Portabilite : bash + outils POSIX (grep, sed, tr, head, tail, mkdir, find,
# printf). Pas de jq/python/node, pas d'options GNU-only (grep -E / sed -E avec
# des expressions POSIX ERE ; pas de \| \+ \s ni de \x dans les regex).
#
# Choix de parsing JSON : on n'a pas de parseur JSON. Les champs scalaires
# (session_id, transcript_path, stop_hook_active) sont extraits par sed/grep.
# Le texte du message n'est PAS decode : on isole la valeur JSON brute, qui
# commence au guillemet ouvrant, et on exige que la ligne de statut soit EN TETE
# de cette valeur (apres d'eventuels \n, espaces et etoiles markdown). Une
# mention ou une citation du statut plus loin dans le message (phase 1 :
# "mon compte rendu commencera par **Statut : VERT**", citation \"Statut : VERT\")
# ne declenche donc rien. Comme la ligne de statut elle-meme ne contient ni
# guillemet ni caractere echappe (hors espace insecable), la valeur brute suffit.

# Evite les erreurs "illegal byte sequence" de sed/grep sur macOS avec de l'UTF-8.
export LC_ALL=C

# Espace insecable (U+00A0) en UTF-8 brut ; \xc2\xa0 n'existe pas en regex POSIX,
# donc l'octet est construit avec printf (octal, portable). Une alternative de
# groupe (et non une classe [..]) car en LC_ALL=C ce sont deux octets distincts.
NBSP=$(printf '\302\240')
# Blancs tolerables autour de ':' : espace, NBSP brut, \u00a0 echappe en JSON
# (+ etoiles markdown pour accepter "**Statut :** VERT" / "**Statut** : VERT").
SPS='( |'"$NBSP"'|\\u00[aA]0|\*)*'
# En tete de la valeur JSON brute : guillemet ouvrant, puis \n \r \t, blancs,
# etoiles et # (titre markdown "## Statut : VERT").
HEAD_RE='^"(\\n|\\r|\\t|[[:space:]]|\*|#)*'
# Espace(s) entre NON et VERT : espace, NBSP brut ou \u00a0 echappe.
NV='NON( |'"$NBSP"'|\\u00[aA]0)+VERT'
STATUS_RE="${HEAD_RE}Statut${SPS}:${SPS}(${NV}|VERT)([^A-Za-z]|\$)"

REASON='Vérification finale /dev : avant de terminer, vérifie ton statut. Si le statut est VERT, confirme que la passe finale complète (toutes les portes P1 à P6 : tests, lint/typage, build, revue technique, recette PO, vérification réelle) a été faite après la dernière modification et que le statut ne repose sur aucune hypothèse non vérifiée. Si le statut est NON VERT, confirme que les portes en échec, la recette PO et la vérification réelle ont été relancées après la dernière modification (sauf sortie pour budget atteint ou pour blocage, où les portes non relancées sont déclarées dans le compte rendu) et que le compte rendu donne l'"'"'état réel. Si c'"'"'est le cas, réponds uniquement « Vérification confirmée. ». Sinon, reprends la boucle de vérification (sans dépasser 5 tours au total ; si tu modifies quelque chose, fais commiter avec la signature des agents et repousse avant le nouveau compte rendu) et produis un nouveau compte rendu.'

# Retourne 0 si le gate doit bloquer (et a pose le marqueur), 1 sinon.
should_block() {
  local input session_id transcript rest text line marker_dir marker

  marker_dir=${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}

  # Menage : marqueurs residuels (repertoires ou anciens fichiers) de plus de
  # 7 jours, directement sous marker_dir ; find ne suit pas les liens, donc
  # rm -rf n'agit que sur ces entrees elles-memes. Jamais d'echec.
  find "$marker_dir" -mindepth 1 -maxdepth 1 -name 'dev-stop-gate-*' -mtime +7 \
    -exec rm -rf {} \; >/dev/null 2>&1

  input=$(cat 2>/dev/null) || return 1
  [ -n "$input" ] || return 1

  # session_id assaini (peut etre vide).
  session_id=$(printf '%s\n' "$input" \
    | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 \
    | tr -cd 'A-Za-z0-9_-')
  marker=""
  [ -n "$session_id" ] && marker="$marker_dir/dev-stop-gate-$session_id"

  # 1. Source du texte.
  #    - Cle last_assistant_message PRESENTE : c'est la seule source, meme si la
  #      valeur est vide ou null (alors pas de texte -> pas de statut). Le repli
  #      sur le transcript serait faux : il pourrait relire un ancien compte
  #      rendu alors que le dernier message n'en est pas un.
  #    - Cle ABSENTE (versions anciennes de Claude Code) : repli sur le transcript.
  text=""
  if printf '%s\n' "$input" | grep -Eq '"last_assistant_message"[[:space:]]*:'; then
    # Tout ce qui suit la cle sur sa ligne : la valeur commence au guillemet
    # ouvrant ; d'eventuelles cles suivantes sont sans effet (regex ancree en tete).
    text=$(printf '%s\n' "$input" \
      | sed -n 's/.*"last_assistant_message"[[:space:]]*:[[:space:]]*//p' | head -n 1)
  else
    transcript=$(printf '%s\n' "$input" \
      | sed -n 's/.*"transcript_path"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
    # Dechappe les separateurs JSON (chemins Windows "C:\\\\Users", "\/").
    transcript=$(printf '%s' "$transcript" | sed -e 's/\\\\/\\/g' -e 's/\\\//\//g')
    if [ -n "$transcript" ] && [ -f "$transcript" ]; then
      # Approximation : derniere ligne JSONL de type assistant avec un bloc texte.
      line=$(tail -n 200 "$transcript" 2>/dev/null \
        | grep -E '"type"[[:space:]]*:[[:space:]]*"assistant"' \
        | grep -E '"type"[[:space:]]*:[[:space:]]*"text"' \
        | tail -n 1)
      # Valeur (brute) du dernier bloc "text": de cette entree ; elle commence au
      # guillemet ouvrant, comme pour last_assistant_message.
      text=$(printf '%s\n' "$line" \
        | sed -n 's/.*"text"[[:space:]]*:[[:space:]]*//p' | head -n 1)
    fi
  fi

  # 2. Pas de statut EN TETE (ou texte vide/null) : ce n'est pas un compte rendu
  #    final (question, "Verification confirmee.", etc.). On rearme le gate en
  #    retirant le marqueur de la session, pour qu'un prochain /dev dans la
  #    meme session soit de nouveau controle, puis on laisse s'arreter.
  if [ -z "$text" ] || ! printf '%s\n' "$text" | grep -Eq "$STATUS_RE"; then
    # (rmdir : le marqueur est un repertoire vide ; un fichier/lien/FIFO qui
    # occuperait le chemin n'est ni ouvert ni touche.)
    if [ -n "$marker" ] && [ -d "$marker" ] && [ ! -L "$marker" ]; then
      rmdir "$marker" 2>/dev/null
    fi
    return 1
  fi

  # 3. stop_hook_active == true -> laisser s'arreter (marqueur conserve).
  if printf '%s\n' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
    return 1
  fi

  # 4. Marqueur par session (sans session_id -> laisser s'arreter).
  [ -n "$marker" ] || return 1
  mkdir -p "$marker_dir" 2>/dev/null || return 1
  # mkdir est atomique : s'il echoue (existe deja sous une forme quelconque, ou
  # erreur d'E/S) on ne bloque pas, pour ne jamais risquer un blocage repete
  # faute de pouvoir memoriser le premier.
  mkdir "$marker" 2>/dev/null || return 1

  return 0
}

if should_block; then
  printf '{"decision":"block","reason":"%s"}\n' "$REASON" 2>/dev/null
fi
exit 0
