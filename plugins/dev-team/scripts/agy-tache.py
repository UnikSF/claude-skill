#!/usr/bin/env python3
"""Lance une tache unique via `agy -p` (Antigravity) et imprime la reponse.

En mode non interactif, une action d'outil qui demande confirmation est refusee
silencieusement : agy sort en code 0 avec un avertissement sur stderr. Ce wrapper
verifie donc le code retour, `status == "SUCCESS"` (--output-format json) et les
refus sur stderr.

Codes de sortie :
  0  succes, la reponse est sur stdout
  1  sortie de agy illisible (pas du JSON) et code retour nul, ou agy introuvable
  2  statut different de SUCCESS alors que le code retour est nul
  3  une action a ete refusee par les permissions en mode non interactif
  autre  code retour non nul de agy, repris tel quel
agy est cherche dans le PATH, puis a l'emplacement Windows par defaut
(%LOCALAPPDATA%\\agy\\bin\\agy.exe).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

REFUS_RE = re.compile(
    r"(soft[- ]denied|permission[s]? (denied|required)|requires approval|not allowed|blocked by policy)",
    re.IGNORECASE,
)


def _find_agy() -> str:
    found = shutil.which("agy")
    if found:
        return found
    base = os.environ.get("LOCALAPPDATA")
    if base:
        win_default = Path(base) / "agy" / "bin" / "agy.exe"
        if win_default.is_file():
            return str(win_default)
    return ""


def main() -> int:
    parser = argparse.ArgumentParser(description="Sous-tache agy -p avec verification de statut et de refus.")
    parser.add_argument("prompt", help="Consigne a envoyer a agy")
    parser.add_argument("--model", default="", help="Slug de modele agy (ex: gemini-4-carbon-medium)")
    parser.add_argument("--effort", default="", help="Effort de raisonnement (low|medium|high|xhigh)")
    parser.add_argument("--timeout", default="5m", help="Delai --print-timeout (defaut: 5m)")
    parser.add_argument("--json", action="store_true", dest="raw_json", help="Imprimer l'enveloppe JSON complete")
    args = parser.parse_args()

    agy = _find_agy()
    if not agy:
        sys.stderr.write("[agy-tache] agy introuvable (PATH, %LOCALAPPDATA%\\agy\\bin\\agy.exe).\n")
        return 1

    cmd = [
        agy,
        "-p",
        args.prompt,
        "--output-format",
        "json",
        "--print-timeout",
        args.timeout,
    ]
    if args.model:
        cmd.extend(["--model", args.model])
    if args.effort:
        cmd.extend(["--effort", args.effort])

    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False)

    if proc.stderr and REFUS_RE.search(proc.stderr):
        sys.stderr.write("[agy-tache] Action refusee par les permissions en mode headless :\n")
        sys.stderr.write(proc.stderr)
        return 3

    try:
        data = json.loads(proc.stdout.strip()) if proc.stdout.strip() else {}
    except json.JSONDecodeError:
        sys.stderr.write(proc.stderr or proc.stdout)
        return proc.returncode or 1

    if proc.returncode != 0 or data.get("status") != "SUCCESS":
        err = data.get("error") or proc.stderr or f"status={data.get('status')}"
        sys.stderr.write(f"[agy-tache] Echec ({proc.returncode}) : {err}\n")
        return proc.returncode or 2

    if args.raw_json:
        sys.stdout.write(json.dumps(data, ensure_ascii=False) + "\n")
    else:
        sys.stdout.write(data.get("response", ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
