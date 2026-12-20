# -*- coding: utf-8 -*-
"""Légendes techniques sur un rendu de rendu_vitrine.py (style planche d'éclaté) : trait fin, point, nom, détail.

Usage : py legendes.py rendu.png legendes.json sortie.png [--titre "TITRE"] [--sous_titre "texte"]
legendes.json : {"Bloc_*": ["Bloc moteur", "fonte alu, 6 cylindres"], "Admission_*": ["Admission", "..."]}
Les positions viennent de rendu.json (clé « ecran », écrite par rendu_vitrine.py) : moyenne des objets du motif.
"""
import fnmatch, json, os, sys
from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding="utf-8")
ACCENT = (255, 140, 40)


def police(taille, gras=False):
    for nom in (("segoeuib.ttf" if gras else "segoeui.ttf"), "arial.ttf"):
        try: return ImageFont.truetype(os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", nom), taille)
        except OSError: pass
    return ImageFont.load_default()


def poser(rendu, legendes, sortie, titre=None, sous_titre=None):
    ecran = json.load(open(os.path.splitext(rendu)[0] + ".json", encoding="utf-8"))["ecran"]
    im = Image.open(rendu).convert("RGB"); W, H = im.size; d = ImageDraw.Draw(im, "RGBA")
    f_nom, f_det = police(int(H * 0.026), True), police(int(H * 0.019))
    points = []
    for motif, (nom, detail) in legendes.items():
        pts = [v for k, v in ecran.items() if fnmatch.fnmatchcase(k, motif)]
        if not pts: print(f"aucun objet pour {motif}"); continue
        points.append((sum(p[0] for p in pts) / len(pts) * W, sum(p[1] for p in pts) / len(pts) * H, nom, detail))
    # étiquettes dans la marge la plus proche (gauche ou droite), rangées par hauteur sans chevauchement
    for cote in ("g", "d"):
        lot = sorted([p for p in points if (p[0] < W / 2) == (cote == "g")], key=lambda p: p[1])
        y_min = H * 0.12
        for x, y, nom, detail in lot:
            ly = max(y, y_min); y_min = ly + H * 0.09
            lx = W * 0.06 if cote == "g" else W * 0.94
            coude = lx + (W * 0.08 if cote == "g" else -W * 0.08)
            d.line([(x, y), (coude, ly), (lx, ly)], fill=(255, 255, 255, 170), width=max(1, W // 900))
            r = W * 0.004; d.ellipse([x - r, y - r, x + r, y + r], fill=ACCENT)
            ancre = "ls" if cote == "g" else "rs"
            boites = [d.textbbox((lx, ly - H * 0.008), nom.upper(), font=f_nom, anchor=ancre),
                      d.textbbox((lx, ly + H * 0.028), detail, font=f_det, anchor=ancre)]
            m = H * 0.012                                # cartouche sombre : texte lisible sur fond clair ou pièce
            d.rounded_rectangle([min(b[0] for b in boites) - m, min(b[1] for b in boites) - m,
                                 max(b[2] for b in boites) + m, max(b[3] for b in boites) + m], radius=m, fill=(8, 9, 12, 185))
            d.text((lx, ly - H * 0.008), nom.upper(), font=f_nom, fill=(255, 255, 255), anchor=ancre)
            d.text((lx, ly + H * 0.028), detail, font=f_det, fill=(200, 200, 205), anchor=ancre)
    if titre:
        d.rectangle([W * 0.04, H * 0.045, W * 0.04 + W * 0.004, H * 0.1], fill=ACCENT)
        d.text((W * 0.052, H * 0.04), titre, font=police(int(H * 0.034), True), fill=(255, 255, 255))
        if sous_titre: d.text((W * 0.052, H * 0.08), sous_titre, font=f_det, fill=(190, 190, 195))
    im.save(sortie); print(f"OK : légendes {sortie} ({len(points)} pièce(s))")


if __name__ == "__main__":
    a = sys.argv[1:]
    opt = {a[i][2:]: a[i + 1] for i in range(len(a)) if a[i].startswith("--")}
    pos = [x for i, x in enumerate(a) if not x.startswith("--") and (i == 0 or not a[i - 1].startswith("--"))]
    if len(pos) != 3: sys.exit(__doc__)
    poser(pos[0], json.load(open(pos[1], encoding="utf-8")), pos[2], opt.get("titre"), opt.get("sous_titre"))
