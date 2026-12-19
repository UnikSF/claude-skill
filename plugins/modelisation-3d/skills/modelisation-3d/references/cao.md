# CAO paramétrique (objets techniques)

Pour une pièce à cotes précises (support, boîtier, engrenage, pièce à imprimer) : CAO en code plutôt que maillage.

- **OpenSCAD** : `openscad -o piece.stl piece.scad -D largeur=40` ; CSG (union, difference, minkowski), paramètres
  en tête du fichier.
- **CadQuery** (`py -m pip install --user cadquery`) : esquisses, extrusions, congés, perçages ; export STEP et STL.
- **build123d** (`py -m pip install --user build123d`) : même noyau (OpenCascade), syntaxe plus moderne.

Méthode : toutes les cotes en paramètres nommés en tête ; une fonction par pièce ; export STL ou GLB ; puis
`verifier_maillage.py` (étanche, normales) et `rendu_4_vues.py` (rendu .stl) avant de livrer. Unité : millimètre en
CAO, à convertir en mètre pour un moteur de jeu.
