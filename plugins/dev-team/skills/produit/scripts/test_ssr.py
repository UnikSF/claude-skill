"""Tests de la partie pure de ssr.py (sans réseau ni modèle)."""

import json
import math
import os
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
        self.assertAlmostEqual(ssr.esperance([0.5, 0.0, 0.5]), 2.0)
        self.assertAlmostEqual(ssr.esperance([0.25, 0.25, 0.25, 0.25]), 2.5)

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

    def test_moyenne_pmf(self):
        self.assertEqual(ssr.moyenne_pmf([[1.0, 0.0], [0.0, 1.0]]), [0.5, 0.5])


class TestResume(unittest.TestCase):
    def test_moyenne_ecart_type(self):
        r = ssr.resume_notes([4.0, 6.0, 8.0])
        self.assertAlmostEqual(r["moyenne"], 6.0)
        self.assertAlmostEqual(r["ecart_type"], 2.0)
        self.assertEqual(r["distribution_notes_arrondies"]["6"], 1)
        self.assertEqual(sum(r["distribution_notes_arrondies"].values()), 3)

    def test_un_seul_avis(self):
        r = ssr.resume_notes([7.2])
        self.assertEqual(r["ecart_type"], 0.0)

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

    def test_nettoyer_avis(self):
        brut = "---\nid: P001\n---\n# Avis de P001\nJ'aime bien.\nMais c'est cher."
        self.assertEqual(ssr.nettoyer_avis(brut), "J'aime bien.\nMais c'est cher.")


class TestAncres(unittest.TestCase):
    def test_fichier_ancres_livre(self):
        chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ancres.json")
        jeux = ssr.charger_ancres(chemin)
        self.assertGreaterEqual(len(jeux), 4)
        for nom, phrases in jeux:
            self.assertEqual(len(phrases), 10, nom)
            self.assertEqual(len(set(phrases)), 10, nom)

    def test_jeu_incomplet_refuse(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "a.json")
            with open(chemin, "w", encoding="utf-8") as f:
                json.dump({"jeux": [{"nom": "x", "phrases": ["a", "b"]}]}, f)
            with self.assertRaises(ValueError):
                ssr.charger_ancres(chemin)


if __name__ == "__main__":
    unittest.main()
