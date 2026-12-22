#!/usr/bin/env python3
"""Tests de archi.py : `py test_archi.py`. Dossier temporaire accentué, rien n'est écrit ailleurs."""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ARCHI = Path(__file__).resolve().parent / "archi.py"


def run(cwd, *args):
    p = subprocess.run([sys.executable, str(ARCHI), *args], cwd=cwd, capture_output=True,
                       text=True, encoding="utf-8")
    return p.returncode, p.stdout + p.stderr


def ecrire(chemin, texte):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(texte, encoding="utf-8", newline="\n")


def main():
    with tempfile.TemporaryDirectory(prefix="archi_é_") as tmp:
        racine = Path(tmp) / "projet été"
        racine.mkdir()
        ag = racine / "équipe" / "agents" / "modeleur"

        # nouveau : crée, idempotent, ne touche pas aux fichiers existants
        code, out = run(racine, "nouveau", str(ag), "--role", "Fait des formes")
        assert code == 0, out
        for f in ("AGENT.md", "ETAT.md", "_tmp", "travail"):
            assert (ag / f).exists(), f
        assert "role: Fait des formes" in (ag / "AGENT.md").read_text(encoding="utf-8")
        assert "_tmp/" in (racine / ".gitignore").read_text(encoding="utf-8").splitlines()
        ecrire(ag / "ETAT.md", (ag / "ETAT.md").read_text(encoding="utf-8").replace("<tâche", "ma tâche"))
        avant = (ag / "ETAT.md").read_text(encoding="utf-8")
        code, out = run(racine, "nouveau", str(ag))
        assert code == 0 and "existe déjà" in out, out
        assert (ag / "ETAT.md").read_text(encoding="utf-8") == avant
        assert (racine / ".gitignore").read_text(encoding="utf-8").count("_tmp/") == 1

        # table
        code, out = run(racine)
        assert code == 0 and "modeleur" in out and "libre" in out and "Fait des formes" in out, out

        # verifier : OK sur un agent neuf
        code, out = run(racine, "verifier")
        assert code == 0 and out.strip() == "OK", out

        # verifier : erreurs attendues
        ecrire(ag / "_tmp" / "brouillon.txt", "x")  # statut libre : _tmp doit être vide
        code, out = run(racine, "verifier")
        assert code == 1 and "_tmp" in out, out
        os.remove(ag / "_tmp" / "brouillon.txt")

        agent_md = (ag / "AGENT.md").read_text(encoding="utf-8")
        ecrire(ag / "AGENT.md", agent_md + "\n" * 90)
        code, out = run(racine, "verifier")
        assert code == 1 and "lignes (au plus 80)" in out, out
        ecrire(ag / "AGENT.md", agent_md.replace("## Outils", "## Autre"))
        code, out = run(racine, "verifier")
        assert code == 1 and "« ## Outils » absente" in out, out
        ecrire(ag / "AGENT.md", agent_md.replace("- `<chemin>` : <pourquoi>", "- `introuvable/x.md` : test"))
        code, out = run(racine, "verifier")
        assert code == 1 and "introuvable/x.md" in out, out
        ecrire(ag / "AGENT.md", agent_md.replace("- `<chemin>` : <pourquoi>", "- `ETAT.md` : ok"))
        ecrire(ag / "AGENT.md", (ag / "AGENT.md").read_text(encoding="utf-8").replace("lance_par: <qui", "lance_par: \n#<qui"))
        code, out = run(racine, "verifier")
        assert code == 1 and "lance_par" in out, out
        ecrire(ag / "AGENT.md", agent_md)

        etat = (ag / "ETAT.md").read_text(encoding="utf-8")
        ecrire(ag / "ETAT.md", etat.replace("statut: libre", "statut: nimporte"))
        code, out = run(racine, "verifier")
        assert code == 1 and "statut inconnu" in out, out
        ecrire(ag / "ETAT.md", etat + "\n" * 40)
        code, out = run(racine, "verifier")
        assert code == 1 and "au plus 30" in out, out
        os.remove(ag / "ETAT.md")
        code, out = run(racine, "verifier")
        assert code == 1 and "ETAT.md absent" in out, out
        ecrire(ag / "ETAT.md", etat)

        # purger : _tmp vidé, travail gardé si non validé
        ecrire(ag / "_tmp" / "a" / "b.txt", "x")
        ecrire(ag / "travail" / "retours.md", "x")
        sentinelle = racine / "livrable.glb"
        ecrire(sentinelle, "projet")
        code, out = run(racine, "purger", str(ag))
        assert code == 0, out
        assert not list((ag / "_tmp").iterdir())
        assert (ag / "travail" / "retours.md").exists()
        assert sentinelle.exists() and (ag / "AGENT.md").exists() and (ag / "ETAT.md").exists()

        # purger : validé vide aussi travail
        ecrire(ag / "ETAT.md", etat.replace("statut: libre", "statut: validé"))
        code, out = run(racine, "purger", str(ag))
        assert code == 0, out
        assert not list((ag / "travail").iterdir())
        assert sentinelle.exists() and (ag / "AGENT.md").exists()
        code, out = run(racine, "verifier")
        assert code == 0, out
        ecrire(ag / "ETAT.md", etat)

        # purger : refus hors dossier d'agent
        autre = racine / "pas_un_agent"
        ecrire(autre / "_tmp" / "garde.txt", "x")
        code, out = run(racine, "purger", str(autre))
        assert code == 1 and (autre / "_tmp" / "garde.txt").exists(), out
        code, out = run(racine, "purger", str(racine))
        assert code == 1, out

        # purger : un _tmp qui est un lien vers l'extérieur n'est jamais suivi
        dehors = Path(tmp) / "dehors"
        ecrire(dehors / "precieux.txt", "x")
        (ag / "_tmp").rmdir()
        lien_ok = True
        try:
            os.symlink(dehors, ag / "_tmp", target_is_directory=True)
        except (OSError, NotImplementedError):
            lien_ok = False
            if os.name == "nt":  # jonction : pas besoin de droits admin
                r = subprocess.run(["cmd", "/c", "mklink", "/J", str(ag / "_tmp"), str(dehors)],
                                   capture_output=True)
                lien_ok = r.returncode == 0
        if lien_ok:
            code, out = run(racine, "purger", str(ag))
            assert code == 1 and (dehors / "precieux.txt").exists(), out
            # lien à l'intérieur d'un _tmp réel : le lien part, la cible reste
            os.rmdir(ag / "_tmp") if os.path.isdir(ag / "_tmp") else None
            (ag / "_tmp").mkdir(exist_ok=True)
            try:
                os.symlink(dehors, ag / "_tmp" / "lien", target_is_directory=True)
            except (OSError, NotImplementedError):
                subprocess.run(["cmd", "/c", "mklink", "/J", str(ag / "_tmp" / "lien"), str(dehors)],
                               capture_output=True)
            code, out = run(racine, "purger", str(ag))
            assert code == 0 and (dehors / "precieux.txt").exists(), out
            assert not (ag / "_tmp" / "lien").exists()
        else:
            print("(test des liens sauté : impossible d'en créer ici)")

    print("OK : tous les tests passent")


if __name__ == "__main__":
    main()
