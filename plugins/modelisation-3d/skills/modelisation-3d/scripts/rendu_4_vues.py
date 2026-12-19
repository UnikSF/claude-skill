# -*- coding: utf-8 -*-
"""Rendu de contrôle en 4 vues PNG (face, profil, dessus, 3/4), Blender sans interface.

  blender -b -P rendu_4_vues.py -- <modele.blend|.glb|.gltf|.fbx|.obj|.stl> <dossier_sortie> [--taille 900] [--reference 1.0]

Chaque image montre : une grille au sol (carreaux de 10 cm et 1 m), les axes X rouge / Y vert / Z bleu de 1 m depuis
l'origine, et un cube de référence de `--reference` mètres (1 m par défaut), posé à côté du modèle, pour juger la taille.
Moteur Workbench (rapide, sans carte graphique dédiée), vues orthographiques sauf la 3/4.
Repère Blender : Z vertical, avant du modèle vers -Y (vue « face » = caméra à -Y). Un .glb (Y vertical) est converti
par l'import de Blender.
Sortie : <dossier>/face.png, profil.png, dessus.png, trois_quarts.png, et une ligne « OK : ... » ou « ERREUR : ... ».
Code de sortie : 0 si les 4 images existent, 1 sinon.
"""
import math, os, sys

import bpy
from mathutils import Vector

try:                                    # sortie UTF-8 (chemins avec accents) dans la console Windows
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    pos, opt, i = [], {"taille": 900, "reference": 1.0}, 0
    while i < len(a):
        if a[i].startswith("--"):
            opt[a[i][2:]] = float(a[i + 1]); i += 2
        else:
            pos.append(a[i]); i += 1
    if len(pos) != 2:
        print("ERREUR : usage : blender -b -P rendu_4_vues.py -- <modele> <dossier_sortie> [--taille 900] [--reference 1.0]")
        sys.exit(1)
    return os.path.abspath(pos[0]), os.path.abspath(pos[1]), int(opt["taille"]), float(opt["reference"])


def charger(chemin):
    ext = os.path.splitext(chemin)[1].lower()
    if ext == ".blend":
        bpy.ops.wm.open_mainfile(filepath=chemin)
        for o in list(bpy.data.objects):           # on garde la géométrie, pas les caméras ni les lumières du fichier
            if o.type in ("CAMERA", "LIGHT"):
                bpy.data.objects.remove(o)
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    imp = {".glb": lambda: bpy.ops.import_scene.gltf(filepath=chemin), ".gltf": lambda: bpy.ops.import_scene.gltf(filepath=chemin),
           ".fbx": lambda: bpy.ops.import_scene.fbx(filepath=chemin), ".obj": lambda: bpy.ops.wm.obj_import(filepath=chemin),
           ".stl": lambda: bpy.ops.wm.stl_import(filepath=chemin)}
    if ext not in imp:
        print(f"ERREUR : format non pris en charge : {ext}"); sys.exit(1)
    imp[ext]()


def boite(objets):
    pts = [o.matrix_world @ Vector(c) for o in objets for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def materiau(nom, rgb):
    m = bpy.data.materials.new(nom); m.diffuse_color = (*rgb, 1.0); return m


def reperes(lo, hi, ref):
    """Grille, axes et cube de référence ; renvoie les objets ajoutés."""
    ajout = []
    etendue = max(hi.x - lo.x, hi.y - lo.y, 1.0) * 1.6 + ref * 2
    n = max(2, int(math.ceil(etendue)))
    for pas, epais, gris in ((0.1, 0.0015, 0.62), (1.0, 0.006, 0.25)):
        k = int(round(n / pas))
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=k, y_subdivisions=k, size=n * 2, location=(0, 0, -0.0005 if pas < 1 else 0))
        g = bpy.context.object; g.name = f"Grille_{pas}"
        w = g.modifiers.new("fil", "WIREFRAME"); w.thickness = epais * max(1.0, n / 4)
        g.data.materials.append(materiau(g.name, (gris, gris, gris))); ajout.append(g)
    for i, rgb in enumerate(((0.9, 0.1, 0.1), (0.1, 0.75, 0.1), (0.1, 0.25, 0.95))):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.012 * max(1.0, n / 4), depth=1.0)
        c = bpy.context.object; c.name = "Axe_" + "XYZ"[i]
        if i == 0: c.rotation_euler = (0, math.pi / 2, 0); c.location = (0.5, 0, 0)
        if i == 1: c.rotation_euler = (math.pi / 2, 0, 0); c.location = (0, 0.5, 0)
        if i == 2: c.location = (0, 0, 0.5)
        c.data.materials.append(materiau(c.name, rgb)); ajout.append(c)
    bpy.ops.mesh.primitive_cube_add(size=ref, location=(lo.x - ref * 0.75, hi.y + ref * 0.75, ref / 2))   # arrière gauche : jamais devant la vue 3/4
    r = bpy.context.object; r.name = f"Reference_{ref:g}m"
    r.data.materials.append(materiau(r.name, (0.95, 0.55, 0.1))); ajout.append(r)
    return ajout


def camera(nom, direction, centre, rayon, ortho):
    cam = bpy.data.cameras.new(nom); o = bpy.data.objects.new(nom, cam); bpy.context.scene.collection.objects.link(o)
    d = Vector(direction).normalized()
    o.location = centre + d * rayon * 4
    # vue de dessus : caméra droite (X à droite, Y en haut) ; sinon visée du centre, Z en haut de l'image
    o.rotation_euler = (0, 0, 0) if d.z > 0.99 else (-d).to_track_quat("-Z", "Y").to_euler()
    cam.clip_end = rayon * 20
    if ortho:
        cam.type = "ORTHO"; cam.ortho_scale = rayon * 2.3
    else:
        cam.lens = 50; o.location = centre + d * rayon * 3.2
    return o


def main():
    modele, sortie, taille, ref = args()
    if not os.path.isfile(modele):
        print(f"ERREUR : fichier introuvable : {modele}"); sys.exit(1)
    os.makedirs(sortie, exist_ok=True)
    charger(modele)
    objets = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not objets:
        print("ERREUR : aucun maillage dans le fichier"); sys.exit(1)
    lo, hi = boite(objets)
    ajout = reperes(lo, hi, ref)
    lo2, hi2 = boite(objets + ajout[-1:] + [o for o in ajout if o.name.startswith("Axe")])
    centre = (lo2 + hi2) / 2; rayon = max((hi2 - lo2).length / 2, 0.5)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO"; sh.color_type = "MATERIAL"; sh.show_cavity = True; sh.show_object_outline = True
    sc.render.resolution_x = taille; sc.render.resolution_y = taille; sc.render.image_settings.file_format = "PNG"
    if sc.world is None: sc.world = bpy.data.worlds.new("Monde")
    sc.world.color = (0.16, 0.18, 0.22)      # fond sombre : le modèle clair et la grille ressortent
    vues = (("face", (0, -1, 0), True), ("profil", (1, 0, 0), True), ("dessus", (0, 0, 1), True), ("trois_quarts", (1, -1.2, 0.8), False))
    faites = []
    for nom, d, ortho in vues:
        sc.camera = camera("Cam_" + nom, d, centre, rayon, ortho)
        sc.render.filepath = os.path.join(sortie, nom + ".png")
        bpy.ops.render.render(write_still=True)
        if os.path.isfile(sc.render.filepath): faites.append(sc.render.filepath)
    dims = hi - lo
    if len(faites) == 4:
        print(f"OK : 4 vues dans {sortie} ; modèle {len(objets)} objet(s), dimensions {dims.x:.3f} x {dims.y:.3f} x {dims.z:.3f} m")
        sys.exit(0)
    print(f"ERREUR : {len(faites)} vue(s) sur 4 écrites dans {sortie}"); sys.exit(1)


main()
