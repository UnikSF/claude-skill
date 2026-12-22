# Sculta : moteur 3D en code pour les objets en dur

Sculta (https://github.com/wrong-nebula/sculta, GPL-3.0) : moteur 3D en Rust, sans interface ni carte graphique.
Un script en langage `Sculta-Pipe` → solides étanches vérifiés → .glb, .step, .stl, .obj, .3mf, PNG 4 vues, plan SVG.
Testé ici : version 0.4.7 par npm, Windows, Node 24, dossier avec accents et espaces ; aussi sur les véhicules
de jeu-roblox-2, copie de travail du 2026-12-21 (moto de 222 pièces, araignée de 81, monoroue de 67 : strict OK,
moins de 0,1 s chacun d'après la sortie `OK [… ms]` de Sculta).

## Quand le prendre (premier choix) et quand prendre Blender

| Sculta | Blender (`references/blender.md`) |
|---|---|
| Pièces, véhicules, décors, boîtiers, engrenages, filetages : primitives, booléens, biseaux, coque, lofts, tubes | Animation, squelette, poses |
| Contrôle immédiat : étanchéité par pièce, volume, cotes, contacts entre pièces | Sculpture organique, personnages (voir aussi `references/organique.md`) |
| Export .glb (une pièce = un nœud, matières PBR simples) ou .step | Textures peintes ou photographiées, UV soignées, matières à nœuds |
| Itérations rapides (moins d'une seconde) | Rendu de présentation (`rendu_vitrine.py`, Cycles) |

On peut enchaîner : géométrie dans Sculta → .glb → Blender pour les textures, le rendu vitrine ou l'animation.

## Installation : aucune
`npx -y sculta-3d …` (Node 18 ou plus) télécharge le paquet au premier appel (environ 2 Mo, 5 s) puis le garde en
cache. Pas de droits admin, pas de Rust. Hors ligne : marche seulement si le cache npm l'a déjà.
La version npm (WebAssembly) n'a pas `sculta inspect` ; le binaire natif (archive Windows des Releases) l'a.

## Exemple minimal testé (chariot, 7 pièces)
`chariot.sculta` :
```
# Chariot : mètres, Z vertical, avant +X, pivot au sol
caisse = box(1.2, 0.7, 0.4, z0=0.19)
  | bevel(vertical, 0.05, segs=2)
  | shell(0.03, open_top=true)
  | mat("bois", color=(0.62, 0.42, 0.24), roughness=0.7)
def roue(px, py) = cyl(0.16, 0.08, axis="y", at=(px, py, 0.16)) | mat("caoutchouc", color=(0.08, 0.08, 0.08), roughness=0.9)
def essieu(px) = cyl(0.025, 0.7, axis="y", at=(px, 0, 0.16)) | mat("acier", color=(0.6, 0.62, 0.65), metallic=0.9, roughness=0.3)
roue_av_g = roue(0.42, 0.40)
roue_av_d = roue(0.42, -0.40)
roue_ar_g = roue(-0.42, 0.40)
roue_ar_d = roue(-0.42, -0.40)
essieu_av = essieu(0.42)
essieu_ar = essieu(-0.42)
```
Boucle :
```
npx -y sculta-3d eval --strict --critique --scene --out chariot.glb --render chariot.png chariot.sculta
```
→ lire la sortie (chaque pièce doit dire `WT=ok NM=0`, aucune ligne `lint[...]`), regarder `chariot.png` avec Read,
corriger le script, relancer. Code de sortie : 0 = bon ; 1 = erreur de script ; 3 = booléen approximatif refusé.

## Pièges vus aux essais
- **Toujours `--scene`** (eval, render, draw) : sans lui, seule la dernière pièce est exportée ou rendue.
- Un paramètre nommé `x`, `y` ou `z` masque l'axe : écrire `axis="y"` entre guillemets et nommer les paramètres
  `px, py`.
- `--critique` signale `PART_INTERSECTION` (pièces qui s'interpénètrent) et `FLOATING_SHELL` (plusieurs morceaux
  dans une pièce : en faire des pièces nommées). Les corriger plutôt que les ignorer.
- Ne jamais passer `--no-strict` pour faire passer un modèle.
- Un outil de découpe dépasse la pièce (perçage traversant) ; deux solides unis par `add` se chevauchent de 0,02.
- Préfixer les aides par `_` (`_trou = …`) : elles ne sont pas exportées.

## Commandes utiles
- `npx -y sculta-3d spec` : mémo du langage (environ 500 jetons) ; `spec --topic deform|curves|uv|remesh|scene`.
- `npx -y sculta-3d lint m.sculta` : contrôles seuls, sans fichier produit.
- `npx -y sculta-3d render --scene --view iso --size 900 --out iso.png m.sculta` : une seule vue, plus grande.
- `npx -y sculta-3d draw --scene --out plan.svg m.sculta` : plan coté en 3 vues.
- `units("mm")` en tête pour une pièce à imprimer ; le .glb est toujours ramené au mètre.
- Primitives, opérations et recettes : https://github.com/wrong-nebula/sculta/blob/main/SKILL.md

## Lien avec les scripts de la skill
- Le PNG de Sculta remplace `rendu_4_vues.py` pendant les itérations, mais il n'a ni grille ni cube de 1 m :
  avant de livrer, passer le .glb dans `rendu_4_vues.py` pour juger l'échelle (testé : le .glb Sculta s'ouvre dans
  Blender avec Z vertical et les bonnes cotes).
- `--strict --critique` remplace `verifier_maillage.py` pendant les itérations (étanchéité, contacts). Contrôle
  final sur le fichier livré : `py scripts/verifier_maillage.py m.glb --sol --axe y` (un .glb a Y vertical),
  plus `--roblox` pour Roblox (20 000 triangles au plus par pièce, testé).
- Chevauchements voulus (pièces visuelles emboîtées puis soudées dans Roblox) : `--critique` et le vérificateur
  les listent tous ; vérifier la liste, puis accepter ceux qui sont voulus.
- Roblox : écrire le modèle avec 1 unité = 1 stud (le .glb garde l'unité) ; l'import réel dans Studio envoie
  les maillages sur le compte Roblox, donc seulement avec l'accord de Maxime.

## Serveur MCP (facultatif)
Utile pour de longues séances : l'état reste en mémoire entre deux appels. 4 outils : `eval`, `inspect`, `tx`
(pour annuler), `export`. Le CLI suffit pour la boucle ci-dessus. Ne l'ajouter que si Maxime le demande.
- **Binaire natif présent** (méthode testée) : marche hors ligne, sans demande d'approbation, en portée locale
  (config privée de l'utilisateur pour ce dossier) :
  ```
  claude mcp add sculta --scope local -- <chemin>/sculta-mcp.exe
  ```
  Exemple chez Maxime : `D:/point/outils/sculta/target/release/sculta-mcp.exe`.
- **Sinon** (npx), en portée projet seulement :
  ```
  claude mcp add sculta --scope project -- cmd /c npx -y -p sculta-3d sculta-mcp
  ```
  (`cmd /c` est nécessaire sous Windows pour lancer `npx` depuis un serveur MCP.)

Testé par le protocole : `eval` strict, puis `export` avec `scene: true` écrivent le .glb et le PNG, même dans un
dossier accentué ; `export` renvoie aussi l'image dans sa réponse (l'agent la voit sans Read). Les chemins relatifs
partent du dossier où le serveur a été lancé : donner des chemins absolus. Non testé dans une vraie session Claude
Code.
