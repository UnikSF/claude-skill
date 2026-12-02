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

PASS=0
FAIL=0

ok()  { PASS=$((PASS + 1)); echo "PASS  $1"; }
bad() { FAIL=$((FAIL + 1)); echo "FAIL  $1 -- $2"; }

# check <nom> <block|allow> <entree-stdin> : lance le hook et verifie le resultat.
check() {
  local name=$1 expect=$2 input=$3 out rc
  out=$(printf '%s' "$input" | bash "$GATE" 2>"$WORK/stderr")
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

MSG_VERT='Bilan\n\nAvec \"guillemets\" et retours.\n\n**Statut : VERT**\n\nDetails'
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
if [ -f "$CLAUDE_PLUGIN_DATA/dev-stop-gate-s-seq" ]; then
  ok "seq 2: marqueur conserve"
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
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"Bilan\n\n**Statut : VERT**"}]}}'
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"tool_use","name":"Bash","input":{}}]}}'
} > "$T_OK"
T_NO="$WORK/t-no.jsonl"
{
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"**Statut : VERT** ancien"}]}}'
  printf '%s\n' '{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"Quelle base de donnees ?"}]}}'
} > "$T_NO"

check "transcript avec statut (sans last_assistant_message) -> blocage" block \
  "{\"session_id\":\"s-t1\",\"transcript_path\":\"$T_OK\",\"stop_hook_active\":false}"
check "transcript, last_assistant_message vide -> blocage" block \
  "{\"session_id\":\"s-t3\",\"transcript_path\":\"$T_OK\",\"last_assistant_message\":\"\"}"
check "transcript sans statut dans le dernier message -> pas de blocage" allow \
  "{\"session_id\":\"s-t2\",\"transcript_path\":\"$T_NO\",\"stop_hook_active\":false}"
check "transcript introuvable -> pas de blocage" allow \
  "{\"session_id\":\"s-t4\",\"transcript_path\":\"$WORK/absent.jsonl\"}"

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
if [ -f "$CLAUDE_PLUGIN_DATA/dev-stop-gate-abc" ]; then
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
    if [ "$rc" -eq 0 ] && [ -f "$NEWDIR/dev-stop-gate-s-new" ]; then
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
    if [ "$rc" -eq 0 ] && [ -f "$WORK/tmpdir/dev-stop-gate-s-tmp" ]; then
      ok "repli sur TMPDIR sans CLAUDE_PLUGIN_DATA"
    else
      bad "repli TMPDIR" "rc=$rc, marqueur absent"
    fi ;;
  *) bad "repli TMPDIR" "blocage attendu, sortie: '$out'" ;;
esac

echo
echo "Resultat : $PASS PASS, $FAIL FAIL (python3: $([ "$HAVE_PY" -eq 1 ] && echo oui || echo non, validation JSON sautee))"
[ "$FAIL" -eq 0 ]
