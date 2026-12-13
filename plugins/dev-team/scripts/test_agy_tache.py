"""Tests de agy-tache.py avec un faux `agy` place en tete du PATH (aucun reseau)."""
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("agy-tache.py")


def lancer(faux_agy, *args):
    """Execute le wrapper avec un faux agy (corps shell) ; renvoie le processus."""
    with tempfile.TemporaryDirectory() as d:
        env = dict(os.environ)
        if faux_agy is None:
            env["PATH"] = d
            env.pop("LOCALAPPDATA", None)
        else:
            p = Path(d) / "agy"
            p.write_text("#!/bin/sh\n" + faux_agy, encoding="utf-8")
            p.chmod(p.stat().st_mode | stat.S_IEXEC)
            env["PATH"] = d + os.pathsep + env.get("PATH", "")
        return subprocess.run([sys.executable, "-B", str(SCRIPT), "tache", *args],
                              capture_output=True, text=True, env=env)


@unittest.skipIf(os.name == "nt", "faux agy en shell POSIX")
class TestAgyTache(unittest.TestCase):
    def test_succes(self):
        r = lancer('echo \'{"status": "SUCCESS", "response": "bonjour"}\'\n')
        self.assertEqual((r.returncode, r.stdout), (0, "bonjour"))

    def test_statut_non_success(self):
        r = lancer('echo \'{"status": "ERROR", "error": "boum"}\'\n')
        self.assertEqual(r.returncode, 2)
        self.assertIn("boum", r.stderr)

    def test_refus_sur_stderr(self):
        r = lancer('echo "action soft-denied: permission required" >&2\n'
                   'echo \'{"status": "SUCCESS", "response": "x"}\'\n')
        self.assertEqual(r.returncode, 3)

    def test_code_retour_non_nul(self):
        r = lancer('echo \'{"status": "SUCCESS", "response": "x"}\'\nexit 7\n')
        self.assertEqual(r.returncode, 7)

    def test_agy_absent(self):
        r = lancer(None)
        self.assertEqual(r.returncode, 1)
        self.assertIn("introuvable", r.stderr)


if __name__ == "__main__":
    unittest.main()
