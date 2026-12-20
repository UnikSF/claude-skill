# -*- coding: utf-8 -*-
"""Rendu de présentation « studio » d'un modèle : Cycles, HDRI, 3 lampes, fond studio courbe, AgX, 85 mm.

  blender -b -P rendu_vitrine.py -- <modele.blend|.glb|.gltf|.fbx|.obj|.stl> <sortie.png> [options]

Options (toutes facultatives) :
  --studio produit|voiture   produit (défaut) ; voiture : studio noir à sol brillant, grande boîte à lumière au-dessus,
                             bandes latérales qui dessinent la carrosserie, caméra basse
  --qualite apercu|final     apercu : 1200 px, 64 passes (quelques secondes) ; final : 2000 px, 512 passes
  --fond gris|clair|sombre|transparent   fond studio courbe gris moyen (défaut), blanc, noir, ou PNG transparent avec ombres
  --couleur_fond r,g,b       couleur du fond telle qu'on la voit sur l'image (0 à 1, ex. 0.92,0.89,0.84 crème chaud),
                             à la place de gris/clair/sombre
  --hdri <id|chemin.hdr>     éclairage d'ambiance (id de la bibliothèque, téléchargé s'il manque) ; défaut : recette
  --rotation_hdri 0          rotation de l'HDRI en degrés
  --force_hdri 0.25          part de l'HDRI dans l'éclairage
  --lumieres 1.0             puissance des 3 lampes (principale, d'appoint, de contour) ; 0 pour HDRI seul
  --exposition 0             en diaphragmes (+1 = deux fois plus clair)
  --azimut 35 --hauteur 18   angle de vue en degrés (azimut 0 = face, 90 = profil droit ; hauteur 0 = à niveau)
  --focale 85                en mm
  --cadrer "Tasse,Soucoupe*" cadre sur ces objets (motifs de noms) au lieu de tout le modèle : le héros remplit l'image
  --flou 1                   flou de profondeur (1 = réaliste, 0 = aucun)
  --studio technique          pièce mécanique : fond noir, boîte à lumière, contre-jours orange et cyan
  --usure 0.5                 imperfections : rugosité tachée, micro-relief, rayures, crasse des creux, arêtes polies (0 = neuf, 1 = très usé)
  --arrondi 1                adoucit au rendu les arêtes trop vives (0 = aucun)
  --materiaux fichier.json   matières par motif de nom d'objet ou de matériau, par exemple :
        {"Carrosserie*": {"preset": "peinture", "couleur": [0.6, 0.02, 0.02]},
         "Sol*": {"texture": "concrete_floor_02"}, "Poignee": {"chercher": "brushed metal"}, "Pneu*": {"preset": "caoutchouc"}}
        presets : peinture, chrome, metal_brosse, metal, verre, plastique, plastique_brillant, caoutchouc, ceramique,
        tissu, bois_verni, lumineux (feux, néons : prend la couleur) ; "texture" = id de la bibliothèque, "chercher" = mots-clés (meilleur élément, téléchargé s'il
        manque) ; option "echelle" (taille d'une tuile en mètres) et "couleur" (teinte) partout.
  --recette 1                sans --hdri ni réglages donnés, reprend la recette la mieux notée (0 = non)

Sortie : <sortie.png> et <sortie>.json (réglages et éléments utilisés, pour « bibliotheque.py retenir »).
Pas d'UV nécessaires : les textures sont projetées en boîte, à leur taille réelle.
Code de sortie : 0 si l'image existe, 1 sinon. Dernière ligne : « OK : ... » ou « ERREUR : ... ».
"""
import fnmatch, json, math, os, sys, time

import bpy, bmesh
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bibliotheque as bib  # noqa: E402

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

DEFAUTS = {"qualite": "apercu", "fond": "gris", "couleur_fond": None, "hdri": None, "rotation_hdri": 0.0, "force_hdri": 0.25,
           "lumieres": 1.0, "exposition": 0.0, "azimut": 35.0, "hauteur": 18.0, "focale": 85.0, "flou": 1.0, "arrondi": 1.0, "usure": 0.5,
           "materiaux": None, "recette": 1, "cadrer": None, "studio": "produit"}
REPRIS = ("studio", "fond", "couleur_fond", "hdri", "rotation_hdri", "force_hdri", "lumieres", "exposition", "azimut", "hauteur", "focale", "flou")

PRESETS = {  # valeurs du Principled BSDF
    "peinture": {"Metallic": 0.35, "Roughness": 0.32, "Coat Weight": 1.0, "Coat Roughness": 0.03},
    "chrome": {"Metallic": 1.0, "Roughness": 0.04, "Base Color": (0.95, 0.95, 0.95)},
    "metal_brosse": {"Metallic": 1.0, "Roughness": 0.28, "Anisotropic": 0.7, "Base Color": (0.8, 0.8, 0.8)},
    "metal": {"Metallic": 1.0, "Roughness": 0.35},
    "verre": {"Transmission Weight": 1.0, "Roughness": 0.0, "IOR": 1.45, "Base Color": (1, 1, 1)},
    "plastique": {"Metallic": 0.0, "Roughness": 0.45},
    "plastique_brillant": {"Metallic": 0.0, "Roughness": 0.18, "Coat Weight": 0.4, "Coat Roughness": 0.05},
    "caoutchouc": {"Metallic": 0.0, "Roughness": 0.88, "Base Color": (0.03, 0.03, 0.03)},
    "ceramique": {"Metallic": 0.0, "Roughness": 0.12, "Coat Weight": 0.6, "Coat Roughness": 0.02},
    "tissu": {"Metallic": 0.0, "Roughness": 1.0, "Sheen Weight": 0.8},
    "lumineux": {"Emission Strength": 12.0, "Roughness": 0.3},
    "bois_verni": {"Metallic": 0.0, "Roughness": 0.5, "Coat Weight": 0.8, "Coat Roughness": 0.08},
}


def erreur(msg):
    print(f"ERREUR : {msg}"); sys.exit(1)


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    pos, opt, i = [], {}, 0
    while i < len(a):
        if a[i].startswith("--"):
            if i + 1 >= len(a): erreur(f"valeur manquante après {a[i]}")
            k = a[i][2:]
            if k not in DEFAUTS: erreur(f"option inconnue : {a[i]}")
            opt[k] = a[i + 1]; i += 2
        else:
            pos.append(a[i]); i += 1
    if len(pos) != 2:
        erreur("usage : blender -b -P rendu_vitrine.py -- <modele> <sortie.png> [options] (voir l'en-tête du script)")
    return os.path.abspath(pos[0]), os.path.abspath(pos[1]), opt


def reglages(opt):
    r = dict(DEFAUTS)
    source = "défauts"
    if int(float(opt.get("recette", 1))) and "hdri" not in opt:
        rec = bib.charger()["recettes"]
        if rec:
            r.update({k: v for k, v in rec[0]["reglages"].items() if k in REPRIS})
            source = f"recette {rec[0]['note']:.0f}/10 du {rec[0]['date']} ({rec[0]['objet']})"
    r.update(opt)                                    # ce qui est donné en ligne de commande gagne toujours
    for k in ("rotation_hdri", "force_hdri", "lumieres", "exposition", "azimut", "hauteur", "focale", "flou", "arrondi", "usure"):
        r[k] = float(r[k])
    if isinstance(r["couleur_fond"], str):
        r["couleur_fond"] = [float(x) for x in r["couleur_fond"].split(",")]
    if r["qualite"] not in ("apercu", "final"): erreur("--qualite : apercu ou final")
    if r["studio"] not in ("produit", "voiture", "technique"): erreur("--studio : produit, voiture ou technique")
    if r["fond"] not in ("clair", "gris", "sombre", "transparent"): erreur("--fond : clair, gris, sombre ou transparent")
    return r, source


def charger(chemin):
    ext = os.path.splitext(chemin)[1].lower()
    if ext == ".blend":
        bpy.ops.wm.open_mainfile(filepath=chemin)
        for o in list(bpy.data.objects):
            if o.type in ("CAMERA", "LIGHT"): bpy.data.objects.remove(o)
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    imp = {".glb": bpy.ops.import_scene.gltf, ".gltf": bpy.ops.import_scene.gltf, ".fbx": bpy.ops.import_scene.fbx,
           ".obj": bpy.ops.wm.obj_import, ".stl": bpy.ops.wm.stl_import}
    if ext not in imp: erreur(f"format non pris en charge : {ext}")
    imp[ext](filepath=chemin)


def unite_metre(objets):
    """Applique l'échelle (FBX en cm : 0,01) pour que relief, creux et textures procédurales soient en mètres."""
    a_faire = [o for o in objets if any(abs(x - 1) > 1e-6 for x in o.scale)]
    if not a_faire: return
    bpy.ops.object.select_all(action="DESELECT")
    for o in a_faire: o.select_set(True)
    bpy.context.view_layer.objects.active = a_faire[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def boite(objets):
    pts = [o.matrix_world @ Vector(c) for o in objets for c in o.bound_box]
    return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))


# ---------- matières ----------

def principled(mat):
    mat.use_nodes = True
    for n in mat.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED": return n
    n = mat.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    out = next((x for x in mat.node_tree.nodes if x.type == "OUTPUT_MATERIAL"), None) or mat.node_tree.nodes.new("ShaderNodeOutputMaterial")
    mat.node_tree.links.new(n.outputs[0], out.inputs[0])
    return n


def poser(p, nom, val):
    if nom in p.inputs:
        for l in list(p.inputs[nom].links): p.id_data.links.remove(l)   # une valeur imposée remplace la texture importée (FBX)
        p.inputs[nom].default_value = (*val, 1.0) if isinstance(val, (tuple, list)) and len(val) == 3 else val


def appliquer_texture(mat, p, e, echelle, teinte):
    nt = mat.node_tree; f = e["fichiers"]
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    s = 1.0 / max(echelle or e.get("taille_m") or 1.0, 1e-4)
    mp.inputs["Scale"].default_value = (s, s, s)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def image(chemin, couleur):
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(chemin, check_existing=True)
        n.projection = "BOX"; n.projection_blend = 0.25
        if not couleur: n.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"]); return n

    if "couleur" in f:
        c = image(f["couleur"], True)
        if teinte:
            mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0; mix.inputs[7].default_value = (*teinte, 1.0)
            nt.links.new(c.outputs["Color"], mix.inputs[6]); nt.links.new(mix.outputs[2], p.inputs["Base Color"])
        else:
            nt.links.new(c.outputs["Color"], p.inputs["Base Color"])
    if "rugosite" in f: nt.links.new(image(f["rugosite"], False).outputs["Color"], p.inputs["Roughness"])
    if "metal" in f: nt.links.new(image(f["metal"], False).outputs["Color"], p.inputs["Metallic"])
    if "normale" in f:
        nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 1.0
        nt.links.new(image(f["normale"], False).outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs[0], p.inputs["Normal"])


def regle_pour(regles, obj, mat):
    for motif, r in regles.items():
        if fnmatch.fnmatchcase(obj.name, motif) or (mat and fnmatch.fnmatchcase(mat.name, motif)): return motif, r
    return None, None


def usure(mat, p, f, preset):
    """Imperfections réelles, à l'échelle du mètre (position monde) : rugosité tachée, micro-relief et rayures,
    crasse dans les creux (AO), arêtes polies. f = 0 (neuf, lisse) à 1 (très usé)."""
    if f <= 0 or preset in ("lumineux", "verre"): return
    nt = mat.node_tree; N = nt.nodes.new; L = nt.links.new
    geo = N("ShaderNodeNewGeometry")

    def bruit(echelle, detail=8, etire=None):
        n = N("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = echelle; n.inputs["Detail"].default_value = detail
        src = geo.outputs["Position"]
        if etire:
            m = N("ShaderNodeMapping"); m.inputs["Scale"].default_value = etire; L(src, m.inputs["Vector"]); src = m.outputs["Vector"]
        L(src, n.inputs["Vector"]); return n.outputs["Fac"]

    def plage(sortie, a, b, c, d):
        m = N("ShaderNodeMapRange"); m.clamp = True; L(sortie, m.inputs["Value"])
        for i, v in zip(("From Min", "From Max", "To Min", "To Max"), (a, b, c, d)): m.inputs[i].default_value = v
        return m.outputs["Result"]

    def melange(mode, fac, a, b):                    # a, b : socket ou couleur
        m = N("ShaderNodeMix"); m.data_type = "RGBA"; m.blend_type = mode; L(fac, m.inputs[0])
        for s, v in ((m.inputs[6], a), (m.inputs[7], b)):
            if isinstance(v, bpy.types.NodeSocket): L(v, s)
            else: s.default_value = (*v, 1.0)
        return m.outputs[2]

    # crasse photographiée (Poly Haven, CC0) si présente localement : motifs vrais plutôt que bruit
    grunge = None; carte_n = None
    e = bib.charger()["elements"].get("rusty_metal_02")
    if e and os.path.exists(e["fichiers"].get("rugosite", "")):
        mp = N("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (0.8, 0.8, 0.8); L(geo.outputs["Position"], mp.inputs["Vector"])
        def photo(chemin, couleur=False):
            n = N("ShaderNodeTexImage"); n.image = bpy.data.images.load(chemin, check_existing=True)
            n.projection = "BOX"; n.projection_blend = 0.3
            if not couleur: n.image.colorspace_settings.name = "Non-Color"
            L(mp.outputs["Vector"], n.inputs["Vector"]); return n
        grunge = photo(e["fichiers"]["rugosite"]).outputs["Color"]
        if "normale" in e["fichiers"]:
            nm = N("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 0.6 * f
            L(photo(e["fichiers"]["normale"]).outputs["Color"], nm.inputs["Color"]); carte_n = nm.outputs["Normal"]

    # arêtes : écart entre la normale arrondie et la vraie normale
    bv = N("ShaderNodeBevel"); bv.samples = 6; bv.inputs["Radius"].default_value = 0.004
    dot = N("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"
    L(bv.outputs["Normal"], dot.inputs[0]); L(geo.outputs["Normal"], dot.inputs[1])
    arete = plage(dot.outputs["Value"], 0.995, 0.93, 0.0, 1.0)
    # creux : occlusion locale, tachée pour ne pas faire un dégradé propre
    ao = N("ShaderNodeAmbientOcclusion"); ao.samples = 8; ao.inputs["Distance"].default_value = 0.04
    creux = N("ShaderNodeMath"); creux.operation = "MULTIPLY"
    L(plage(ao.outputs["AO"], 0.97, 0.45, 0.0, 1.0), creux.inputs[0]); L(plage(bruit(9, 4), 0.3, 0.7, 0.6, 1.0), creux.inputs[1])
    crasse = N("ShaderNodeMath"); crasse.operation = "MULTIPLY"; L(creux.outputs[0], crasse.inputs[0]); crasse.inputs[1].default_value = min(1.0, 1.3 * f)

    bc = p.inputs["Base Color"]
    base = bc.links[0].from_socket if bc.is_linked else tuple(bc.default_value)[:3]
    taches = plage(bruit(2.5, 6), 0.3, 0.7, 0.0, 0.5 * f)        # teinte irrégulière à grande échelle (oxydation, poussière)
    col = melange("MULTIPLY", taches, base, (0.62, 0.58, 0.52))
    col = melange("MULTIPLY", crasse.outputs[0], col, (0.07, 0.055, 0.04))
    poli = N("ShaderNodeMath"); poli.operation = "MULTIPLY"; L(arete, poli.inputs[0]); poli.inputs[1].default_value = 0.35 * f
    col = melange("SCREEN", poli.outputs[0], col, (0.55, 0.55, 0.55))
    if grunge:
        col = melange("MULTIPLY", plage(grunge, 0.45, 0.85, 0.0, 0.7 * f), col, (0.25, 0.2, 0.15))
    L(col, bc)

    if not p.inputs["Roughness"].is_linked:      # rugosité : taches, rayures plus rugueuses, arêtes polies, creux mats
        r0 = p.inputs["Roughness"].default_value
        t = plage(bruit(5, 10), 0.3, 0.7, max(0.02, r0 * (1 - 0.45 * f)), min(1.0, r0 * (1 + 0.8 * f) + 0.06 * f))
        ray = plage(bruit(60, 2, (1.0, 1.0, 25.0)), 0.62, 0.7, 0.0, 0.25 * f)
        s = N("ShaderNodeMath"); s.operation = "ADD"; L(t, s.inputs[0]); L(ray, s.inputs[1])
        s2 = N("ShaderNodeMath"); s2.operation = "ADD"; s2.use_clamp = True; L(s.outputs[0], s2.inputs[0]); L(creux.outputs[0], s2.inputs[1])
        rug = s2.outputs[0]
        if grunge:
            g = N("ShaderNodeMath"); g.operation = "ADD"; g.use_clamp = True; L(rug, g.inputs[0])
            L(plage(grunge, 0.0, 1.0, -0.25 * f, 0.35 * f), g.inputs[1]); rug = g.outputs[0]
        L(rug, p.inputs["Roughness"])

    # micro-relief : grain de fonderie / peau de plastique + rayures fines
    h = N("ShaderNodeMath"); h.operation = "ADD"
    L(bruit(350, 12), h.inputs[0]); L(plage(bruit(80, 2, (1.0, 1.0, 30.0)), 0.64, 0.7, 0.0, 0.6), h.inputs[1])
    bp = N("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.3 * f; bp.inputs["Distance"].default_value = 0.0004
    L(h.outputs[0], bp.inputs["Height"])
    if p.inputs["Normal"].is_linked: L(p.inputs["Normal"].links[0].from_socket, bp.inputs["Normal"])
    elif carte_n: L(carte_n, bp.inputs["Normal"])
    L(bp.outputs["Normal"], p.inputs["Normal"])


def matieres(objets, regles, arrondi_m, elements, force_usure=0.0):
    faits = set()
    for o in objets:
        if not o.data.materials:
            o.data.materials.append(bpy.data.materials.new(o.name + "_mat"))
        for i, mat in enumerate(o.data.materials):
            if mat is None:
                mat = o.data.materials[i] = bpy.data.materials.new(o.name + "_mat")
            motif, r = regle_pour(regles, o, mat)
            if r and mat.users > 1:      # règle propre à cet objet : copie du matériau partagé avec d'autres
                mat = mat.copy(); o.data.materials[i] = mat
            if mat.name in faits: continue
            faits.add(mat.name)
            p = principled(mat)
            if r:
                if "preset" in r:
                    if r["preset"] not in PRESETS: erreur(f"preset inconnu : {r['preset']} ({', '.join(PRESETS)})")
                    for k, v in PRESETS[r["preset"]].items(): poser(p, k, v)
                    if r["preset"] == "peinture":          # paillettes métallisées sous le vernis
                        nt = mat.node_tree; vo = nt.nodes.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 4000
                        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.06
                        nt.links.new(vo.outputs["Distance"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], p.inputs["Normal"])
                if "couleur" in r:
                    poser(p, "Base Color", r["couleur"])
                    if r.get("preset") == "lumineux": poser(p, "Emission Color", r["couleur"])
                if "texture" in r or "chercher" in r:
                    if "texture" in r: id_, e = r["texture"], bib.obtenir(r["texture"])
                    else: id_, e = bib.meilleur("texture", r["chercher"].split())
                    if not e: erreur(f"aucune texture pour « {r.get('chercher')} »")
                    appliquer_texture(mat, p, e, r.get("echelle"), r.get("couleur") if "preset" not in r else None)
                    elements.add(id_); r["_id"] = id_
            usure(mat, p, force_usure, (r or {}).get("preset"))
            if arrondi_m > 0:
                nt = mat.node_tree; bv = nt.nodes.new("ShaderNodeBevel"); bv.samples = 8
                bv.inputs["Radius"].default_value = arrondi_m
                if p.inputs["Normal"].is_linked:
                    src = p.inputs["Normal"].links[0].from_socket; nt.links.new(src, bv.inputs["Normal"])
                nt.links.new(bv.outputs["Normal"], p.inputs["Normal"])


# ---------- scène ----------

def fond_studio(centre_sol, rayon, azimut, couleur, rugosite=0.55):
    """Fond courbe (cyclo) : sol + courbe + mur, face à la caméra."""
    L, H, R = rayon * 12, rayon * 7, rayon * 2.5
    prof = [(-L, 0.0)] + [(rayon * 3 + R * math.sin(t * math.pi / 2), R - R * math.cos(t * math.pi / 2)) for t in [i / 12 for i in range(13)]]
    prof.append((rayon * 3 + R, H))
    bm = bmesh.new()
    gauche = [bm.verts.new((-L, y, z)) for y, z in prof]; droite = [bm.verts.new((L, y, z)) for y, z in prof]
    for i in range(len(prof) - 1):
        bm.faces.new((gauche[i], droite[i], droite[i + 1], gauche[i + 1]))
    me = bpy.data.meshes.new("Fond_studio"); bm.to_mesh(me); bm.free()
    for f in me.polygons: f.use_smooth = True
    o = bpy.data.objects.new("Fond_studio", me); bpy.context.scene.collection.objects.link(o)
    o.location = centre_sol; o.rotation_euler = (0, 0, math.radians(azimut))
    m = bpy.data.materials.new("Fond_studio"); p = principled(m)
    poser(p, "Base Color", couleur); poser(p, "Roughness", rugosite); me.materials.append(m)
    return o


def sol_ombres(centre_sol, rayon):
    bpy.ops.mesh.primitive_plane_add(size=rayon * 30, location=centre_sol)
    o = bpy.context.object; o.name = "Sol_ombres"; o.is_shadow_catcher = True
    return o


def monde(r, couleur_camera):
    sc = bpy.context.scene
    w = sc.world or bpy.data.worlds.new("Monde"); sc.world = w; w.use_nodes = True
    nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    if r["hdri"] and os.path.isfile(r["hdri"]):
        chemin, id_ = r["hdri"], None
    else:
        id_, e = (r["hdri"], bib.obtenir(r["hdri"])) if r["hdri"] else bib.meilleur("hdri", ["studio"])
        if not e: erreur("aucun HDRI : lancer « py bibliotheque.py amorcer » (réseau nécessaire une fois)")
        chemin = e["fichiers"]["hdri"]; r["hdri"] = id_
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Rotation"].default_value = (0, 0, math.radians(r["rotation_hdri"]))
    env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(chemin, check_existing=True)
    bg = nt.nodes.new("ShaderNodeBackground"); bg.inputs["Strength"].default_value = r["force_hdri"]
    nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"]); nt.links.new(mp.outputs[0], env.inputs["Vector"])
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    if couleur_camera is None:
        nt.links.new(bg.outputs[0], out.inputs[0])
    else:                                            # la caméra voit une couleur unie, les objets reçoivent l'HDRI
        bg2 = nt.nodes.new("ShaderNodeBackground"); bg2.inputs["Color"].default_value = (*couleur_camera, 1)
        lp = nt.nodes.new("ShaderNodeLightPath"); mix = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0]); nt.links.new(bg.outputs[0], mix.inputs[1])
        nt.links.new(bg2.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs[0])
    return id_


def lampe(nom, centre, rayon, azimut, hauteur, distance, taille, puissance, couleur=(1, 1, 1), bande=False, ouverture=180):
    d = Vector((math.sin(math.radians(azimut)) * math.cos(math.radians(hauteur)),
                -math.cos(math.radians(azimut)) * math.cos(math.radians(hauteur)), math.sin(math.radians(hauteur))))
    l = bpy.data.lights.new(nom, "AREA"); l.size = taille; l.energy = puissance; l.color = couleur
    if bande:                       # boîte à lumière en bande verticale : long reflet net sur les objets brillants
        l.shape = "RECTANGLE"; l.size = taille * 0.4; l.size_y = taille * 1.6
    else:
        l.shape = "DISK"
    o = bpy.data.objects.new(nom, l); bpy.context.scene.collection.objects.link(o)
    l.spread = math.radians(ouverture)         # < 180° : lumière dirigée, qui n'éclaire pas le fond
    o.visible_camera = False                     # la lampe éclaire et se reflète, mais n'apparaît pas en tache à l'image
    o.location = centre + d * distance; o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    return o


def cycles(r, transparent):
    sc = bpy.context.scene; sc.render.engine = "CYCLES"
    appareil = "CPU"
    try:
        pref = bpy.context.preferences.addons["cycles"].preferences
        for t in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
            try:
                pref.compute_device_type = t; pref.get_devices()
                gpus = [d for d in pref.devices if d.type == t]
                if gpus:
                    for d in pref.devices: d.use = d.type == t
                    appareil = t; break
            except TypeError:
                continue
    except Exception:
        pass
    sc.cycles.device = "GPU" if appareil != "CPU" else "CPU"
    final = r["qualite"] == "final"
    sc.cycles.samples = 512 if final else 64
    sc.cycles.use_adaptive_sampling = True; sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except TypeError: pass
    sc.cycles.max_bounces = 12; sc.cycles.transmission_bounces = 12; sc.cycles.glossy_bounces = 6
    sc.render.resolution_x, sc.render.resolution_y = (2000, 1500) if final else (1200, 900)
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    vs = sc.view_settings
    try: vs.view_transform = "AgX"
    except TypeError: vs.view_transform = "Filmic"
    for look in ("AgX - Medium High Contrast", "Medium High Contrast", "AgX - Base Contrast"):
        try: vs.look = look; break
        except TypeError: continue
    vs.exposure = r["exposition"]
    return appareil


def main():
    debut = time.time()
    modele, sortie, opt = args()
    if not os.path.isfile(modele): erreur(f"fichier introuvable : {modele}")
    r, source = reglages(opt)
    regles = {}
    if r["materiaux"]:
        try:
            with open(r["materiaux"], encoding="utf-8") as f: regles = json.load(f)
        except (OSError, ValueError) as ex: erreur(f"fichier de matières illisible : {ex}")
    charger(modele)
    objets = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    unite_metre(objets)
    if not objets: erreur("aucun maillage dans le fichier")
    lo, hi = boite(objets)
    centre = (lo + hi) / 2; rayon = max((hi - lo).length / 2, 1e-3)
    sol = Vector((centre.x, centre.y, lo.z))
    elements = set()
    matieres(objets, regles, rayon * 0.006 * r["arrondi"], elements, r["usure"])

    voiture = r["studio"] == "voiture"
    technique = r["studio"] == "technique"           # pièce mécanique : fond noir, contre-jours colorés, reflets nets
    if technique and "fond" not in opt: r["fond"] = "sombre"
    if technique and "force_hdri" not in opt: r["force_hdri"] = 0.03
    if voiture and "fond" not in opt: r["fond"] = "sombre"
    if voiture and "force_hdri" not in opt: r["force_hdri"] = 0.04
    if voiture and "hauteur" not in opt: r["hauteur"] = 8.0
    transparent = r["fond"] == "transparent"
    couleur = [c * 0.22 for c in r["couleur_fond"]] if r["couleur_fond"] else {"clair": (0.2, 0.2, 0.205), "gris": (0.025, 0.026, 0.03), "sombre": (0.003, 0.003, 0.004),
                                     "transparent": (0, 0, 0)}[r["fond"]]
    if transparent: sol_ombres(sol, rayon)
    else: fond_studio(sol, rayon, r["azimut"], couleur, 0.18 if voiture else 0.3 if technique else 0.55)
    id_hdri = monde(r, None if transparent else [c * 0.9 for c in couleur])
    if id_hdri: elements.add(id_hdri)

    # lampes : principale (avant gauche, haute), d'appoint (avant droite, basse, faible), de contour (arrière)
    dist = rayon * 5; p = r["lumieres"] * 40 * dist ** 2
    if voiture: p *= 0.15                        # lumières dirigées : la même puissance éclaire bien plus fort
    if p > 0 and voiture:
        # grande boîte à lumière au-dessus (reflet long sur capot et toit), bandes hautes de chaque côté, contre-jour
        lampe("Boite_dessus", centre, rayon, r["azimut"], 88, rayon * 2.2, rayon * 1.4, p * 1.2, bande=True, ouverture=70)
        lampe("Bande_gauche", centre, rayon, r["azimut"] - 80, 15, dist * 0.8, rayon * 1.6, p * 0.9, bande=True, ouverture=50)
        lampe("Bande_droite", centre, rayon, r["azimut"] + 80, 15, dist * 0.8, rayon * 1.6, p * 0.6, bande=True, ouverture=50)
        lampe("Contre_jour", centre, rayon, r["azimut"] + 180, 55, dist, rayon * 2.5, p * 0.8, bande=True, ouverture=35)
    elif p > 0 and technique:
        p *= 0.06                                    # lumières dirigées et proches : bien plus fortes à puissance égale
        lampe("Boite_dessus", centre, rayon, r["azimut"] - 20, 70, dist * 0.7, rayon * 1.8, p * 1.4, (1.0, 0.97, 0.92), ouverture=60)
        lampe("Bande_cle", centre, rayon, r["azimut"] - 70, 25, dist * 0.8, rayon * 1.4, p * 0.9, (1.0, 0.95, 0.9), bande=True, ouverture=40)
        lampe("Contre_orange", centre, rayon, r["azimut"] + 140, 20, dist * 0.8, rayon * 1.6, p * 1.6, (1.0, 0.45, 0.12), bande=True, ouverture=35)
        lampe("Contre_cyan", centre, rayon, r["azimut"] - 150, 48, dist * 0.8, rayon * 1.6, p * 1.4, (0.25, 0.7, 1.0), bande=True, ouverture=35)
        lampe("Appoint_bas", centre, rayon, r["azimut"] + 40, 5, dist, rayon * 3, p * 0.08, (0.9, 0.95, 1.0), ouverture=90)
    elif p > 0:
        lampe("Lampe_principale", centre, rayon, r["azimut"] - 55, 40, dist, rayon * 1.6, p * 1.8, (1.0, 0.97, 0.93), bande=True)
        lampe("Lampe_appoint", centre, rayon, r["azimut"] + 60, 12, dist, rayon * 4, p * 0.2, (0.93, 0.96, 1.0))
        lampe("Lampe_contour", centre, rayon, r["azimut"] + 165, 35, dist, rayon * 1.5, p * 0.9, bande=True)

    # caméra : cadre le modèle entier, mise au point sur son centre
    cam = bpy.data.cameras.new("Camera"); co = bpy.data.objects.new("Camera", cam); bpy.context.scene.collection.objects.link(co)
    cam.lens = r["focale"]; cam.sensor_width = 36
    demi_angle = math.atan(13.5 / r["focale"])           # angle vertical (image 4:3)
    d = rayon / math.sin(demi_angle) * 1.12
    a, h = math.radians(r["azimut"]), math.radians(r["hauteur"])
    dirv = Vector((math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)))
    co.location = centre + dirv * d; co.rotation_euler = (-dirv).to_track_quat("-Z", "Y").to_euler()
    cam.clip_start = d * 0.01; cam.clip_end = d * 50
    sc = bpy.context.scene; sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = 1200, 900
    heros = objets
    if r["cadrer"]:
        heros = [o for o in objets if any(fnmatch.fnmatchcase(o.name, m.strip()) for m in r["cadrer"].split(","))]
        if not heros: erreur(f"--cadrer : aucun objet ne correspond à « {r['cadrer']} » ({', '.join(o.name for o in objets)})")
    hlo, hhi = boite(heros); vise = (hlo + hhi) / 2
    coins = [o.matrix_world @ Vector(c) for o in heros for c in o.bound_box]
    for _ in range(4):                                   # recadrage : le modèle occupe ~78 % du cadre
        bpy.context.view_layer.update()
        pts = [world_to_camera_view(sc, co, p) for p in coins]
        ext = max(max(p.x for p in pts) - min(p.x for p in pts), max(p.y for p in pts) - min(p.y for p in pts))
        cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2 - 0.5; cy = (max(p.y for p in pts) + min(p.y for p in pts)) / 2 - 0.5
        vise = vise + co.matrix_world.to_3x3() @ Vector((cx * 2 * 18 / r["focale"] * d, cy * 2 * 13.5 / r["focale"] * d, 0))
        d *= ext / 0.78
        co.location = vise + dirv * d
    if r["flou"] > 0:
        cam.dof.use_dof = True; cam.dof.focus_distance = (co.location - (hlo + hhi) / 2).length
        cam.dof.aperture_fstop = max(2.8, min(22.0, 6.8 / rayon / r["flou"]))
    bpy.context.scene.camera = co

    appareil = cycles(r, transparent)
    os.makedirs(os.path.dirname(sortie), exist_ok=True)
    bpy.context.scene.render.filepath = sortie
    bpy.ops.render.render(write_still=True)
    if not os.path.isfile(sortie): erreur(f"image non écrite : {sortie}")

    ecran = {}                                            # position à l'image de chaque objet (légendes ajoutées ensuite)
    for o in objets:
        lo_o, hi_o = boite([o]); v = world_to_camera_view(sc, co, (lo_o + hi_o) / 2)
        ecran[o.name] = [round(v.x, 4), round(1 - v.y, 4)]
    reg = {k: r[k] for k in REPRIS}
    reg["materiaux"] = {m: {k: v for k, v in x.items() if not k.startswith("_")} | ({"texture": x["_id"]} if "_id" in x else {})
                        for m, x in regles.items()}
    with open(os.path.splitext(sortie)[0] + ".json", "w", encoding="utf-8") as f:
        json.dump({"objet": os.path.basename(modele), "image": sortie, "elements": sorted(elements), "reglages": reg,
                   "qualite": r["qualite"], "source_reglages": source, "ecran": ecran}, f, ensure_ascii=False, indent=1)
    dims = hi - lo
    print(f"OK : {sortie} ({r['qualite']}, {appareil}, {time.time() - debut:.0f} s) ; réglages : {source} ; HDRI {r['hdri']} ; "
          f"modèle {dims.x:.2f} x {dims.y:.2f} x {dims.z:.2f} m")
    sys.exit(0)


main()
