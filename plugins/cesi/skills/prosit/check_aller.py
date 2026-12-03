"""Contrôle d'un Prosit Aller avant écriture dans Notion.

Usage : python -P check_aller.py <aller.md> [<enonce.txt>]
Sortie : ✗ = écart bloquant, ⚠ = point à relire ; code de retour 1 s'il y a au moins un ✗.
L'aller est le Markdown prévu pour Notion : « # Titre », « ## Prosit aller », rubriques « ### », puces « - », plan « 1. ».
Comptage des mots : comptage visuel, articles compris ; un mot élidé reste collé (« Gestion d'incidents » = 2 mots,
« Habitudes des services » = 3 mots, « Régler la problématique » = 3 mots).
Toute modification du tableau de la Phase 1 du SKILL doit être reportée dans RULES.
"""
import re
import sys
import unicodedata
from pathlib import Path

# rubrique : (min, max éléments, min mots, max mots)
RULES = {
    "Mots-clés": (5, 8, 1, 3),
    "Contexte": (1, 1, 1, 25),
    "Problématique": (1, 1, 1, 25),
    "Contraintes": (3, 6, 1, 2),
    "Livrables": (2, 5, 1, 3),
    "Généralisation": (3, 6, 1, 2),
    "Pistes de solutions": (4, 6, 3, 5),
    "Plan d'actions": (6, 10, 3, 6),
}
ORDER = list(RULES)
HEADERS_OK = {"prosit aller"}
FORBIDDEN = [r"hypoth[eè]se", r"\bH\d\b", r"non précisé", r"supposé", r"\(exigé"]
NOT_COUNTED = set("le la les l de des du d un une au aux a et".split())
STOP = NOT_COUNTED | set("en par pour sur dans avec sans ses son sa leur leurs ce cette ces qui que se s plus moins tres".split())
NOUN_END = re.compile(r"(tion|sion|ment|age|ure|aire|ique|ite|eur|isme|ance|ence|ie)$")
VERB_END = re.compile(r"(er|ir|re|oir)$")
RE_VERBS = set("faire extraire soustraire distraire conclure inclure exclure traduire construire produire reproduire reduire "
               "detruire conduire introduire ecrire decrire lire mettre remettre soumettre permettre transmettre prendre "
               "comprendre apprendre reprendre suivre poursuivre resoudre rendre vendre connaitre reconnaitre maintenir".split())


def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[’'`]", " ", s)


def tokens(s):
    return [t for t in re.split(r"[^a-z0-9]+", norm(s)) if t]


def count_words(s):
    return len([w for w in re.split(r"[\s/]+", s.strip()) if re.search(r"\w", w)])


def canon(name):
    n = norm(name).replace("-", " ").strip(" :")
    for k in RULES:
        kk = norm(k).replace("-", " ")
        if n.rstrip("s") == kk.rstrip("s") or n.rstrip("s") in kk or kk.rstrip("s") in n:
            return k
    return name


def parse(md):
    sections, cur, title = {}, None, None
    for raw in md.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("# ") and title is None:
            title = line[2:].strip()
            continue
        m = re.match(r"(#{2,4})\s+(.*)", line)
        if m:
            name = m.group(2).strip()
            if norm(name).strip(" :") in HEADERS_OK:
                cur = None
                continue
            cur = canon(name)
            sections.setdefault(cur, [])
            continue
        if cur is None:
            continue
        item = re.sub(r"^(?:[-*•]|\d+[.)])\s*", "", line)
        item = re.sub(r"<[^>]+>|\*\*", "", item).strip()
        if item:
            sections[cur].append(item)
    return title, sections


def load_enonce(path):
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    keep = [l for l in lines if not re.match(r"\s*(OBJECTIFS|Bloc\s|PROSIT\s*[:-])", l, flags=re.I)]
    return norm("\n".join(keep)), "\n".join(keep)


SUFFIXES = ("abilites", "abilite", "ibilites", "ibilite", "ements", "ement", "ations", "ation", "ites", "ite", "ibles",
            "ible", "ables", "able", "ages", "age", "antes", "ante", "ants", "ant", "ees", "ee", "es", "e", "s", "x")


def stem(w):
    for suf in SUFFIXES:
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            return w[: len(w) - len(suf)]
    return w


def in_enonce(word, enonce):
    st = stem(norm(word))
    st = st if len(st) <= 5 else st[: max(5, len(st) - 1)]
    return re.search(r"\b" + re.escape(st), enonce) is not None


def main():
    md = Path(sys.argv[1]).read_text(encoding="utf-8")
    enonce, enonce_raw = load_enonce(sys.argv[2]) if len(sys.argv) > 2 else (None, None)
    title, sec = parse(md)
    errs, warns = [], []
    if "## Prosit aller" not in md:
        errs.append("En-tête « ## Prosit aller » manquant")
    if not title or not re.fullmatch(r".+ - Prosit \d+", title):
        errs.append(f"Titre « {title} » : attendu « <Matière> - Prosit <N> »")
    present = [k for k in sec if k in RULES]
    extra = [k for k in sec if k not in RULES]
    if extra:
        errs.append(f"Rubriques en trop : {extra}")
    missing = [k for k in ORDER if k not in sec]
    if missing:
        errs.append(f"Rubriques manquantes : {missing}")
    if present != [k for k in ORDER if k in present]:
        errs.append(f"Ordre des rubriques : {present}")
    for k, items in sec.items():
        if k not in RULES:
            continue
        lo, hi, wlo, whi = RULES[k]
        if not lo <= len(items) <= hi:
            errs.append(f"{k} : {len(items)} élément(s), attendu {lo} à {hi}")
        for it in items:
            n = count_words(it)
            if not wlo <= n <= whi:
                errs.append(f"{k} : « {it} » compte {n} mots (attendu {wlo} à {whi})")
            if k not in ("Contexte", "Problématique"):
                if re.search(r"[(:;]|\.$", it):
                    errs.append(f"{k} : « {it} » contient une parenthèse, un deux-points ou un point")
                if re.search(r"[/,]", it) and not (enonce_raw and norm(it) in norm(enonce_raw)):
                    warns.append(f"{k} : « {it} » énumère avec « / » ou « , » : seulement si la forme est dans l'énoncé")
            if enonce and k != "Généralisation":
                for sig in re.findall(r"\b[A-Z][A-Z0-9]{1,}\b", it):
                    if not re.search(r"\b" + re.escape(norm(sig)) + r"\b", enonce):
                        errs.append(f"{k} : sigle « {sig} » absent de l'énoncé")
    ctx = sec.get("Contexte", [])
    if ctx:
        if len(re.findall(r"[.!?](?:\s|$)", ctx[0].strip())) > 1:
            errs.append("Contexte : plus d'une phrase")
        if re.search(r"\d", ctx[0]):
            errs.append("Contexte : pas de chiffre")
    pb = sec.get("Problématique", [])
    if pb and (not pb[0].rstrip().endswith("?") or pb[0].count("?") > 1):
        errs.append("Problématique : une seule question, terminée par « ? »")
    plan = sec.get("Plan d'actions", [])
    if plan:
        if norm(plan[0]).replace("-", " ").strip() != "definir les mots cles":
            errs.append(f"Plan : la 1re étape doit être « Définir les mots-clés » (trouvé « {plan[0]} »)")
        if norm(plan[-1]).strip() != "regler la problematique":
            errs.append(f"Plan : la dernière étape doit être « Régler la problématique » (trouvé « {plan[-1]} »)")
    for k in ("Pistes de solutions", "Plan d'actions"):
        for i, it in enumerate(sec.get(k, [])):
            t = tokens(it)
            first = t[0] if t else ""
            if first == "se" and len(t) > 1:
                first = t[1]
            if first not in RE_VERBS and (not VERB_END.search(first) or (NOUN_END.search(first) and not first.endswith(("er", "ir", "oir")))):
                errs.append(f"{k} : « {it} » ne commence pas par un verbe à l'infinitif")
    def content(s):
        return {stem(t)[:6] for t in tokens(s)[1:] if t not in STOP and len(t) > 3}
    for pi in sec.get("Pistes de solutions", []):
        for st in plan[1:-1]:
            common = content(pi) & content(st)
            if norm(pi) == norm(st) or len(common) >= 2 or (len(content(pi)) == 1 and common):
                warns.append(f"Piste « {pi} » et étape « {st} » reprennent le même complément")
    if enonce:
        for kw in sec.get("Mots-clés", []):
            miss = [t for t in tokens(kw) if t not in STOP and not in_enonce(t, enonce)]
            if miss:
                errs.append(f"Mot-clé « {kw} » : {miss} absent(s) de l'énoncé")
        for c in sec.get("Contraintes", []):
            miss = [t for t in tokens(c) if t not in STOP and not in_enonce(t, enonce)]
            if miss:
                warns.append(f"Contrainte « {c} » : {miss} absent(s) de l'énoncé")
    seen = {}
    for k in ("Mots-clés", "Contraintes", "Livrables", "Généralisation", "Pistes de solutions"):
        for it in sec.get(k, []):
            key = norm(it).strip()
            if key in seen and seen[key] != k:
                warns.append(f"Doublon « {it} » en {seen[key]} et en {k}")
            seen.setdefault(key, k)
    for liv in sec.get("Livrables", []):
        if re.match(r"(gestion|administration|mise en place|organisation|amelioration)\b", norm(liv)):
            warns.append(f"Livrable « {liv} » : une activité ou un objectif, pas un objet à rendre")
    plan_stems = {stem(t) for st_ in plan[1:-1] for t in tokens(st_) if t not in STOP}
    for k in ("Livrables",):
        for it in sec.get(k, []):
            full = [stem(t) for t in tokens(it) if t not in STOP and len(t) > 3]
            if full and not any(any(ps[:5] == f[:5] for ps in plan_stems) for f in full):
                warns.append(f"{k} « {it} » : aucune étape du plan ne la traite")
    if plan and not any(re.match(r"(verifier|tester|controler|valider)\b", norm(st_)) for st_ in plan):
        warns.append("Plan : pas d'étape « Vérifier … » ou « Tester … » avant la fin (à ajouter si le résultat est vérifiable)")
    for pat in FORBIDDEN:
        for m in re.finditer(pat, md, flags=re.I):
            errs.append(f"Mot interdit « {m.group(0)} »")
    for w in warns:
        print("⚠ " + w)
    for e in errs:
        print("✗ " + e)
    if errs:
        sys.exit(1)
    print("✓ Aller conforme" + (" (relire les ⚠)" if warns else ""))


if __name__ == "__main__":
    main()
