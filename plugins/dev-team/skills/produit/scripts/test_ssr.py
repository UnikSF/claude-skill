"""Tests de la partie pure de ssr.py (sans réseau ni modèle)."""

import contextlib
import io
import json
import math
import os
import random
import tempfile
import unittest

import ssr


class TestPmfSsr(unittest.TestCase):
    def test_somme_egale_un(self):
        for sims in ([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95],
                     [-0.2, 0.0, 0.5, 0.1, 0.3, 0.4, 0.2, 0.6, 0.7, 0.1]):
            for t in (0.0, 0.2, 1.0, 5.0):
                self.assertAlmostEqual(sum(ssr.pmf_ssr(sims, t)), 1.0, places=9)

    def test_soustraction_du_minimum(self):
        pmf = ssr.pmf_ssr([0.2, 0.4, 0.6])
        # 0.2 - 0.2 = 0 -> probabilité nulle ; puis 0.2 et 0.4 normalisés
        self.assertEqual(pmf[0], 0.0)
        self.assertAlmostEqual(pmf[1], 0.2 / 0.6)
        self.assertAlmostEqual(pmf[2], 0.4 / 0.6)

    def test_invariance_par_decalage(self):
        a = ssr.pmf_ssr([0.1, 0.3, 0.5, 0.2])
        b = ssr.pmf_ssr([0.6, 0.8, 1.0, 0.7])
        for x, y in zip(a, b):
            self.assertAlmostEqual(x, y)

    def test_epsilon_evite_les_zeros(self):
        pmf = ssr.pmf_ssr([0.2, 0.4, 0.6], epsilon=0.01)
        self.assertGreater(pmf[0], 0.0)
        self.assertAlmostEqual(sum(pmf), 1.0)

    def test_temperature_grande_aplatit(self):
        sims = [0.1, 0.3, 0.9]
        pointue = ssr.pmf_ssr(sims, 0.5)
        normale = ssr.pmf_ssr(sims, 1.0)
        plate = ssr.pmf_ssr(sims, 10.0)
        self.assertLess(plate[2], normale[2])
        self.assertLess(normale[2], pointue[2])

    def test_temperature_zero_donne_un_pic(self):
        self.assertEqual(ssr.pmf_ssr([0.1, 0.9, 0.5], 0.0), [0.0, 1.0, 0.0])

    def test_temperature_zero_ex_aequo(self):
        self.assertEqual(ssr.pmf_ssr([0.9, 0.1, 0.9], 0.0), [0.5, 0.0, 0.5])

    def test_toutes_egales_donne_uniforme(self):
        pmf = ssr.pmf_ssr([0.5] * 10)
        for p in pmf:
            self.assertAlmostEqual(p, 0.1)
        self.assertAlmostEqual(ssr.esperance(pmf), 5.5)

    def test_toutes_egales_avec_epsilon_reste_uniforme(self):
        pmf = ssr.pmf_ssr([0.5] * 4, epsilon=0.01)
        for p in pmf:
            self.assertAlmostEqual(p, 0.25)

    def test_minimum_ex_aequo(self):
        pmf = ssr.pmf_ssr([0.1, 0.1, 0.5])
        self.assertEqual(pmf, [0.0, 0.0, 1.0])

    def test_entrees_invalides(self):
        with self.assertRaises(ValueError):
            ssr.pmf_ssr([])
        with self.assertRaises(ValueError):
            ssr.pmf_ssr([0.1, 0.2], temperature=-1)

    def test_temperature_tres_petite_ne_deborde_pas(self):
        pmf = ssr.pmf_ssr([0.1, 0.2, 0.9], temperature=0.001)
        self.assertAlmostEqual(sum(pmf), 1.0)
        self.assertGreater(pmf[2], 0.99)


class TestEsperance(unittest.TestCase):
    def test_pic_sur_une_note(self):
        pmf = [0.0] * 10
        pmf[6] = 1.0
        self.assertAlmostEqual(ssr.esperance(pmf), 7.0)

    def test_melange(self):
        self.assertAlmostEqual(ssr.esperance([0.5, 0.0, 0.5], [1, 2, 3]), 2.0)
        self.assertAlmostEqual(ssr.esperance([0.25] * 4, [1, 2, 3, 4]), 2.5)

    def test_echelle_ramenee_sur_dix(self):
        self.assertEqual(ssr.echelle(10), [float(k) for k in range(1, 11)])
        self.assertEqual(ssr.echelle(5), [1.0, 3.25, 5.5, 7.75, 10.0])
        # PMF à 5 niveaux : pic sur le 4e niveau -> 7,75 ; uniforme -> 5,5
        self.assertAlmostEqual(ssr.esperance([0, 0, 0, 1, 0]), 7.75)
        self.assertAlmostEqual(ssr.esperance([0.2] * 5), 5.5)

    def test_notes_croissantes_avec_la_similarite(self):
        bas = ssr.esperance(ssr.pmf_ssr([0.9, 0.6, 0.3, 0.2, 0.1, 0.0, 0.0, 0.0, 0.0, 0.0]))
        haut = ssr.esperance(ssr.pmf_ssr([0.0, 0.0, 0.0, 0.0, 0.0, 0.1, 0.2, 0.3, 0.6, 0.9]))
        self.assertLess(bas, haut)


class TestVecteurs(unittest.TestCase):
    def test_cosinus(self):
        self.assertAlmostEqual(ssr.cosinus([1, 0], [1, 0]), 1.0)
        self.assertAlmostEqual(ssr.cosinus([1, 0], [0, 1]), 0.0)
        self.assertAlmostEqual(ssr.cosinus([1, 0], [-1, 0]), -1.0)
        self.assertEqual(ssr.cosinus([0, 0], [1, 1]), 0.0)

    def test_note_avis_moyenne_des_jeux(self):
        # ancres : la note k est le vecteur unité de l'axe k (dimension 10)
        jeu = [[1.0 if i == k else 0.0 for i in range(10)] for k in range(10)]
        avis = [0.0] * 10
        avis[8] = 1.0  # proche de l'ancre de la note 9
        note, pmf = ssr.note_avis(avis, [jeu, jeu])
        self.assertAlmostEqual(sum(pmf), 1.0)
        self.assertAlmostEqual(note, 9.0)
        avis_bas = [0.0] * 10
        avis_bas[0] = 1.0
        note_bas, _ = ssr.note_avis(avis_bas, [jeu])
        self.assertAlmostEqual(note_bas, 1.0)

    def test_note_avis_cinq_niveaux(self):
        jeu = [[1.0 if i == k else 0.0 for i in range(5)] for k in range(5)]
        note, pmf = ssr.note_avis([0, 0, 0, 0, 1.0], [jeu])
        self.assertEqual(len(pmf), 5)
        self.assertAlmostEqual(note, 10.0)
        note_mil, _ = ssr.note_avis([0, 0, 1.0, 0, 0], [jeu])
        self.assertAlmostEqual(note_mil, 5.5)

    def test_moyenne_pmf(self):
        self.assertEqual(ssr.moyenne_pmf([[1.0, 0.0], [0.0, 1.0]]), [0.5, 0.5])


class TestResume(unittest.TestCase):
    def test_moyenne_ecart_type(self):
        r = ssr.resume_notes([4.0, 6.0, 8.0])
        self.assertEqual(r["n"], 3)
        self.assertAlmostEqual(r["moyenne_brute"], 6.0)
        self.assertAlmostEqual(r["ecart_type_brut"], 2.0)
        self.assertEqual(r["distribution_brute"]["6"], 1)
        self.assertEqual(sum(r["distribution_brute"].values()), 3)
        for cle in ("moyenne_calibree", "ecart_type_calibre", "ic90_calibre", "distribution_calibree"):
            self.assertIsNone(r[cle])

    def test_champs_calibres_et_ic90(self):
        r = ssr.resume_notes([1.0, 2.0, 3.0], [4.0, 6.0, 8.0])
        self.assertAlmostEqual(r["moyenne_brute"], 2.0)
        self.assertAlmostEqual(r["moyenne_calibree"], 6.0)
        self.assertAlmostEqual(r["ecart_type_calibre"], 2.0)
        demi = 2.920 * 2.0 / math.sqrt(3)  # Student, 2 ddl
        self.assertAlmostEqual(r["ic90_calibre"][0], 6.0 - demi)
        self.assertAlmostEqual(r["ic90_calibre"][1], 6.0 + demi)
        self.assertEqual(r["distribution_calibree"]["8"], 1)
        self.assertEqual(r["min_calibree"], 4.0)
        self.assertEqual(r["max_calibree"], 8.0)

    def test_ic90_borne_a_l_echelle(self):
        r = ssr.resume_notes([1.0, 9.0], [1.0, 10.0])
        self.assertEqual(r["ic90_calibre"], [1.0, 10.0])

    def test_un_seul_avis(self):
        r = ssr.resume_notes([7.2], [8.0])
        self.assertEqual(r["ecart_type_brut"], 0.0)
        self.assertEqual(r["ecart_type_calibre"], 0.0)
        self.assertIsNone(r["ic90_calibre"])

    def test_longueurs_differentes(self):
        with self.assertRaises(ValueError):
            ssr.resume_notes([1.0, 2.0], [3.0])

    def test_quantile_student(self):
        self.assertAlmostEqual(ssr.quantile_student_95(1), 6.314)
        self.assertAlmostEqual(ssr.quantile_student_95(19), 1.729)
        self.assertAlmostEqual(ssr.quantile_student_95(30), 1.697)
        self.assertAlmostEqual(ssr.quantile_student_95(60), 1.671, places=3)
        self.assertAlmostEqual(ssr.quantile_student_95(120), 1.658, places=3)
        with self.assertRaises(ValueError):
            ssr.quantile_student_95(0)


class TestArrondi(unittest.TestCase):
    def test_demis_vers_le_haut_sans_biais_pair(self):
        # round() de Python arrondit 2,5 à 2 et 4,5 à 4 (arrondi pair) : pas ici
        self.assertEqual(ssr.arrondi(2.5), 3)
        self.assertEqual(ssr.arrondi(3.5), 4)
        self.assertEqual(ssr.arrondi(4.5), 5)
        self.assertEqual(ssr.arrondi(4.49), 4)
        self.assertEqual(ssr.arrondi(9.5), 10)

    def test_distribution_bornee(self):
        d = ssr.distribution([0.2, 2.5, 4.5, 10.4, 10.0])
        self.assertEqual(d["1"], 1)
        self.assertEqual(d["3"], 1)
        self.assertEqual(d["5"], 1)
        self.assertEqual(d["10"], 2)
        self.assertEqual(sum(d.values()), 5)

    def test_vide(self):
        with self.assertRaises(ValueError):
            ssr.resume_notes([])


class TestTexte(unittest.TestCase):
    def test_decouper_garde_tout_le_texte(self):
        texte = " ".join("Phrase numéro %d avec quelques mots pour remplir." % i for i in range(30))
        morceaux = ssr.decouper(texte, max_mots=40)
        self.assertGreater(len(morceaux), 1)
        self.assertEqual(" ".join(morceaux), texte)
        for m in morceaux:
            self.assertLessEqual(len(m.split()), 40 + 10)

    def test_decouper_texte_court(self):
        self.assertEqual(ssr.decouper("Un avis court."), ["Un avis court."])

    def test_decouper_recoupe_une_phrase_trop_longue(self):
        longue = " ".join("mot%d" % i for i in range(150)) + "."
        texte = "Début court. " + longue + " Fin courte."
        morceaux = ssr.decouper(texte, max_mots=60)
        for m in morceaux:
            self.assertLessEqual(len(m.split()), 60)
        self.assertEqual(" ".join(morceaux), texte)
        self.assertGreaterEqual(len(morceaux), 3)

    def test_decouper_phrase_de_exactement_max_mots(self):
        phrase = " ".join(["mot"] * 60) + "."
        self.assertEqual(ssr.decouper(phrase, max_mots=60), [phrase])

    def test_nettoyer_avis(self):
        brut = "---\nid: P001\n---\n# Avis de P001\nJ'aime bien.\nMais c'est cher."
        self.assertEqual(ssr.nettoyer_avis(brut), "J'aime bien.\nMais c'est cher.")


DOSSIER = os.path.dirname(os.path.abspath(__file__))


class TestAncres(unittest.TestCase):
    def test_fichier_ancres_livre(self):
        jeux = ssr.charger_ancres(os.path.join(DOSSIER, "ancres.json"))
        self.assertGreaterEqual(len(jeux), 5)
        self.assertLessEqual(len(jeux), 6)
        n = len(jeux[0][1])
        self.assertIn(n, (5, 10))
        for nom, phrases in jeux:
            self.assertEqual(len(phrases), n, nom)
            self.assertEqual(len(set(phrases)), n, nom)

    def test_longueurs_melangees_refusees(self):
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "a.json")
            with open(chemin, "w", encoding="utf-8") as f:
                json.dump({"jeux": [list("abcde"), list("abcdefghij")]}, f)
            with self.assertRaises(ValueError):
                ssr.charger_ancres(chemin)

    def test_empreinte(self):
        a = [("x", ["1", "2", "3", "4", "5"])]
        b = [("x", ["1", "2", "3", "4", "6"])]
        self.assertEqual(ssr.empreinte_ancres(a), ssr.empreinte_ancres(list(a)))
        self.assertNotEqual(ssr.empreinte_ancres(a), ssr.empreinte_ancres(b))

    def test_jeu_incomplet_refuse(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "a.json")
            with open(chemin, "w", encoding="utf-8") as f:
                json.dump({"jeux": [{"nom": "x", "phrases": ["a", "b"]}]}, f)
            with self.assertRaises(ValueError):
                ssr.charger_ancres(chemin)


class TestListerAvis(unittest.TestCase):
    def test_seulement_les_avis_du_dossier(self):
        with tempfile.TemporaryDirectory() as d:
            for nom in ("avis-P001.md", "avis-P002.md", "synthese-1.md", "notes.json", "avis-P003.txt"):
                with open(os.path.join(d, nom), "w", encoding="utf-8") as f:
                    f.write("x")
            os.mkdir(os.path.join(d, "sous"))
            with open(os.path.join(d, "sous", "avis-P009.md"), "w", encoding="utf-8") as f:
                f.write("x")
            os.mkdir(os.path.join(d, "avis-dossier.md"))  # un dossier, pas un fichier
            trouves = [os.path.basename(f) for f in ssr.lister_avis([d])]
            self.assertEqual(trouves, ["avis-P001.md", "avis-P002.md"])
            # un fichier donné explicitement est pris tel quel
            explicite = ssr.lister_avis([os.path.join(d, "synthese-1.md")])
            self.assertEqual([os.path.basename(f) for f in explicite], ["synthese-1.md"])

    def test_introuvable(self):
        with self.assertRaises(FileNotFoundError):
            ssr.lister_avis(["/chemin/qui/n/existe/pas"])


class TestCorrespondance(unittest.TestCase):
    def test_isotone_exemple_pava(self):
        pts = ssr.ajuster_isotone([1, 2, 3, 4], [1, 3, 2, 4])
        self.assertEqual(pts, [[1.0, 1.0], [2.5, 2.5], [4.0, 4.0]])

    def test_isotone_ex_aequo_en_x(self):
        pts = ssr.ajuster_isotone([2, 2, 3], [1, 3, 5])
        self.assertEqual(pts, [[2.0, 2.0], [3.0, 5.0]])

    def test_isotone_strictement_croissante(self):
        rng = random.Random(1)
        x = [rng.uniform(2, 9) for _ in range(60)]
        y = [min(10, max(1, round(xi + rng.gauss(0, 1.5)))) for xi in x]
        pts = ssr.ajuster_isotone(x, y)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            self.assertLess(x0, x1)
            self.assertLess(y0, y1)
        grille = [1 + 9 * i / 500 for i in range(501)]
        vals = [ssr.appliquer_correspondance(pts, g) for g in grille]
        for a, b in zip(vals, vals[1:]):
            self.assertLessEqual(a, b)
        for v in vals:
            self.assertTrue(1.0 <= v <= 10.0)

    def test_isotone_donnees_decroissantes(self):
        pts = ssr.ajuster_isotone([1, 2, 3], [9, 5, 1])
        self.assertEqual(pts, [[2.0, 5.0]])
        self.assertEqual(ssr.appliquer_correspondance(pts, 9.0), 5.0)

    def test_appliquer_interpolation_et_bornes(self):
        pts = [[3.0, 1.0], [5.0, 5.0], [8.0, 9.5]]
        self.assertEqual(ssr.appliquer_correspondance(pts, 2.0), 1.0)
        self.assertEqual(ssr.appliquer_correspondance(pts, 3.0), 1.0)
        self.assertAlmostEqual(ssr.appliquer_correspondance(pts, 4.0), 3.0)
        self.assertAlmostEqual(ssr.appliquer_correspondance(pts, 6.5), 7.25)
        self.assertEqual(ssr.appliquer_correspondance(pts, 9.9), 9.5)
        self.assertEqual(ssr.appliquer_correspondance([[1.0, -3.0], [10.0, 14.0]], 1.0), 1.0)
        self.assertEqual(ssr.appliquer_correspondance([[1.0, -3.0], [10.0, 14.0]], 10.0), 10.0)
        with self.assertRaises(ValueError):
            ssr.appliquer_correspondance([], 5.0)

    def test_lineaire(self):
        pts = ssr.ajuster_lineaire([2, 4, 6], [3, 5, 7])
        self.assertAlmostEqual(pts[0][1], 2.0)
        self.assertAlmostEqual(pts[1][1], 11.0)
        self.assertAlmostEqual(ssr.appliquer_correspondance(pts, 5.0), 6.0)
        plat = ssr.ajuster_lineaire([1, 2, 3], [5, 4, 3])
        self.assertEqual(plat, [[1.0, 4.0], [10.0, 4.0]])

    def test_ajuster_methode_inconnue(self):
        with self.assertRaises(ValueError):
            ssr.ajuster("magique", [1, 2], [1, 2])


class TestMetriques(unittest.TestCase):
    def test_spearman(self):
        self.assertAlmostEqual(ssr.spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1.0)
        self.assertAlmostEqual(ssr.spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1.0)
        self.assertAlmostEqual(ssr.spearman([1, 2, 3], [1, 1, 2]), math.sqrt(3) / 2)
        self.assertEqual(ssr.rangs([5, 1, 5]), [2.5, 1.0, 2.5])

    def test_separer_stratifie_et_deterministe(self):
        etiq = {}
        for niv in range(1, 11):
            for k in range(6):
                etiq["avis-%d-%d.md" % (niv, k)] = {"categorie": "avis", "niveau": niv}
        for k in range(6):
            etiq["n%d.md" % k] = {"categorie": "neutre"}
        app, val = ssr.separer(etiq, 7)
        self.assertEqual((app, val), ssr.separer(etiq, 7))
        self.assertNotEqual(app, ssr.separer(etiq, 8)[0])
        self.assertEqual(set(app) | set(val), set(etiq))
        self.assertFalse(set(app) & set(val))
        for niv in range(1, 11):
            self.assertEqual(sum(1 for n in app if etiq[n].get("niveau") == niv), 3)
        self.assertEqual(sum(1 for n in val if etiq[n]["categorie"] == "neutre"), 3)

    def test_evaluer_et_apprentissage(self):
        etiq, brutes = {}, {}
        for niv in range(1, 11):
            for k in range(3):
                nom = "a%d%d" % (niv, k)
                etiq[nom] = {"categorie": "avis", "niveau": niv}
                brutes[nom] = 2 + 0.6 * niv + 0.05 * k  # parfaitement ordonné
        etiq["neutre"] = {"categorie": "neutre"}
        brutes["neutre"] = 2 + 0.6 * 5.5
        etiq["sarc"] = {"categorie": "sarcastique", "niveau": 2}
        brutes["sarc"] = 2 + 0.6 * 9
        noms = sorted(etiq)
        x, y = ssr.donnees_ajustement(noms, etiq, brutes, neutres=True)
        self.assertEqual(len(x), 31)  # 30 avis + 1 neutre, jamais le sarcastique
        self.assertIn(ssr.NOTE_NEUTRE, y)
        pts = ssr.ajuster_isotone(*ssr.donnees_ajustement(noms, etiq, brutes))
        m = ssr.evaluer(noms, etiq, brutes, pts)
        self.assertGreater(m["spearman"], 0.99)  # < 1 : niveaux ex aequo
        self.assertLess(m["mae"], 0.1)
        self.assertGreaterEqual(m["niveau10"], 9.3)
        self.assertTrue(m["criteres"]["neutres_hors_sujet_dans_[4.5;6.0]"])
        self.assertFalse(m["criteres"]["sarcastiques<=4.0"])
        score, detail = ssr.evaluer_apprentissage(noms, etiq, brutes, "isotone")
        self.assertGreater(detail["penalite_speciaux"], 0)  # le sarcastique est trop haut
        self.assertAlmostEqual(score, detail["mae_vc"] + detail["penalite_speciaux"])

    def test_ordre_ancres(self):
        # 3 jeux identiques, axes unité : chaque niveau tombe sur lui-même
        jeu = [[1.0 if i == k else 0.0 for i in range(5)] for k in range(5)]
        o = ssr.ordre_ancres([jeu, jeu, jeu], 0.5)
        self.assertTrue(o["strict"])
        self.assertEqual(o["inversions"], [0, 0, 0])
        inverse = list(reversed(jeu))
        o2 = ssr.ordre_ancres([jeu, inverse], 0.5)
        self.assertFalse(o2["strict"])


CALIB = {
    "version": 3, "modele": "modele/x", "temperature": 0.5, "epsilon": 0.0,
    "ancres": {"empreinte": None},
    "correspondance": {"methode": "isotone", "points": [[3.0, 1.0], [8.0, 10.0]]},
}
ANCRES = [("a", ["1", "2", "3", "4", "5"])]


def calib(**kw):
    c = json.loads(json.dumps(CALIB))
    c["ancres"]["empreinte"] = ssr.empreinte_ancres(ANCRES)
    c.update(kw)
    return c


class TestReglages(unittest.TestCase):
    def test_sans_calibration(self):
        m, t, e, pts, av = ssr.regler(None, ANCRES)
        self.assertEqual((m, t, e, pts, av), (ssr.MODELE_DEFAUT, 0.2, 0.0, None, []))
        self.assertEqual(ssr.TEMPERATURE_DEFAUT, 0.2)

    def test_calibration_appliquee(self):
        m, t, e, pts, av = ssr.regler(calib(), ANCRES)
        self.assertEqual((m, t), ("modele/x", 0.5))
        self.assertEqual(pts, CALIB["correspondance"]["points"])
        self.assertEqual(av, [])

    def test_memes_reglages_forces_sans_avertissement(self):
        _, _, _, pts, av = ssr.regler(calib(), ANCRES, "modele/x", 0.5, 0.0)
        self.assertIsNotNone(pts)
        self.assertEqual(av, [])

    def test_temperature_forcee(self):
        m, t, _, pts, av = ssr.regler(calib(), ANCRES, temperature=0.2)
        self.assertEqual((m, t), ("modele/x", 0.2))
        self.assertIsNone(pts)
        self.assertEqual(len(av), 1)
        self.assertIn("température", av[0])

    def test_modele_force(self):
        m, t, _, pts, av = ssr.regler(calib(), ANCRES, modele="autre/modele")
        self.assertEqual((m, t), ("autre/modele", 0.5))
        self.assertIsNone(pts)
        self.assertIn("modèle", av[0])

    def test_ancres_modifiees(self):
        autres = [("a", ["1", "2", "3", "4", "autre"])]
        _, _, _, pts, av = ssr.regler(calib(), autres)
        self.assertIsNone(pts)
        self.assertIn("ancres", av[0])

    def test_charger_calibration(self):
        self.assertIsNone(ssr.charger_calibration(os.path.join(DOSSIER, "absent.json")))
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "c.json")
            with open(chemin, "w", encoding="utf-8") as f:
                json.dump({"modele": "x"}, f)
            with self.assertRaises(ValueError):
                ssr.charger_calibration(chemin)


class TestSortie(unittest.TestCase):
    def test_champs_attendus(self):
        pmfs = [[0, 0, 0, 1, 0], [0, 0, 1, 0, 0]]
        s = ssr.construire_sortie(["avis-A.md", "avis-B.md"], [7.75, 5.5], pmfs, "modele/x", 0.5,
                                  ["a"], CALIB["correspondance"]["points"], 3)
        self.assertEqual(s["modele"], "modele/x")
        self.assertEqual(s["temperature"], 0.5)
        self.assertEqual(s["calibration_version"], 3)
        self.assertEqual(s["echelle_ancres"], [1.0, 3.25, 5.5, 7.75, 10.0])
        a = s["avis"][0]
        self.assertEqual(a["note_brute"], 7.75)
        self.assertAlmostEqual(a["note_calibree"], 1 + 9 * (7.75 - 3) / 5)
        r = s["resume"]
        for cle in ("n", "moyenne_brute", "moyenne_calibree", "ecart_type_calibre", "ic90_calibre",
                    "distribution_calibree"):
            self.assertIn(cle, r)
        self.assertEqual(r["n"], 2)
        self.assertAlmostEqual(r["moyenne_calibree"], (a["note_calibree"] + s["avis"][1]["note_calibree"]) / 2)
        self.assertEqual(len(r["ic90_calibre"]), 2)
        self.assertLess(r["ic90_calibre"][0], r["moyenne_calibree"])

    def test_sans_calibration(self):
        s = ssr.construire_sortie(["avis-A.md"], [6.0], [[0.2] * 5], "m", 0.2, ["a"], None, 3)
        self.assertIsNone(s["calibration_version"])
        self.assertIsNone(s["avis"][0]["note_calibree"])
        self.assertIsNone(s["resume"]["moyenne_calibree"])


def faux_embedder(modele):
    """Embedder déterministe sans modèle : sac de mots haché sur 64 dimensions."""
    def embed(textes):
        vecteurs = []
        for t in textes:
            v = [0.0] * 64
            for mot in t.lower().split():
                v[sum(map(ord, mot)) % 64] += 1.0
            vecteurs.append(v)
        return vecteurs
    return embed


class TestLigneDeCommande(unittest.TestCase):
    def setUp(self):
        self._orig = ssr.fabriquer_embedder
        ssr.fabriquer_embedder = faux_embedder

    def tearDown(self):
        ssr.fabriquer_embedder = self._orig

    def _ecrire_avis(self, d):
        for nom, texte in (("avis-Éloïse.md", "J'ai adoré, c'est très réussi, élégant."),
                           ("avis-P002.md", "Très mauvais, déçu, à éviter.")):
            with open(os.path.join(d, nom), "w", encoding="utf-8") as f:
                f.write(texte)
        with open(os.path.join(d, "synthese.md"), "w", encoding="utf-8") as f:
            f.write("ne doit pas être noté")

    def test_sortie_json_utf8_avec_calibration(self):
        with tempfile.TemporaryDirectory() as d:
            self._ecrire_avis(d)
            ancres = ssr.charger_ancres(os.path.join(DOSSIER, "ancres.json"))
            c = calib(modele="faux/modele")
            c["ancres"]["empreinte"] = ssr.empreinte_ancres(ancres)
            chemin_cal = os.path.join(d, "calibration.json")
            with open(chemin_cal, "w", encoding="utf-8") as f:
                json.dump(c, f)
            sortie = os.path.join(d, "notes.json")
            with contextlib.redirect_stdout(io.StringIO()):
                code = ssr.main(["--avis", d, "--calibration", chemin_cal, "--sortie", sortie])
            self.assertEqual(code, 0)
            with open(sortie, "rb") as f:
                brut = f.read()
            data = json.loads(brut.decode("utf-8"))
            self.assertEqual(data["modele"], "faux/modele")
            self.assertEqual(data["temperature"], 0.5)
            self.assertEqual(data["calibration_version"], 3)
            self.assertEqual(data["resume"]["n"], 2)
            self.assertIsNotNone(data["resume"]["moyenne_calibree"])
            self.assertIn("Éloïse".encode("utf-8"), brut)  # UTF-8, pas d'échappement \u00ef
            self.assertNotIn(b"\\u00ef", brut)

    def test_temperature_forcee_avertit(self):
        with tempfile.TemporaryDirectory() as d:
            self._ecrire_avis(d)
            ancres = ssr.charger_ancres(os.path.join(DOSSIER, "ancres.json"))
            c = calib(modele="faux/modele")
            c["ancres"]["empreinte"] = ssr.empreinte_ancres(ancres)
            chemin_cal = os.path.join(d, "calibration.json")
            with open(chemin_cal, "w", encoding="utf-8") as f:
                json.dump(c, f)
            out, err = io.StringIO(), io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                code = ssr.main(["--avis", d, "--calibration", chemin_cal, "--temperature", "0.2", "--json"])
            self.assertEqual(code, 0)
            self.assertIn("Avertissement", err.getvalue())
            data = json.loads(out.getvalue())
            self.assertEqual(data["temperature"], 0.2)
            self.assertIsNone(data["resume"]["moyenne_calibree"])
            self.assertEqual(len(data["avertissements"]), 1)


class TestCalibrationLivree(unittest.TestCase):
    """Cohérence de calibration.json, ancres.json et du corpus (sans modèle)."""

    def test_calibration_coherente_avec_les_ancres(self):
        cal = ssr.charger_calibration(os.path.join(DOSSIER, "calibration.json"))
        self.assertIsNotNone(cal, "calibration.json absent")
        ancres = ssr.charger_ancres(os.path.join(DOSSIER, "ancres.json"))
        self.assertEqual(cal["ancres"]["empreinte"], ssr.empreinte_ancres(ancres),
                         "ancres.json modifié sans recalibrer (ssr.py --calibrer corpus-calibration)")
        pts = cal["correspondance"]["points"]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            self.assertLess(x0, x1)
            self.assertLess(y0, y1)
        self.assertIn(cal["temperature"], ssr.GRILLE_T)
        _, t, _, points, av = ssr.regler(cal, ancres)
        self.assertEqual(t, cal["temperature"])
        self.assertEqual(av, [])
        self.assertIsNotNone(points)

    def test_corpus(self):
        dossier = os.path.join(DOSSIER, "corpus-calibration")
        etiq, textes = ssr.charger_corpus(dossier)
        avis = [n for n, e in etiq.items() if e["categorie"] == "avis"]
        self.assertGreaterEqual(len(avis), 60)
        for niv in range(1, 11):
            self.assertGreaterEqual(sum(1 for n in avis if etiq[n]["niveau"] == niv), 6, niv)
        cats = [e["categorie"] for e in etiq.values()]
        self.assertGreaterEqual(cats.count("neutre"), 6)
        self.assertGreaterEqual(cats.count("hors-sujet") + cats.count("sarcastique"), 6)
        for nom, t in textes.items():
            phrases = [p for p in __import__("re").split(r"(?<=[.!?…])\s+", t) if p.strip()]
            self.assertTrue(6 <= len(phrases) <= 15, (nom, len(phrases)))
        # tous les .md du corpus sont étiquetés
        mds = {f for f in os.listdir(dossier) if f.endswith(".md")}
        self.assertEqual(mds, set(etiq))
        cal = ssr.charger_calibration(os.path.join(DOSSIER, "calibration.json"))
        self.assertEqual(cal["corpus"]["empreinte"], ssr.empreinte_corpus(etiq, textes),
                         "corpus modifié sans recalibrer")


if __name__ == "__main__":
    unittest.main()
