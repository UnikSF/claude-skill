#!/usr/bin/env python3
"""archi.py : agents en dossiers (fiche AGENT.md, état ETAT.md, purge).

Règles du modèle : references/cycle.md du skill dev-team:architecture.
Bibliothèque standard seulement. Lancer par `py archi.py ...` depuis la racine du projet.

  archi.py [racine]                       table des agents
  archi.py nouveau <dossier> [--role ..]  crée un agent (n'écrase jamais)
  archi.py verifier [racine]              contrôle fiches, états, dossiers
  archi.py purger <dossier>               vide _tmp/ (et travail/ si l'état est validé)
"""
import datetime
import os
import re
import shutil
import stat
import sys
from pathlib import Path

IGNORES = {".git", "node_modules", ".claude", "_tmp", "travail", "__pycache__", "gabarits-agent"}
ENTETE_AGENT = ["agent", "role", "modele", "lance_par", "mots"]
SECTIONS_AGENT = ["Mission", "Lit", "Outils", "Fait", "Écrit", "Fin de tâche", "Vérification"]
ENTETE_ETAT = ["statut", "maj", "tache"]
SECTIONS_ETAT = ["Fait", "En cours", "Prochaine action", "Gardé pour l'étape", "Questions"]
STATUTS = ["libre", "en cours", "bloqué", "à valider", "validé"]
MAX_AGENT = 80
MAX_ETAT = 30
SOUS_DOSSIERS = ("_tmp", "travail")


# ---------- lecture ----------
def lire(chemin):
    return Path(chemin).read_text(encoding="utf-8")


def entete(texte):
    """Retourne le dictionnaire de l'en-tête `---` (clé: valeur), vide s'il n'y en a pas."""
    lignes = texte.splitlines()
    if not lignes or lignes[0].strip() != "---":
        return {}
    res = {}
    for ligne in lignes[1:]:
        if ligne.strip() == "---":
            return res
        m = re.match(r"^([\w-]+):\s*(.*)$", ligne)
        if m:
            res[m.group(1)] = m.group(2).strip()
    return {}  # en-tête jamais fermé


def sections(texte):
    """Titres `## ...` du texte, avec leur contenu."""
    res, cle = {}, None
    for ligne in texte.splitlines():
        m = re.match(r"^##\s+(.+?)\s*$", ligne)
        if m:
            cle = m.group(1)
            res[cle] = []
        elif cle is not None:
            res[cle].append(ligne)
    return {k: "\n".join(v) for k, v in res.items()}


def trouver_agents(racine):
    racine = Path(racine)
    agents = []
    for dossier, sous, fichiers in os.walk(racine, followlinks=False):
        sous[:] = sorted(d for d in sous if d not in IGNORES)
        if "AGENT.md" in fichiers:
            agents.append(Path(dossier))
    return sorted(agents)


# ---------- liens et suppression sûre ----------
def est_lien(chemin):
    """Vrai pour un lien symbolique ou une jonction Windows (jamais suivis)."""
    try:
        st = os.lstat(chemin)
    except OSError:
        return False
    if stat.S_ISLNK(st.st_mode):
        return True
    return bool(getattr(st, "st_file_attributes", 0) & 0x400)  # FILE_ATTRIBUTE_REPARSE_POINT


def retirer_lien(chemin):
    try:
        os.unlink(chemin)
    except OSError:
        os.rmdir(chemin)  # lien de dossier sous Windows


def effacer(chemin):
    """Supprime chemin ; un lien est retiré sans être suivi."""
    chemin = str(chemin)
    if est_lien(chemin):
        retirer_lien(chemin)
    elif os.path.isdir(chemin):
        for nom in os.listdir(chemin):
            effacer(os.path.join(chemin, nom))
        os.rmdir(chemin)
    else:
        try:
            os.unlink(chemin)
        except PermissionError:
            os.chmod(chemin, stat.S_IWRITE)
            os.unlink(chemin)


def contenu(dossier):
    d = Path(dossier)
    if not d.is_dir():
        return []
    return sorted(p.name for p in d.iterdir())


# ---------- commandes ----------
def cmd_table(racine):
    agents = trouver_agents(racine)
    if not agents:
        print("Aucun agent (aucun dossier ne contient AGENT.md).")
        return 0
    lignes = [("dossier", "rôle", "modèle", "statut", "maj")]
    for a in agents:
        eh = entete(lire(a / "AGENT.md"))
        es = entete(lire(a / "ETAT.md")) if (a / "ETAT.md").is_file() else {}
        try:
            nom = a.relative_to(racine).as_posix()
        except ValueError:
            nom = str(a)
        lignes.append((nom or ".", eh.get("role", "?"), eh.get("modele", "?"),
                       es.get("statut", "?"), es.get("maj", "?")))
    larg = [max(len(l[i]) for l in lignes) for i in range(5)]
    for l in lignes:
        print("  ".join(c.ljust(larg[i]) for i, c in enumerate(l)).rstrip())
    return 0


def dossier_gabarits():
    ici = Path(__file__).resolve().parent
    for c in (ici / "gabarits-agent", ici.parent / "templates"):
        if (c / "AGENT.md").is_file() and (c / "ETAT.md").is_file():
            return c
    return None


def ajouter_gitignore(racine):
    gi = Path(racine) / ".gitignore"
    lignes = lire(gi).splitlines() if gi.is_file() else []
    if any(l.strip() in ("_tmp/", "**/_tmp/", "_tmp") for l in lignes):
        return False
    texte = "\n".join(lignes) + ("\n" if lignes else "") + "_tmp/\n"
    gi.write_text(texte, encoding="utf-8", newline="\n")
    return True


def cmd_nouveau(dossier, role, racine):
    gab = dossier_gabarits()
    if gab is None:
        print("Gabarits introuvables (dossier gabarits-agent/ à côté de archi.py, ou ../templates).")
        return 1
    dossier = Path(dossier)
    dossier.mkdir(parents=True, exist_ok=True)
    nom = dossier.resolve().name
    aujourdhui = datetime.date.today().isoformat()
    for fichier in ("AGENT.md", "ETAT.md"):
        cible = dossier / fichier
        if cible.exists():
            print(f"existe déjà, laissé tel quel : {cible}")
            continue
        texte = lire(gab / fichier).replace("<nom>", nom).replace("<AAAA-MM-JJ>", aujourdhui)
        if fichier == "AGENT.md" and role:
            texte = re.sub(r"^role:.*$", lambda m: "role: " + role, texte, count=1, flags=re.M)
        cible.write_text(texte, encoding="utf-8", newline="\n")
        print(f"créé : {cible}")
    for sous in SOUS_DOSSIERS:
        (dossier / sous).mkdir(exist_ok=True)
    if ajouter_gitignore(racine):
        print("ajouté à .gitignore : _tmp/")
    return 0


def chemins_lit(agent):
    """Chemins entre accents graves de `## Lit`, avant « Ne lit pas »."""
    texte = sections(lire(agent / "AGENT.md")).get("Lit", "")
    gardes = []
    for ligne in texte.splitlines():
        if re.match(r"^\s*(?:[-*]\s*)?\**Ne lit pas", ligne):
            break
        gardes.append(ligne)
    res = []
    for c in re.findall(r"`([^`]+)`", "\n".join(gardes)):
        if re.search(r"[<>*?\s]", c) or not re.search(r"[/.]", c):
            continue  # gabarit, motif, commande ou mot simple : pas un chemin
        res.append(c)
    return res


def cmd_verifier(racine):
    racine = Path(racine)
    erreurs = []
    agents = trouver_agents(racine)
    for a in agents:
        def rel(p):
            try:
                return Path(p).relative_to(racine).as_posix()
            except ValueError:
                return str(p)
        nom = rel(a) or "."
        texte = lire(a / "AGENT.md")
        eh = entete(texte)
        for cle in ENTETE_AGENT:
            if not eh.get(cle):
                erreurs.append(f"{nom}/AGENT.md : en-tête « {cle} » absent ou vide")
        sec = sections(texte)
        for s in SECTIONS_AGENT:
            if s not in sec:
                erreurs.append(f"{nom}/AGENT.md : section « ## {s} » absente")
        n = len(texte.splitlines())
        if n > MAX_AGENT:
            erreurs.append(f"{nom}/AGENT.md : {n} lignes (au plus {MAX_AGENT})")
        for c in chemins_lit(a):
            p = Path(c)
            if not (p.exists() or (a / c).exists() or (racine / c).exists()):
                erreurs.append(f"{nom}/AGENT.md : chemin de « Lit » introuvable : {c}")
        etat = a / "ETAT.md"
        statut = None
        if not etat.is_file():
            erreurs.append(f"{nom} : ETAT.md absent")
        else:
            te = lire(etat)
            ee = entete(te)
            for cle in ENTETE_ETAT:
                if not ee.get(cle):
                    erreurs.append(f"{nom}/ETAT.md : en-tête « {cle} » absent ou vide")
            se = sections(te)
            for s in SECTIONS_ETAT:
                if s not in se:
                    erreurs.append(f"{nom}/ETAT.md : section « ## {s} » absente")
            n = len(te.splitlines())
            if n > MAX_ETAT:
                erreurs.append(f"{nom}/ETAT.md : {n} lignes (au plus {MAX_ETAT})")
            statut = ee.get("statut")
            if statut is not None and statut not in STATUTS:
                erreurs.append(f"{nom}/ETAT.md : statut inconnu « {statut} » (attendu : {', '.join(STATUTS)})")
        if statut != "en cours" and contenu(a / "_tmp"):
            erreurs.append(f"{nom}/_tmp : doit être vide (statut {statut or 'inconnu'}), lancer purger")
        if statut == "validé" and contenu(a / "travail"):
            erreurs.append(f"{nom}/travail : doit être vide (statut validé), lancer purger")
    if erreurs:
        print("\n".join(erreurs))
        print(f"{len(erreurs)} erreur(s)")
        return 1
    print("OK")
    return 0


def cmd_purger(dossier):
    agent = Path(dossier)
    if not (agent / "AGENT.md").is_file():
        print(f"Refusé : pas de AGENT.md dans {agent} (ce n'est pas un dossier d'agent).")
        return 1
    agent_reel = agent.resolve()
    statut = None
    if (agent / "ETAT.md").is_file():
        statut = entete(lire(agent / "ETAT.md")).get("statut")
    cibles = ["_tmp"] + (["travail"] if statut == "validé" else [])
    code = 0
    for sous in cibles:
        p = agent / sous
        if not os.path.lexists(p):
            continue
        # le sous-dossier doit être un vrai dossier, directement sous l'agent
        if est_lien(p) or not p.is_dir() or p.resolve() != agent_reel / sous:
            print(f"Refusé : {p} est un lien ou sort du dossier de l'agent, rien n'est effacé dedans.")
            code = 1
            continue
        for nom in sorted(os.listdir(p)):
            e = p / nom
            print(f"efface : {e}")
            effacer(e)
    if statut != "validé" and os.path.isdir(agent / "travail") and contenu(agent / "travail"):
        print("travail/ gardé (statut non validé)")
    return code


def main(argv):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    args = argv[1:]
    cmd = args[0] if args else None
    if cmd == "nouveau":
        reste = args[1:]
        role = ""
        if "--role" in reste:
            i = reste.index("--role")
            if i + 1 >= len(reste):
                print("--role demande un texte")
                return 2
            role = reste[i + 1]
            del reste[i:i + 2]
        if len(reste) != 1:
            print('usage : archi.py nouveau <dossier> [--role "…"]')
            return 2
        return cmd_nouveau(reste[0], role, Path.cwd())
    if cmd == "verifier":
        return cmd_verifier(Path(args[1]) if len(args) > 1 else Path.cwd())
    if cmd == "purger":
        if len(args) != 2:
            print("usage : archi.py purger <dossier>")
            return 2
        return cmd_purger(args[1])
    if cmd in (None,) or not cmd.startswith("-") and Path(cmd).is_dir():
        return cmd_table(Path(cmd) if cmd else Path.cwd())
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
