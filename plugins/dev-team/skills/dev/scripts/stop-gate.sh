#!/usr/bin/env bash
# stop-gate.sh - hook Stop du skill /dev.
#
# Quand l'agent s'apprete a terminer avec un compte rendu final contenant une
# ligne "Statut : VERT" / "Statut : NON VERT", bloque l'arret UNE seule fois
# par session pour lui faire confirmer que toutes les verifications ont ete
# relancees apres la derniere modification.
#
# Contrat :
#   - laisser s'arreter : exit 0, rien sur stdout ;
#   - bloquer          : exit 0, stdout = {"decision":"block","reason":"..."} ;
#   - toute erreur inattendue -> laisser s'arreter. Le script sort TOUJOURS en 0.
#
# Portabilite : bash + outils POSIX (grep, sed, tr, head, tail, mkdir, printf).
# Pas de jq/python/node, pas d'options GNU-only (grep -E / sed -E uniquement
# avec des expressions POSIX ERE ; pas de \| \+ \s dans les regex).
#
# Choix de parsing JSON : on n'a pas de parseur JSON. Les champs scalaires
# (session_id, transcript_path, stop_hook_active) sont extraits par sed/grep.
# Pour last_assistant_message, on ne cherche PAS a le decoder : on garde tout
# ce qui suit la cle sur sa ligne et on y cherche la ligne de statut. C'est
# suffisant car la ligne de statut ne contient ni guillemet ni caractere
# echappe (\" ou \n) : "Statut : VERT" apparait tel quel dans le JSON, meme
# si le texte contient des \" et des \n echappes.

# Evite les erreurs "illegal byte sequence" de sed/grep sur macOS avec de l'UTF-8.
export LC_ALL=C

STATUS_RE='Statut *: *(NON VERT|VERT)'

REASON='Vérification finale /dev : avant de terminer, confirme que TOUTES les portes (tests, lint/typage, build, revue technique, recette PO) ont été relancées après la dernière modification et que le compte rendu reflète leurs dernières sorties. Si c'"'"'est le cas, réponds uniquement « Vérification confirmée. ». Sinon, reprends la boucle de vérification et produis un nouveau compte rendu.'

# Retourne 0 si le gate doit bloquer (et a pose le marqueur), 1 sinon.
should_block() {
  local input session_id transcript rest text marker_dir marker

  input=$(cat 2>/dev/null) || return 1
  [ -n "$input" ] || return 1

  # session_id assaini (peut etre vide).
  session_id=$(printf '%s\n' "$input" \
    | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 \
    | tr -cd 'A-Za-z0-9_-')
  marker_dir=${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}
  marker=""
  [ -n "$session_id" ] && marker="$marker_dir/dev-stop-gate-$session_id"

  # 1. Source du texte : last_assistant_message (non vide) sinon transcript.
  text=""
  rest=$(printf '%s\n' "$input" \
    | sed -n 's/.*"last_assistant_message"[[:space:]]*:[[:space:]]*//p' | head -n 1)
  case "$rest" in
    '"'[!'"']*) text=$rest ;;   # chaine non vide
  esac

  if [ -z "$text" ]; then
    transcript=$(printf '%s\n' "$input" \
      | sed -n 's/.*"transcript_path"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
    # Dechappe les separateurs JSON (chemins Windows "C:\\\\Users", "\/").
    transcript=$(printf '%s' "$transcript" | sed -e 's/\\\\/\\/g' -e 's/\\\//\//g')
    if [ -n "$transcript" ] && [ -f "$transcript" ]; then
      # Approximation : derniere ligne JSONL de type assistant avec un bloc texte.
      text=$(tail -n 200 "$transcript" 2>/dev/null \
        | grep -E '"type"[[:space:]]*:[[:space:]]*"assistant"' \
        | grep -E '"type"[[:space:]]*:[[:space:]]*"text"' \
        | tail -n 1)
    fi
  fi

  # 2. Pas de ligne de statut (ou texte vide) : ce n'est pas un compte rendu
  #    final (question, "Verification confirmee.", etc.). On rearme le gate en
  #    retirant le marqueur de la session, pour qu'un prochain /dev dans la
  #    meme session soit de nouveau controle, puis on laisse s'arreter.
  if [ -z "$text" ] || ! printf '%s\n' "$text" | grep -Eq "$STATUS_RE"; then
    [ -n "$marker" ] && rm -f "$marker" 2>/dev/null
    return 1
  fi

  # 3. stop_hook_active == true -> laisser s'arreter (marqueur conserve).
  if printf '%s\n' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
    return 1
  fi

  # 4. Marqueur par session (sans session_id -> laisser s'arreter).
  [ -n "$marker" ] || return 1
  mkdir -p "$marker_dir" 2>/dev/null || return 1
  [ -e "$marker" ] && return 1

  # Creation atomique (noclobber) ; si elle echoue on ne bloque pas, pour ne
  # jamais risquer un blocage repete faute de pouvoir memoriser le premier.
  ( set -C; : > "$marker" ) 2>/dev/null || return 1
  [ -f "$marker" ] || return 1

  return 0
}

if should_block; then
  printf '{"decision":"block","reason":"%s"}\n' "$REASON" 2>/dev/null
fi
exit 0
