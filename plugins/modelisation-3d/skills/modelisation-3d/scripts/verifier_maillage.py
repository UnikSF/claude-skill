# -*- coding: utf-8 -*-
"""Vérifie un maillage 3D avec trimesh et renvoie un code d'erreur s'il y a un problème.

  py verifier_maillage.py modele.glb [--sol] [--axe y] [--roblox] [--marge 0.002] [--json]

Formats : .glb .gltf .obj .stl .ply .off (pas .fbx : exporter en .glb d'abord).
Contrôles, par pièce (objet nommé) puis pour l'ensemble :
  - boîte englobante et dimensions (affichées) ;
  - maillage étanche (watertight) ;
  - normales cohérentes et tournées vers l'extérieur (volume positif) ;
  - faces dégénérées (aire nulle) ;
  - pièces qui se chevauchent : sommets d'une pièce plus profonds que `--marge` dans une autre pièce étanche ;
  - `--sol` : rien sous z = 0 (axe vertical Z) ou y = 0 avec `--axe y`.
  - `--roblox` : au plus 20 000 triangles par pièce (limite d'une MeshPart).
Codes de sortie : 0 = aucun problème, 1 = problèmes trouvés, 2 = fichier illisible ou dépendance absente.
Dépendances : `py -m pip install --user trimesh numpy rtree`.
"""
import argparse, json, os, sys

if hasattr(sys.stdout, "reconfigure"):          # accents corrects dans la console Windows
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

try:
    import numpy as np
    import trimesh
except ImportError as e:
    print(f"ERREUR : dépendance absente ({e.name}). Installer : py -m pip install --user trimesh numpy rtree")
    sys.exit(2)


def pieces(chemin):
    """{nom: Trimesh} dans le repère du monde (transformations de la scène appliquées)."""
    scene = trimesh.load(chemin, force="scene")
    out = {}
    for nom in scene.graph.nodes_geometry:
        T, geom = scene.graph[nom]
        m = scene.geometry[geom]
        if not isinstance(m, trimesh.Trimesh) or len(m.faces) == 0:
            continue
        m = m.copy(); m.apply_transform(T)
        # Souder par position : les .glb à arêtes vives (Sculta, Blender) dupliquent les sommets
        # pour leurs normales et UV, ce qui faisait croire à des trous.
        m.merge_vertices(merge_tex=True, merge_norm=True)
        cle, k = str(nom), 2
        while cle in out:
            cle = f"{nom}#{k}"; k += 1
        out[cle] = m
    return out


LIMITE_ROBLOX = 20000  # triangles par MeshPart


def verifier(chemin, marge=0.002, sol=False, axe="z", roblox=False):
    pb, infos = [], []
    P = pieces(chemin)
    if not P:
        return ["aucun maillage dans le fichier"], infos
    tout = trimesh.util.concatenate(list(P.values()))
    lo, hi = tout.bounds
    infos.append(f"{len(P)} pièce(s), {len(tout.faces)} triangles ; boîte {np.round(lo, 4).tolist()} -> {np.round(hi, 4).tolist()}"
                 f" ; dimensions {np.round(hi - lo, 4).tolist()}")
    infos.append("pièce la plus lourde : %s (%d triangles)" % max(((n, len(m.faces)) for n, m in P.items()), key=lambda t: t[1]))
    for nom, m in P.items():
        if roblox and len(m.faces) > LIMITE_ROBLOX:
            pb.append(f"{nom} : {len(m.faces)} triangles, plus que la limite Roblox de {LIMITE_ROBLOX} par MeshPart")
        if not m.is_watertight:
            pb.append(f"{nom} : maillage non étanche (trous ou arêtes ouvertes)")
        if not m.is_winding_consistent:
            pb.append(f"{nom} : normales incohérentes (faces retournées les unes par rapport aux autres)")
        elif m.is_watertight and m.volume < 0:
            pb.append(f"{nom} : normales inversées (tournées vers l'intérieur, volume {m.volume:.6g})")
        nulles = int((m.area_faces < 1e-12).sum())
        if nulles:
            pb.append(f"{nom} : {nulles} face(s) dégénérée(s) (aire nulle)")
    noms = list(P)
    for i, a in enumerate(noms):                # chevauchements entre pièces
        for b in noms[i + 1:]:
            A, B = P[a], P[b]
            if np.any(A.bounds[1] < B.bounds[0]) or np.any(B.bounds[1] < A.bounds[0]):
                continue
            for x, y in ((A, B), (B, A)):
                if not (y.is_watertight and y.volume > 0):
                    continue
                # sommets + points tirés sur la surface (deux cubes décalés n'ont aucun sommet l'un dans l'autre)
                surf, _ = trimesh.sample.sample_surface(x, 3000, seed=0)
                pts = np.vstack([x.vertices, surf])
                if len(pts) > 8000:
                    pts = pts[np.random.default_rng(0).choice(len(pts), 8000, replace=False)]
                dedans = y.contains(pts)
                if dedans.any():
                    prof = trimesh.proximity.signed_distance(y, pts[dedans]).max()
                    if prof > marge:
                        pb.append(f"{a} et {b} se chevauchent ({int(dedans.sum())} point(s) dedans, jusqu'à {prof:.4f} de profondeur)")
                        break
    if sol:
        k = {"x": 0, "y": 1, "z": 2}[axe]
        if lo[k] < -marge:
            pb.append(f"l'objet passe sous le sol ({axe} min = {lo[k]:.4f})")
    return pb, infos


def main():
    ap = argparse.ArgumentParser(description="Vérifie un maillage 3D (trimesh).")
    ap.add_argument("fichier")
    ap.add_argument("--marge", type=float, default=0.002, help="profondeur tolérée entre pièces, en unités du fichier")
    ap.add_argument("--sol", action="store_true", help="refuse ce qui passe sous le sol")
    ap.add_argument("--axe", choices="xyz", default="z", help="axe vertical pour --sol (défaut z)")
    ap.add_argument("--roblox", action="store_true", help="refuse une pièce de plus de 20 000 triangles (limite d'une MeshPart Roblox)")
    ap.add_argument("--json", action="store_true", help="sortie JSON")
    a = ap.parse_args()
    if not os.path.isfile(a.fichier):
        print(f"ERREUR : fichier introuvable : {a.fichier}"); sys.exit(2)
    try:
        pb, infos = verifier(a.fichier, a.marge, a.sol, a.axe, a.roblox)
    except Exception as e:
        print(f"ERREUR : lecture impossible ({type(e).__name__} : {e})"); sys.exit(2)
    if a.json:
        print(json.dumps({"fichier": a.fichier, "problemes": pb, "infos": infos}, ensure_ascii=False, indent=1))
    else:
        for l in infos: print(l)
        for l in pb: print("PROBLÈME : " + l)
        print("OK" if not pb else f"{len(pb)} problème(s)")
    sys.exit(1 if pb else 0)


if __name__ == "__main__":
    main()
