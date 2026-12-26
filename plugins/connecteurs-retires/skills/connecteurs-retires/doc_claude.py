"""Documentation publique de la plateforme Claude, sans connecteur ni clé.
Usage : doc_claude.py chercher prompt caching   |   doc_claude.py lire https://platform.claude.com/docs/en/....md [--max 20000]
« chercher » compare les mots aux titres, descriptions et adresses de l'index llms.txt (pas au texte des pages)."""
import re, sys, urllib.request

INDEX = "https://platform.claude.com/llms.txt"
RACINE = "https://platform.claude.com/"


def telecharger(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "doc-claude/1"}), timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def chercher(index, mots, limite=10):
    """Pages dont le titre, la description ou l'adresse contiennent tous les mots, les titres les plus proches d'abord."""
    mots = [m.lower() for m in mots]
    pages = {}
    for titre, url, suite in re.findall(r"^\s*[-*] \[([^\]]+)\]\(([^)]+)\)(.*)$", index, re.M):
        if all(m in f"{titre} {url} {suite}".lower() for m in mots):
            pages.setdefault(url, (-sum(m in titre.lower() for m in mots), len(titre), titre, url, suite.strip(" -")))
    return [p[2:] for p in sorted(pages.values())[:limite]]


def main(args):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(args) < 2 or args[0] not in ("chercher", "lire"):
        print(__doc__); return 2
    try:
        if args[0] == "chercher":
            trouves = chercher(telecharger(INDEX), args[1:])
            for titre, url, suite in trouves:
                print(f"{titre}\n  {url}\n  {suite}" if suite else f"{titre}\n  {url}")
            if not trouves:
                print("Aucune page : essaie moins de mots, en anglais.")
            return 0 if trouves else 1
        url = args[1]
        if not url.startswith(RACINE):
            print(f"Adresse refusée : elle doit commencer par {RACINE}"); return 2
        texte = telecharger(url if url.endswith((".md", ".txt")) else url.rstrip("/") + ".md")
        maxi = int(args[args.index("--max") + 1]) if "--max" in args else 20000
        print(texte[:maxi] + (f"\n[coupé à {maxi} caractères sur {len(texte)}]" if len(texte) > maxi else ""))
        return 0
    except OSError as e:
        print(f"Documentation injoignable : {e}"); return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
