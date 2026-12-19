# Export et utilisation : Blender → .glb / .fbx → Unreal, Roblox, Three.js

| Cible | Format | Axe vertical | Unité | Points d'attention |
|---|---|---|---|---|
| Three.js | .glb | Y | mètre | `GLTFLoader` ; un nœud par pièce ; compresser avec Draco ou meshopt si lourd |
| Roblox | .fbx ou .glb | Y | 1 stud ≈ 0,28 m | Importer 3D de Studio (envoie les maillages sur le compte, en privé) ; 20 000 triangles au plus par MeshPart ; textures SurfaceAppearance (couleur, normale, rugosité, métal) |
| Unreal | .fbx ou .glb | Z | centimètre | Échelle 100 à l'import ; Geometry Script et Python pour construire sans interface |

- Exporter depuis Blender : `bpy.ops.export_scene.gltf(filepath=..., export_format="GLB", export_apply=True)` ;
  `bpy.ops.export_scene.fbx(filepath=..., apply_scale_options="FBX_SCALE_ALL", axis_forward="-Z", axis_up="Y")`.
- Toujours repasser le fichier exporté dans `verifier_maillage.py` et `rendu_4_vues.py` : l'export peut retourner
  des normales ou changer l'échelle.
- Roblox : les pièces purement visuelles sont soudées (WeldConstraint) au châssis physique, `CanCollide`,
  `CanQuery`, `CanTouch` à false, `Massless` à true ; la physique reste sur des pièces simples.
- Roblox Studio (MCP) : `screen_capture` pour voir, exécution de Luau pour placer et scripter ; rien n'est publié sans
  l'accord de Maxime.
- Budget type d'un véhicule de jeu : 80 000 triangles en course, détail complet seulement au garage.
