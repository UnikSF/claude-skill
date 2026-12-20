# Blender en script (sans interface)

- Lancer : `"<blender>" -b -P mon_script.py -- arguments` (arguments après `--`, lus dans `sys.argv`). Ouvrir un fichier :
  `"<blender>" -b fichier.blend -P script.py`. Une seule instance lourde à la fois sur une machine modeste.
- Construire par primitives : `bpy.ops.mesh.primitive_*_add`, puis modificateurs (`obj.modifiers.new`) :
  `MIRROR` (symétrie gauche-droite), `BEVEL` (arêtes chanfreinées, 1 à 3 segments), `BOOLEAN` (creuser écopes,
  passages de roue), `SUBSURF` sur une cage en quads, `SOLIDIFY` (épaisseur de tôle), `WEIGHTED_NORMAL` après le biseau.
- Formes de carrosserie : courbes de Bézier en profil et en plan, puis loft de sections ; ligne d'épaule nette, surfaces
  tendues ; décimer ensuite (`DECIMATE`) pour tenir le budget.
- Pièces : un objet par pièce, nom explicite, `obj.parent` vers sa pièce porteuse, origine au point d'attache
  (`bpy.ops.object.origin_set` ou décalage du maillage).
- Matériaux : un matériau par famille (peinture, carbone, verre, caoutchouc, métal, néon) ; couleurs de viewport
  (`diffuse_color`) pour le rendu Workbench de contrôle.
- Appliquer les modificateurs avant export si la cible ne les connaît pas (`bpy.ops.object.modifier_apply`).
- Rendu de contrôle : `scripts/rendu_4_vues.py` (Workbench, rapide). Rendu de présentation : `scripts/rendu_vitrine.py`
  (Cycles), voir SKILL.md section 4.
- Formes rondes (tasse, vase, bouteille, roue) : profil (r, z) tourné par le modificateur `SCREW`, épaisseur comprise
  dans le profil, puis `SUBSURF` ; anses et tubes : courbe de Bézier avec `bevel_depth` et rayon variable par point.
