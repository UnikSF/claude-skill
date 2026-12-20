# -*- coding: utf-8 -*-
"""Bibliothèque 3D qui se remplit toute seule (HDRI, matières PBR, modèles) depuis Poly Haven (licence CC0).

  py bibliotheque.py amorcer                         kit de départ : HDRI de studio et matières courantes
  py bibliotheque.py chercher <hdri|texture|modele> [mots...] [--limite 8]
                                                     d'abord la bibliothèque locale, puis Poly Haven ; les éléments
                                                     déjà bien notés passent devant
  py bibliotheque.py obtenir <id> [--res 2k]         télécharge (ou rend le chemin s'il est déjà là)
  py bibliotheque.py lister [hdri|texture|modele]
  py bibliotheque.py retenir <reglages.json> <note/10> [commentaire]
                                                     enregistre le verdict du directeur artistique : note chaque
                                                     élément utilisé et, à 8/10 ou plus, garde les réglages comme recette
  py bibliotheque.py recettes                        recettes gardées, meilleure d'abord

Dossier : variable BIBLIO_3D, sinon D:/point/outils/3d-assets. Index : catalogue.json dans ce dossier.
Sans réseau : chercher, lister, recettes et retenir marchent ; obtenir échoue avec un message clair.
Seulement la bibliothèque standard de Python : importable aussi depuis le Python de Blender.
"""
import hashlib, json, os, sys, time, urllib.parse, urllib.request

API = "https://api.polyhaven.com"
TYPES = {"hdri": "hdris", "texture": "textures", "modele": "models"}
CARTES = {"Diffuse": "couleur", "nor_gl": "normale", "Rough": "rugosite", "Metal": "metal", "AO": "ao", "Displacement": "relief"}
KIT = {"hdri": ["studio", "photo studio", "overcast", "sunset"],
       "texture": ["painted metal", "brushed metal", "wood", "concrete", "leather", "plastic", "fabric", "rubber"]}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def racine():
    return os.environ.get("BIBLIO_3D", "D:/point/outils/3d-assets")


def _cat_chemin():
    return os.path.join(racine(), "catalogue.json")


def charger():
    try:
        with open(_cat_chemin(), encoding="utf-8") as f:
            c = json.load(f)
    except FileNotFoundError:
        c = {}
    c.setdefault("elements", {}); c.setdefault("recettes", [])
    return c


def sauver(c):
    os.makedirs(racine(), exist_ok=True)
    tmp = _cat_chemin() + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(c, f, ensure_ascii=False, indent=1)
    os.replace(tmp, _cat_chemin())          # écriture atomique : un arrêt en cours ne casse pas le catalogue


def _get(url, binaire=False):
    req = urllib.request.Request(url, headers={"User-Agent": "bibliotheque-3d/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    return data if binaire else json.loads(data.decode("utf-8"))


def note_moyenne(e):
    n = e.get("notes", [])
    return sum(n) / len(n) if n else None


def _score(texte, mots):
    texte = texte.lower()
    return sum(2 if f" {m} " in f" {texte} " else 1 for m in mots if m in texte)


def chercher(type_, mots, limite=8, en_ligne=True):
    """Liste de (id, nom, local, note) : locaux bien notés d'abord, puis Poly Haven."""
    if type_ not in TYPES:
        raise SystemExit(f"ERREUR : type inconnu « {type_} » (hdri, texture ou modele)")
    mots = [m.lower() for m in mots]
    c = charger(); res = []
    for i, e in c["elements"].items():
        if e["type"] != type_:
            continue
        s = _score(" ".join([i, e["nom"], *e.get("tags", []), *e.get("categories", [])]), mots) if mots else 1
        if s:
            nm = note_moyenne(e)
            res.append((s + (nm - 5 if nm is not None else 0), i, e["nom"], True, nm))
    vus = {r[1] for r in res}
    if en_ligne and len(res) < limite:
        try:
            tout = _get(f"{API}/assets?t={TYPES[type_]}")
            for i, e in tout.items():
                if i in vus:
                    continue
                s = _score(" ".join([i, e["name"], *e.get("tags", []), *e.get("categories", [])]), mots) if mots else 1
                if s:
                    res.append((s - 0.5 + e.get("download_count", 0) / 1e7, i, e["name"], False, None))
        except OSError as ex:
            print(f"(Poly Haven injoignable, résultats locaux seulement : {ex})")
    res.sort(key=lambda r: -r[0])
    return [r[1:] for r in res[:limite]]


def _telecharger(url, chemin, md5=None):
    if os.path.isfile(chemin) and (md5 is None or hashlib.md5(open(chemin, "rb").read()).hexdigest() == md5):
        return
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    data = _get(url, binaire=True)
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise OSError(f"fichier corrompu : {url}")
    with open(chemin + ".part", "wb") as f:
        f.write(data)
    os.replace(chemin + ".part", chemin)


def obtenir(id_, res="2k"):
    """Télécharge l'élément s'il manque ; renvoie son entrée de catalogue (chemins absolus dans 'fichiers')."""
    c = charger()
    e = c["elements"].get(id_)
    if e and all(os.path.isfile(p) for p in e["fichiers"].values()):
        return e
    try:
        info = _get(f"{API}/info/{urllib.parse.quote(id_)}")
        fic = _get(f"{API}/files/{urllib.parse.quote(id_)}")
    except OSError as ex:
        raise SystemExit(f"ERREUR : impossible d'obtenir « {id_} » (réseau ou identifiant inconnu) : {ex}")
    type_ = {0: "hdri", 1: "texture", 2: "modele"}[info["type"]]
    dossier = os.path.join(racine(), type_, id_); fichiers = {}

    def choisir(d):                       # résolution demandée, sinon la plus proche disponible
        return d.get(res) or d[sorted(d, key=lambda k: abs(int(k[:-1]) - int(res[:-1])))[0]]

    if type_ == "hdri":
        f = choisir(fic["hdri"])["hdr"]
        p = os.path.join(dossier, os.path.basename(f["url"])); _telecharger(f["url"], p, f.get("md5")); fichiers["hdri"] = p
    elif type_ == "texture":
        for cle, nom in CARTES.items():
            if cle in fic:
                f = choisir(fic[cle])["jpg"]
                p = os.path.join(dossier, os.path.basename(f["url"])); _telecharger(f["url"], p, f.get("md5")); fichiers[nom] = p
    else:
        g = choisir(fic["gltf"])["gltf"]
        p = os.path.join(dossier, os.path.basename(g["url"])); _telecharger(g["url"], p, g.get("md5")); fichiers["gltf"] = p
        for rel, f in g.get("include", {}).items():
            _telecharger(f["url"], os.path.join(dossier, rel), f.get("md5"))
    c = charger()                          # relu : un autre processus a pu écrire entre-temps
    c["elements"][id_] = {"type": type_, "nom": info["name"], "tags": info.get("tags", []),
                          "categories": info.get("categories", []), "fichiers": fichiers, "source": f"https://polyhaven.com/a/{id_}",
                          "licence": "CC0", "ajoute": time.strftime("%Y-%m-%d"), "notes": (e or {}).get("notes", [])}
    if type_ == "texture" and "dimensions" in info:
        c["elements"][id_]["taille_m"] = round(info["dimensions"][0] / 1000, 3)   # taille réelle d'une tuile, en mètres
    sauver(c)
    return c["elements"][id_]


def meilleur(type_, mots=()):
    """Meilleur élément local pour ces mots (le mieux noté), sinon le premier trouvé en ligne, téléchargé."""
    r = chercher(type_, list(mots), limite=1)
    if not r:
        r = chercher(type_, [], limite=1)
    return (r[0][0], obtenir(r[0][0])) if r else (None, None)


def retenir(reglages, note, commentaire=""):
    with open(reglages, encoding="utf-8") as f:
        r = json.load(f)
    c = charger()
    for i in r.get("elements", []):
        if i in c["elements"]:
            c["elements"][i].setdefault("notes", []).append(note)
    gardee = note >= 8
    if gardee:
        c["recettes"].append({"note": note, "commentaire": commentaire, "date": time.strftime("%Y-%m-%d"),
                              "objet": r.get("objet", ""), "reglages": r.get("reglages", {})})
        c["recettes"].sort(key=lambda x: -x["note"])
    sauver(c)
    return gardee


def main(a):
    if not a or a[0] in ("-h", "--help", "aide"):
        print(__doc__); return 0
    cmd, a = a[0], a[1:]
    opt = {}
    while "--limite" in a or "--res" in a:
        for k in ("--limite", "--res"):
            if k in a:
                i = a.index(k); opt[k[2:]] = a[i + 1]; del a[i:i + 2]
    if cmd == "amorcer":
        pris = set()
        for type_, requetes in KIT.items():
            for q in requetes:
                r = [x for x in chercher(type_, q.split(), limite=5) if x[0] not in pris][:1]   # un élément différent par requête
                if r:
                    pris.add(r[0][0]); e = obtenir(r[0][0], opt.get("res", "2k")); print(f"OK : {type_} {r[0][0]} ({e['nom']})")
        print(f"OK : bibliothèque dans {racine()}"); return 0
    if cmd == "chercher" and a:
        for i, nom, local, nm in chercher(a[0], a[1:], int(opt.get("limite", 8))):
            print(f"{i:32} {'[local]' if local else '[en ligne]':11} {f'{nm:.1f}/10' if nm is not None else '':7} {nom}")
        return 0
    if cmd == "obtenir" and a:
        e = obtenir(a[0], opt.get("res", "2k"))
        print(f"OK : {a[0]} ({e['type']})"); [print(f"  {k} : {p}") for k, p in e["fichiers"].items()]; return 0
    if cmd == "lister":
        for i, e in sorted(charger()["elements"].items()):
            if not a or e["type"] == a[0]:
                nm = note_moyenne(e)
                print(f"{e['type']:8} {i:32} {f'{nm:.1f}/10' if nm is not None else '':7} {e['nom']}")
        return 0
    if cmd == "retenir" and len(a) >= 2:
        g = retenir(a[0], float(a[1]), " ".join(a[2:]))
        print("OK : notes enregistrées" + (", réglages gardés comme recette" if g else " (sous 8/10 : pas de recette)")); return 0
    if cmd == "recettes":
        for r in charger()["recettes"]:
            print(f"{r['note']:.0f}/10  {r['date']}  {r['objet']}  {r['commentaire']}\n    {json.dumps(r['reglages'], ensure_ascii=False)}")
        return 0
    print(__doc__); return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
