#!/usr/bin/env bash
# test-stop-gate.sh - tests autonomes de stop-gate.sh.
# Usage : bash test-stop-gate.sh   (code de sortie != 0 si un cas echoue)

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
GATE="$HERE/stop-gate.sh"

WORK=$(mktemp -d 2>/dev/null) || { echo "mktemp impossible" >&2; exit 1; }
trap 'rm -rf "$WORK"' EXIT
export CLAUDE_PLUGIN_DATA="$WORK/data"

HAVE_PY=0
command -v python3 >/dev/null 2>&1 && HAVE_PY=1

# Garde-fou : un hook qui se bloquerait (ex. ouverture d'une FIFO) fait echouer le cas.
if command -v timeout >/dev/null 2>&1; then
  GUARD="timeout 10"
else
  GUARD=""
fi

PASS=0
FAIL=0
SKIP=0

ok()  { PASS=$((PASS + 1)); echo "PASS  $1"; }
skip() { SKIP=$((SKIP + 1)); echo "SKIP  $1"; }
bad() { FAIL=$((FAIL + 1)); echo "FAIL  $1 -- $2"; }

# check <nom> <block|allow> <entree-stdin> : lance le hook et verifie le resultat.
check() {
  local name=$1 expect=$2 input=$3 out rc
  out=$(printf '%s' "$input" | $GUARD bash "$GATE" 2>"$WORK/stderr")
  rc=$?
  if [ "$rc" -ne 0 ]; then
    bad "$name" "code de sortie $rc (attendu 0)"
    return
  fi
  if [ "$expect" = block ]; then
    case "$out" in
      *'"decision":"block"'*) ;;
      *) bad "$name" "blocage attendu, sortie: '$out'"; return ;;
    esac
    if [ "$HAVE_PY" -eq 1 ]; then
      if ! printf '%s' "$out" | python3 -m json.tool >/dev/null 2>&1; then
        bad "$name" "JSON invalide: $out"
        return
      fi
    fi
    ok "$name"
  else
    if [ -n "$out" ]; then
      bad "$name" "aucun blocage attendu, sortie: '$out'"
      return
    fi
    ok "$name"
  fi
}

# NB (tour 3) : le statut n'est reconnu qu'EN TETE du message ; MSG_VERT (jadis
# "Bilan ... **Statut : VERT** ...") est donc reecrit avec le statut en premiere ligne.
MSG_VERT='**Statut : VERT**\n\nBilan avec \"guillemets\" et retours.\n\nDetails'
MSG_NONVERT='**Statut : NON VERT**\n- lint en echec'
MSG_NONE='Une question pour la phase 1 : quel framework ?'

json() { # json <session> <last_assistant_message-brut> [stop_hook_active]
  printf '{"session_id":"%s","transcript_path":"/nonexistent","stop_hook_active":%s,"last_assistant_message":"%s"}' \
    "$1" "${3:-false}" "$2"
}

# --- Cas de base ---
check "stop_hook_active=true + statut -> pas de blocage" allow "$(json s-active "$MSG_VERT" true)"
check "message sans statut -> pas de blocage" allow "$(json s-nostatus "$MSG_NONE")"
check "1er arret avec Statut VERT -> blocage" block "$(json s-1 "$MSG_VERT")"
check "2e arret meme session -> pas de blocage" allow "$(json s-1 "$MSG_VERT")"
check "autre session avec NON VERT -> blocage" block "$(json s-2 "$MSG_NONVERT")"
check "statut sans ** -> blocage" block "$(json s-plain 'Statut: VERT')"
check "JSON pretty-printe (multi-lignes) -> blocage" block \
"{
  \"session_id\": \"s-pretty\",
  \"stop_hook_active\": false,
  \"last_assistant_message\": \"$MSG_VERT\"
}"

# stop_hook_active ne doit pas consommer le marqueur : la session s-active peut encore bloquer.
check "stop_hook_active n'a pas pose de marqueur" block "$(json s-active "$MSG_VERT")"

# --- Rearmement : sequence dans une meme session ---
check "seq 1: statut -> blocage" block "$(json s-seq "$MSG_VERT")"
check "seq 2: statut + stop_hook_active=true -> passe" allow "$(json s-seq "$MSG_VERT" true)"
if [ -d "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-seq" ]; then
  ok "seq 2: marqueur (repertoire) conserve"
else
  bad "seq 2" "marqueur retire a tort"
fi
check "seq 3: message sans statut (stop_hook_active=true) -> passe" allow \
  "$(json s-seq 'Verification confirmee.' true)"
if [ ! -e "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-seq" ]; then
  ok "seq 3: marqueur retire"
else
  bad "seq 3" "marqueur toujours present"
fi
check "seq 4: nouveau statut -> blocage a nouveau" block "$(json s-seq "$MSG_NONVERT")"
check "seq 5: statut repete sans message intermediaire -> passe" allow "$(json s-seq "$MSG_VERT")"
check "seq 6: message vide (sans statut) rearme aussi" allow "$(json s-seq '' true)"
check "seq 7: re-blocage apres rearmement par message vide" block "$(json s-seq "$MSG_VERT")"
check "seq 8: sans session_id, message sans statut -> passe" allow "{\"last_assistant_message\":\"ok\"}"

# --- Transcript ---
T_OK="$WORK/t-ok.jsonl"
{
  printf '%s\n' '{"type":"user","message":{"role":"user","content":"go"}}'
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"debut"}]}}'
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"**Statut : VERT**\n\nBilan"}]}}'
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"tool_use","name":"Bash","input":{}}]}}'
} > "$T_OK"
T_NO="$WORK/t-no.jsonl"
{
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"**Statut : VERT** ancien"}]}}'
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"Quelle base de donnees ?"}]}}'
} > "$T_NO"

check "transcript avec statut (sans last_assistant_message) -> blocage" block \
  "{\"session_id\":\"s-t1\",\"transcript_path\":\"$T_OK\",\"stop_hook_active\":false}"
# CHANGE (tour 3) : jadis "blocage" (repli transcript) ; la cle last_assistant_message
# etant presente mais vide, il n'y a plus de repli -> pas de blocage.
check "transcript + last_assistant_message vide -> pas de blocage (ancien: blocage)" allow \
  "{\"session_id\":\"s-t3\",\"transcript_path\":\"$T_OK\",\"last_assistant_message\":\"\"}"
check "transcript sans statut dans le dernier message -> pas de blocage" allow \
  "{\"session_id\":\"s-t2\",\"transcript_path\":\"$T_NO\",\"stop_hook_active\":false}"
check "transcript introuvable -> pas de blocage" allow \
  "{\"session_id\":\"s-t4\",\"transcript_path\":\"$WORK/absent.jsonl\"}"

# --- Tour 3 : statut uniquement en tete du message ---
check "statut mentionne en milieu de message (phase 1) -> pas de blocage" allow \
  "$(json s-mid 'Mon compte rendu commencera par **Statut : VERT** une fois fini.')"
check "citation \\\"Statut : VERT\\\" en milieu -> pas de blocage" allow \
  "$(json s-quote 'Il affichera \"Statut : VERT\" plus tard.')"
check "citation \\\"Statut : VERT\\\" en tete (guillemet) -> pas de blocage" allow \
  "$(json s-quote2 '\"Statut : VERT\" est ce que je dirai.')"
check "statut sur 2e ligne -> pas de blocage" allow \
  "$(json s-line2 'Intro\n**Statut : VERT**')"
check "\"Statut : VERTU\" (mot colle) -> pas de blocage" allow \
  "$(json s-vertu '**Statut : VERTUEUX**')"
check "**Statut :** VERT en tete -> blocage" block "$(json s-star '**Statut :** VERT\n\nBilan')"
check "message commencant par \\n\\n**Statut : NON VERT** -> blocage" block \
  "$(json s-nl '\n\n**Statut : NON VERT**\nreste')"
NB=$(printf '\302\240')
check "espace insecable UTF-8 brut avant ':' -> blocage" block "$(json s-nbsp1 "**Statut${NB}: VERT**")"
check "espace insecable UTF-8 brut apres ':' -> blocage" block "$(json s-nbsp2 "**Statut :${NB}VERT**")"
check "espace insecable \\u00a0 echappe -> blocage" block "$(json s-nbsp3 '**Statut\u00a0: VERT**')"
check "espace insecable \\u00A0 apres ':' -> blocage" block "$(json s-nbsp4 '**Statut :\u00A0NON VERT**')"

# --- Tour 3 : cle last_assistant_message et repli transcript ---
check "last_assistant_message null (+ transcript avec statut) -> pas de blocage" allow \
  "{\"session_id\":\"s-null\",\"transcript_path\":\"$T_OK\",\"last_assistant_message\":null}"
if [ ! -e "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-null" ]; then
  ok "last_assistant_message null : pas de repli transcript (aucun marqueur)"
else
  bad "null sans repli" "marqueur cree"
fi
check "last_assistant_message suivi d'autres cles -> blocage" block \
  "{\"last_assistant_message\":\"**Statut : VERT**\\n\\nok\",\"session_id\":\"s-keys\",\"stop_hook_active\":false}"
check "last_assistant_message suivi de cles, sans statut en tete -> pas de blocage" allow \
  "{\"last_assistant_message\":\"Hello\",\"session_id\":\"s-keys2\",\"note\":\"**Statut : VERT**\"}"

# Chemin Windows (backslashes doubles en JSON) : fichier nomme avec de vrais backslashes.
WINF="$WORK/C:\\dir\\t.jsonl"
if cp "$T_OK" "$WINF" 2>/dev/null && [ -f "$WINF" ]; then
  check "transcript_path Windows C:\\... (cle absente) -> blocage" block \
    "{\"session_id\":\"s-win\",\"transcript_path\":\"$WORK/C:\\\\dir\\\\t.jsonl\"}"
  rm -f "$WINF"
else
  skip "transcript_path Windows : fichier C:\\dir\\t.jsonl non creable sur ce systeme de fichiers"
fi

T_MID="$WORK/t-mid.jsonl"
printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"Je vais finir par **Statut : VERT** bientot"}]}}' > "$T_MID"
check "transcript dont le dernier message cite le statut en milieu -> pas de blocage" allow \
  "{\"session_id\":\"s-tmid\",\"transcript_path\":\"$T_MID\"}"

# --- Tour 3 : marqueurs preexistants non reguliers (jamais d'attente ni d'echec) ---
mkdir -p "$CLAUDE_PLUGIN_DATA"
if ln -s "$WORK/nowhere" "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-dangling" 2>/dev/null; then
  check "marqueur = lien symbolique pendouillant -> pas de blocage" allow "$(json s-dangling "$MSG_VERT")"
else
  skip "lien symbolique indisponible"
fi
if mkfifo "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-fifo" 2>/dev/null; then
  check "marqueur = FIFO -> pas de blocage, sans attente" allow "$(json s-fifo "$MSG_VERT")"
else
  skip "mkfifo indisponible"
fi

# --- Tour 5 : marqueur-repertoire (occupants non repertoire) ---
: > "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-file"
check "marqueur = fichier regulier preexistant -> pas de blocage" allow "$(json s-file "$MSG_VERT")"
if [ -f "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-file" ] && [ ! -s "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-file" ]; then
  ok "fichier occupant le chemin laisse intact"
else
  bad "fichier occupant" "modifie ou supprime"
fi

# --- Tour 3/5 : menage des vieux marqueurs (fichiers ET repertoires) ---
CLEAN="$WORK/clean"
mkdir -p "$CLEAN" "$CLEAN/dev-stop-gate-vieux-dir" "$CLEAN/dev-stop-gate-recent-dir" "$WORK/outside"
: > "$CLEAN/dev-stop-gate-vieux-fichier"
: > "$CLEAN/autre-fichier"
: > "$WORK/outside/precieux"
ln -s "$WORK/outside" "$CLEAN/dev-stop-gate-lien" 2>/dev/null
touch -t 202001010000 "$CLEAN/dev-stop-gate-vieux-dir" "$CLEAN/dev-stop-gate-vieux-fichier" "$CLEAN/autre-fichier" 2>/dev/null
printf '%s' '' | CLAUDE_PLUGIN_DATA="$CLEAN" bash "$GATE" >/dev/null 2>&1
rc=$?
if [ "$rc" -eq 0 ] && [ ! -e "$CLEAN/dev-stop-gate-vieux-dir" ] && [ ! -e "$CLEAN/dev-stop-gate-vieux-fichier" ] \
   && [ -d "$CLEAN/dev-stop-gate-recent-dir" ] && [ -e "$CLEAN/autre-fichier" ] && [ -e "$WORK/outside/precieux" ]; then
  ok "menage : vieux marqueurs (repertoire et fichier) supprimes ; recents, autres fichiers et cibles de liens conserves"
else
  bad "menage" "rc=$rc ; contenu: $(ls "$CLEAN" | tr '\n' ' ')"
fi

# --- Tour 5 : variantes de statut ---
check "## Statut : VERT (titre markdown) -> blocage" block "$(json s-h2 '## Statut : VERT\n\nBilan')"
check "# Statut : NON VERT (titre markdown) -> blocage" block "$(json s-h1 '#   Statut : NON VERT')"
check "NBSP UTF-8 brut entre NON et VERT -> blocage" block "$(json s-nv1 "**Statut : NON${NB}VERT**")"
check "\\u00a0 entre NON et VERT -> blocage" block "$(json s-nv2 '**Statut : NON\u00a0VERT**')"
check "NONVERT colle -> pas de blocage" allow "$(json s-nv3 '**Statut : NONVERT**')"

# --- Entrees degradees ---
check "entree vide -> pas de blocage" allow ""
check "JSON invalide -> pas de blocage" allow "{ceci n'est pas du json"
check "binaire/garbage -> pas de blocage" allow "$(printf '\001\002\377\376')"
check "session_id absent -> pas de blocage" allow \
  "{\"last_assistant_message\":\"$MSG_VERT\"}"
check "session_id vide/assaini a vide -> pas de blocage" allow \
  "{\"session_id\":\"../\",\"last_assistant_message\":\"$MSG_VERT\"}"

# session_id avec caracteres dangereux : assaini, marqueur reste dans le dossier.
check "session_id avec ../ assaini -> blocage" block \
  "{\"session_id\":\"a/../b c\",\"last_assistant_message\":\"$MSG_VERT\"}"
if [ -d "$CLAUDE_PLUGIN_DATA/dev-stop-gate-abc" ]; then
  ok "marqueur assaini cree dans le dossier de donnees"
else
  bad "marqueur assaini" "dev-stop-gate-abc absent de $CLAUDE_PLUGIN_DATA"
fi

# --- Environnement ---
BLOCKED_DIR="$WORK/afile"
: > "$BLOCKED_DIR"
out=$(printf '%s' "$(json s-ro "$MSG_VERT")" | CLAUDE_PLUGIN_DATA="$BLOCKED_DIR/sub" bash "$GATE" 2>/dev/null)
rc=$?
if [ "$rc" -eq 0 ] && [ -z "$out" ]; then
  ok "dossier de marqueur inutilisable -> pas de blocage, exit 0"
else
  bad "dossier inutilisable" "rc=$rc out='$out'"
fi

NEWDIR="$WORK/nested/new/dir"
out=$(printf '%s' "$(json s-new "$MSG_VERT")" | CLAUDE_PLUGIN_DATA="$NEWDIR" bash "$GATE" 2>/dev/null)
rc=$?
case "$out" in
  *'"decision":"block"'*)
    if [ "$rc" -eq 0 ] && [ -d "$NEWDIR/dev-stop-gate-s-new" ]; then
      ok "dossier de donnees cree si besoin"
    else
      bad "dossier cree" "rc=$rc, marqueur absent"
    fi ;;
  *) bad "dossier cree" "blocage attendu, sortie: '$out'" ;;
esac

out=$(printf '%s' "$(json s-tmp "$MSG_VERT")" | env -u CLAUDE_PLUGIN_DATA TMPDIR="$WORK/tmpdir" bash "$GATE" 2>/dev/null)
rc=$?
case "$out" in
  *'"decision":"block"'*)
    if [ "$rc" -eq 0 ] && [ -d "$WORK/tmpdir/dev-stop-gate-s-tmp" ]; then
      ok "repli sur TMPDIR sans CLAUDE_PLUGIN_DATA"
    else
      bad "repli TMPDIR" "rc=$rc, marqueur absent"
    fi ;;
  *) bad "repli TMPDIR" "blocage attendu, sortie: '$out'" ;;
esac

echo
echo "Resultat : $PASS PASS, $FAIL FAIL, $SKIP SKIP (python3: $([ "$HAVE_PY" -eq 1 ] && echo oui || echo non, validation JSON sautee))"
[ "$FAIL" -eq 0 ]
