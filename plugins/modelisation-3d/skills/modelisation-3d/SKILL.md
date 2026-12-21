---
name: modelisation-3d
description: Modéliser, assembler ou corriger un objet 3D en code avec une boucle obligatoire script → rendu → regarder → corriger (Sculta en premier choix pour les objets en dur, Blender sans interface, Three.js, Roblox Studio, OpenSCAD, CadQuery, build123d, Unreal). Fournit rendu_4_vues.py (4 vues PNG avec grille, axes et cube de référence), verifier_maillage.py (trimesh : étanchéité, normales, chevauchements, sol), rendu_vitrine.py (rendu de présentation Cycles haut de gamme), une bibliothèque HDRI et matières PBR qui se remplit seule, et un directeur artistique en sous-agent.
when_to_use: Quand Maxime demande de modéliser, assembler, retoucher ou corriger un objet 3D (véhicule, décor, pièce technique, personnage), d'exporter en .glb ou .fbx, de préparer un modèle pour Unreal, Roblox ou Three.js, ou veut un rendu 3D réaliste, convaincant ou haut de gamme.
---

# Modélisation 3D

Chaîne : Sculta (objets en dur) ou Blender (le reste) → export .glb / .fbx → Unreal, Roblox ou Three.js (utiliser).
Session conseillée : Sonnet ou Opus, effort élevé. Les détails sont chargés à la demande (`references/`).

## 1. Avant d'écrire une ligne
Fixer et noter : unités (mètres par défaut), axe vertical (Blender et Unreal Z, glTF, Roblox et Three.js Y),
avant du modèle (Blender -Y), pivot (au sol, au centre des essieux, ou au point d'attache), cotes principales,
image de référence s'il y en a une (la regarder avec Read).
Découper l'objet en pièces nommées (capot, portière, roue…) et les construire une par une, chacune vue en rendu
avant la suivante. Une pièce = un objet, origine à son point d'attache.

## 2. Boucle obligatoire : script → rendu → regarder → corriger
Ne jamais livrer un modèle qui n'a pas été vu en rendu.
- Sculta : `npx -y sculta-3d eval --strict --critique --scene --out m.glb --render m.png m.sculta` → chaque pièce
  `WT=ok NM=0`, aucune ligne `lint`, puis lire m.png avec Read. Pendant les itérations, ce PNG et ces contrôles
  suffisent ; avant de livrer, passer le .glb dans `rendu_4_vues.py` (échelle) et `verifier_maillage.py --axe y`
  (`--roblox` en plus pour Roblox).
- Blender : `"<blender>" -b -P scripts/rendu_4_vues.py -- modele.glb dossier_rendus` → face, profil, dessus,
  3/4 en PNG, avec grille (10 cm et 1 m), axes X rouge, Y vert, Z bleu, cube orange de 1 m. Lire les PNG avec Read.
- Three.js : page ouverte dans le navigateur intégré, puis capture ; même grille et mêmes axes (`GridHelper`, `AxesHelper`).
- Roblox : outil `screen_capture` du MCP Roblox Studio, avec un bloc de 1 studs × 1 × 1 en repère.
- Puis `py scripts/verifier_maillage.py modele.glb [--sol] [--axe y]` (`--axe y` pour un .glb) : code 0 = OK,
  1 = problèmes, 2 = illisible.
Comparer chaque nouveau rendu aux rendus refusés avant de le montrer.

## 3. Modéliser en code
- **Premier choix pour les objets en dur** (pièces, véhicules, décors) : Sculta, sans installation
  (`npx`), contrôles d'étanchéité et de contacts intégrés → `references/sculta.md` (exemple testé, pièges).
- Blender en repli pour ce que Sculta ne fait pas : animation, sculpture organique, textures peintes, rendu vitrine.
  On peut enchaîner : géométrie Sculta → .glb → Blender.
- Objets techniques hors de portée de Sculta (congés variables, projet CAO existant) : CAO paramétrique
  (OpenSCAD, CadQuery, build123d) → `references/cao.md`.
- Blender (repli) : primitives et modificateurs (booléen, miroir, biseau, subdivision), courbes et lofts ; jamais sommet par
  sommet → `references/blender.md`.
- Formes organiques (personnages, créatures) : générateur (generate_mesh / generate_avatar du MCP Roblox, Meshy,
  Tripo, Hunyuan3D) ; Claude assemble, place et scripte → `references/organique.md`.
- Export et import (échelles, axes, budgets Roblox) → `references/export.md`.

## 4. Rendu de présentation (haut de gamme) et directeur artistique
Quand Maxime veut une belle image (et pas seulement un modèle juste), après la boucle de contrôle :
1. **Bibliothèque** (`D:/point/outils/3d-assets`, se remplit seule) : `py scripts/bibliotheque.py chercher
   <hdri|texture|modele> <mots>` ; tout ce qui manque se télécharge au premier usage (Poly Haven, CC0). Première fois
   sur un PC : `py scripts/bibliotheque.py amorcer`.
2. **Matières** : un fichier JSON nom d'objet → preset (`ceramique`, `chrome`, `peinture`…) ou texture PBR
   (`"chercher": "oak wood"`). Jamais de couleur unie seule sur un objet de présentation.
3. **Rendu** : `"<blender>" -b -P scripts/rendu_vitrine.py -- modele.glb sortie.png --materiaux m.json` (aperçu
   ~10 s, `--qualite final` ~1 min sur la RTX 4060). Studio courbe, HDRI, lampes en bande, AgX, 85 mm, recadrage
   et flou automatiques ; sans réglage donné, reprend la recette la mieux notée.
4. **Directeur artistique** : planche (`py scripts/planche.py planche.png sortie.png --ref photo.jpg --avant
   precedent.png`), puis un sous-agent Sonnet neuf qui juge avec le prompt de `references/directeur-artistique.md`.
   Appliquer ses corrections, refaire, rappeler un DA neuf. Arrêt à 8/10, 4 tours, ou 2 tours sans gain.
5. **Mémoire** : `py scripts/bibliotheque.py retenir sortie.json <note> "<résumé>"` après chaque verdict ; à 8/10 ou
   plus, les réglages deviennent une recette réutilisée par défaut.
Montrer à Maxime seulement le meilleur rendu, sa note et les défauts restants.

## 5. Règles tirées des échecs passés
Lire `references/lecons.md` avant de commencer : silhouette d'abord, pas de « boîte posée », pas de coque d'un
seul tenant, le détail vient des pièces lisibles et des matériaux, pas de centaines de vis invisibles.

## Scripts (testés sur Windows, Blender 5.3.1, chemins avec accents et espaces)
- `scripts/rendu_4_vues.py` : .blend, .glb, .gltf, .fbx, .obj, .stl ; options `--taille 900`, `--reference 1.0`.
- `scripts/verifier_maillage.py` : .glb, .gltf, .obj, .stl, .ply, .off (`--axe y` pour un .glb) ; options `--sol`, `--axe x|y|z`,
  `--roblox` (20 000 triangles au plus par pièce), `--marge 0.002`,
  `--json`. Dépendances : `py -m pip install --user trimesh numpy rtree`.
- `scripts/rendu_vitrine.py`, `scripts/bibliotheque.py`, `scripts/planche.py` (Pillow) : options en tête de chaque script.
- Pièce mécanique ou éclaté : `--studio technique --usure 1` (fond noir, contre-jours orange et cyan, pièce usée),
  puis `scripts/legendes.py rendu.png legendes.json sortie.png --titre "…"` (légendes techniques posées d'après rendu.json).
- `py scripts/essai.py` : auto-test de tous les scripts.
- Petit objet (moins de 30 cm) : `rendu_4_vues.py --reference 0.1`, sinon le cube de 1 m écrase l'image.
Blender de Maxime : `D:/point/outils/blender-5.3.1-windows-x64/blender.exe`.
