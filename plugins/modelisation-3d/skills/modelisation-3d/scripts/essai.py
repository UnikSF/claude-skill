# -*- coding: utf-8 -*-
"""Auto-test des deux scripts : py essai.py [chemin_blender]

Crée un cube et un modèle à défauts volontaires dans un dossier temporaire au nom accentué avec espaces, vérifie
les codes de verifier_maillage.py, puis, si Blender est trouvé, les 4 vues de rendu_4_vues.py. Affiche OK ou l'échec.
"""
import os, shutil, subprocess, sys, tempfile

import numpy as np
import trimesh

ICI = os.path.dirname(os.path.abspath(__file__))
BLENDER = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("BLENDER", "D:/point/outils/blender-5.3.1-windows-x64/blender.exe")
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def lancer(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return p.returncode, p.stdout + p.stderr


def main():
    d = tempfile.mkdtemp(prefix="essai 3D éàç ")
    err = []
    try:
        trimesh.Scene({"cube": trimesh.creation.box((1, 1, 1))}).export(os.path.join(d, "cube.glb"))
        a = trimesh.creation.box((1, 1, 1)); b = trimesh.creation.box((1, 1, 1)); b.apply_translation((0.5, 0, 0))
        c = trimesh.creation.icosphere(); c.invert(); c.apply_translation((3, 0, 0))
        o = trimesh.creation.box((1, 1, 1)); o.update_faces(np.arange(len(o.faces))[2:]); o.apply_translation((-3, 0, 0))
        defaut = os.path.join(d, "défaut volontaire.glb")
        trimesh.Scene({"bloc_a": a, "bloc_b": b, "boule_retournee": c, "boite_ouverte": o}).export(defaut)
        v = os.path.join(ICI, "verifier_maillage.py")
        code, out = lancer([sys.executable, v, os.path.join(d, "cube.glb")])
        if code != 0: err.append("cube : code %d au lieu de 0\n%s" % (code, out))
        code, out = lancer([sys.executable, v, defaut])
        if code != 1: err.append("défauts : code %d au lieu de 1" % code)
        for mot in ("non étanche", "normales inversées", "se chevauchent"):
            if mot not in out: err.append("défauts : « %s » non détecté" % mot)
        code, _ = lancer([sys.executable, v, os.path.join(d, "absent.glb")])
        if code != 2: err.append("fichier absent : code %d au lieu de 2" % code)
        if os.path.isfile(BLENDER):
            sortie = os.path.join(d, "rendus cube")
            code, out = lancer([BLENDER, "-b", "-P", os.path.join(ICI, "rendu_4_vues.py"), "--", os.path.join(d, "cube.glb"), sortie])
            faites = [n for n in ("face", "profil", "dessus", "trois_quarts") if os.path.isfile(os.path.join(sortie, n + ".png"))]
            if code != 0 or len(faites) != 4: err.append("rendu : code %d, %d vue(s)\n%s" % (code, len(faites), out[-800:]))
        else:
            print("Blender introuvable (%s) : rendu_4_vues.py non testé" % BLENDER)
    finally:
        shutil.rmtree(d, ignore_errors=True)
    print("OK" if not err else "ÉCHEC :\n- " + "\n- ".join(err))
    sys.exit(1 if err else 0)


main()
