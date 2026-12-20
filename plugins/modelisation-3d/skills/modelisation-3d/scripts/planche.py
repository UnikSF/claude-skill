# -*- coding: utf-8 -*-
"""Planche du directeur artistique : références réelles, rendu précédent, rendu actuel, et deux zooms du rendu actuel.

  py planche.py <sortie.png> <rendu.png> [--ref photo1.jpg photo2.jpg ...] [--avant rendu_precedent.png]

Le directeur artistique juge sur cette planche, pas sur le rendu seul : sans photo réelle à côté, un rendu « propre »
paraît toujours bon. Les zooms (x2, centre et tiers bas) montrent les défauts invisibles en petit : arêtes trop vives,
textures étirées, objets qui flottent, bruit. Dépendance : Pillow (`py -m pip install --user pillow`).
"""
import os, sys

from PIL import Image, ImageDraw, ImageFont

H = 520           # hauteur d'une vignette
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def police(t):
    for f in ("C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, t)
        except OSError: continue
    return ImageFont.load_default()


def vignette(chemin, titre):
    im = Image.open(chemin).convert("RGB")
    im = im.resize((max(1, round(im.width * H / im.height)), H), Image.LANCZOS)
    return titre, im


def zoom(im, cx, cy, titre):
    w, h = im.width // 4, im.height // 4
    x = min(max(0, int(im.width * cx - w)), im.width - 2 * w)      # zone de 2w x 2h, toujours dans l'image
    y = min(max(0, int(im.height * cy - h)), im.height - 2 * h)
    return titre, im.crop((x, y, x + w * 2, y + h * 2)).resize((round(H * 1.33), H), Image.LANCZOS)


def main(a):
    if len(a) < 2:
        print(__doc__); return 1
    sortie, rendu, refs, avant, i = a[0], a[1], [], None, 2
    while i < len(a):
        if a[i] == "--ref":
            i += 1
            while i < len(a) and not a[i].startswith("--"): refs.append(a[i]); i += 1
        elif a[i] == "--avant": avant = a[i + 1]; i += 2
        else: print(f"ERREUR : argument inconnu : {a[i]}"); return 1
    for f in [rendu, *refs, *([avant] if avant else [])]:
        if not os.path.isfile(f): print(f"ERREUR : image introuvable : {f}"); return 1
    haut = [vignette(r, f"RÉFÉRENCE {n + 1}") for n, r in enumerate(refs)]
    if avant: haut.append(vignette(avant, "RENDU PRÉCÉDENT"))
    haut.append(vignette(rendu, "RENDU ACTUEL"))
    plein = Image.open(rendu).convert("RGB")
    bas = [zoom(plein, 0.5, 0.45, "ZOOM x2 : CENTRE"), zoom(plein, 0.5, 0.72, "ZOOM x2 : CONTACT AU SOL")]
    marge, bandeau = 16, 40
    larg = max(sum(im.width for _, im in rang) + marge * (len(rang) + 1) for rang in (haut, bas))
    planche = Image.new("RGB", (larg, 2 * (H + bandeau) + 3 * marge), (24, 24, 28))
    d = ImageDraw.Draw(planche); f = police(24)
    for ligne, rang in enumerate((haut, bas)):
        x, y = marge, marge + ligne * (H + bandeau + marge)
        for titre, im in rang:
            d.text((x, y + 4), titre, fill=(235, 235, 235), font=f)
            planche.paste(im, (x, y + bandeau)); x += im.width + marge
    os.makedirs(os.path.dirname(os.path.abspath(sortie)), exist_ok=True)
    planche.save(sortie)
    print(f"OK : planche {sortie} ({len(refs)} référence(s){', rendu précédent' if avant else ''})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
