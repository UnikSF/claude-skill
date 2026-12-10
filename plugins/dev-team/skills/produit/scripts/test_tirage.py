"""Tests de tirage.py (sans réseau ni modèle)."""

import json
import os
import tempfile
import unittest

import tirage


def fabriquer_personas(n=100):
    pays = ["France", "Belgique", "Canada", "Suisse"]
    revenus = ["faible", "moyen", "élevé"]
    personas = []
    for i in range(1, n + 1):
        personas.append({
            "id": "P%03d" % i,
            "prenom": "Prénom%d" % i,
            "age": 18 + (i % 50),
            "genre": "femme" if i % 2 else "homme",
            "pays": pays[i % 4],
            "ville_type": ["grande ville", "ville moyenne", "rural"][i % 3],
            "metier": "infirmière" if i % 10 == 0 else "comptable",
            "revenu": revenus[i % 3],
            "aisance_numerique": ["faible", "moyenne", "forte"][i % 3],
            "centres_interet": ["cuisine", "jeu vidéo"] if i % 4 == 0 else ["lecture"],
            "contexte": "Télétravail deux jours par semaine." if i % 7 == 0 else "Travaille sur site.",
        })
    return personas


class TestFiltre(unittest.TestCase):
    def setUp(self):
        self.personas = fabriquer_personas()

    def test_filtre_vide_garde_tout(self):
        self.assertEqual(len(tirage.filtrer(self.personas, {})), 100)
        self.assertEqual(len(tirage.filtrer(self.personas, None)), 100)

    def test_age(self):
        res = tirage.filtrer(self.personas, {"age_min": 30, "age_max": 40})
        self.assertTrue(res)
        for p in res:
            self.assertTrue(30 <= p["age"] <= 40)

    def test_champ_egalite_sans_accent_ni_casse(self):
        res = tirage.filtrer(self.personas, {"revenu": ["ELEVE"]})
        self.assertTrue(res)
        for p in res:
            self.assertEqual(p["revenu"], "élevé")

    def test_champ_liste(self):
        res = tirage.filtrer(self.personas, {"centres_interet": ["Jeu vidéo"]})
        self.assertEqual(len(res), 25)

    def test_contient(self):
        res = tirage.filtrer(self.personas, {"metier_contient": ["infirm"]})
        self.assertEqual(len(res), 10)

    def test_mots_cles_et_exclusion(self):
        res = tirage.filtrer(self.personas, {"mots_cles": ["teletravail"]})
        self.assertEqual(len(res), 14)
        res2 = tirage.filtrer(self.personas, {"exclure_mots_cles": ["télétravail"]})
        self.assertEqual(len(res2), 86)

    def test_combinaison_et(self):
        res = tirage.filtrer(self.personas, {"pays": ["France"], "genre": ["femme"], "age_min": 20})
        for p in res:
            self.assertEqual(p["pays"], "France")
            self.assertEqual(p["genre"], "femme")
            self.assertGreaterEqual(p["age"], 20)

    def test_exclure_ids(self):
        res = tirage.filtrer(self.personas, {"exclure_ids": ["P001", "P002"]})
        self.assertEqual(len(res), 98)

    def test_champ_inconnu_ne_retient_rien(self):
        self.assertEqual(tirage.filtrer(self.personas, {"champ_absent": ["x"]}), [])


class TestTirage(unittest.TestCase):
    def setUp(self):
        self.personas = fabriquer_personas()

    def test_taille(self):
        r = tirage.tirer(self.personas, 20, [], 0.3, 1)
        self.assertEqual(len(r["ids"]), 20)
        self.assertEqual(len(set(r["ids"])), 20)
        self.assertTrue(r["complet"])
        self.assertEqual(r["repris"], [])

    def test_determinisme(self):
        a = tirage.tirer(self.personas, 20, ["P001", "P002"], 0.3, 123)
        b = tirage.tirer(self.personas, 20, ["P001", "P002"], 0.3, 123)
        c = tirage.tirer(self.personas, 20, ["P001", "P002"], 0.3, 124)
        self.assertEqual(a, b)
        self.assertNotEqual(a["ids"], c["ids"])

    def test_plafond_de_repris_respecte(self):
        # cible de 34 personas dont 20 déjà vus : il faut reprendre 6 personas au plus
        cible = self.personas[:34]
        precedent = [p["id"] for p in cible[:20]]
        for graine in range(50):
            r = tirage.tirer(cible, 20, precedent, 0.3, graine)
            deja = set(r["ids"]) & set(precedent)
            self.assertLessEqual(len(deja), 6)  # floor(20 * 0.3)
            self.assertEqual(len(deja), 6)
            self.assertEqual(len(r["ids"]), 20)
            self.assertTrue(r["complet"])

    def test_plafond_arrondi_vers_le_bas(self):
        self.assertEqual(tirage.plafond_repris(20, 0.3), 6)
        self.assertEqual(tirage.plafond_repris(15, 0.3), 4)
        self.assertEqual(tirage.plafond_repris(3, 0.3), 0)
        self.assertEqual(tirage.plafond_repris(10, 0.3), 3)  # 10 * 0.3 = 3.0000000000000004 ou 2.99..

    def test_plafond_zero_aucun_repris(self):
        precedent = [p["id"] for p in self.personas[:50]]
        r = tirage.tirer(self.personas, 20, precedent, 0.0, 5)
        self.assertEqual(set(r["ids"]) & set(precedent), set())

    def test_repris_possibles_mais_jamais_plus_de_6(self):
        """Tirage uniforme : on retombe parfois sur des personas déjà vus, au plus 6 sur 20."""
        personas_200 = fabriquer_personas(200)
        vus_au_moins_une_fois = 0
        for graine in range(1, 201):
            precedent = tirage.tirer(personas_200, 20, [], 0.3, 1000 + graine)["ids"]
            r = tirage.tirer(personas_200, 20, precedent, 0.3, graine)
            self.assertEqual(len(r["ids"]), 20)
            self.assertEqual(len(set(r["ids"])), 20)
            self.assertTrue(r["complet"])
            deja = set(r["ids"]) & set(precedent)
            self.assertEqual(deja, set(r["repris"]))
            self.assertLessEqual(len(deja), 6)
            if deja:
                vus_au_moins_une_fois += 1
        # espérance : 2 repris par tirage ; presque tous les tirages en contiennent
        self.assertGreater(vus_au_moins_une_fois, 100)

    def test_repris_en_trop_remplaces_par_des_nouveaux(self):
        # 40 personas dont 20 déjà vus : un tirage uniforme en reprend ~10, le plafond en garde 6
        cible = self.personas[:40]
        precedent = [p["id"] for p in cible[:20]]
        retires_vus = False
        for graine in range(100):
            r = tirage.tirer(cible, 20, precedent, 0.3, graine)
            self.assertLessEqual(len(r["repris"]), 6)
            self.assertEqual(len(r["ids"]), 20)
            self.assertEqual(len(r["nouveaux"]) + len(r["repris"]), 20)
            self.assertTrue(set(r["repris_retires_au_hasard"]).isdisjoint(r["ids"]))
            retires_vus = retires_vus or bool(r["repris_retires_au_hasard"])
        self.assertTrue(retires_vus)

    def test_repris_non_systematiquement_les_memes(self):
        cible = self.personas[:40]
        precedent = [p["id"] for p in cible[:20]]
        ensembles = {tuple(tirage.tirer(cible, 20, precedent, 0.3, g)["repris"]) for g in range(30)}
        self.assertGreater(len(ensembles), 5)

    def test_cible_trop_petite_dit_incomplet(self):
        cible = self.personas[:25]
        precedent = [p["id"] for p in cible[:20]]
        r = tirage.tirer(cible, 20, precedent, 0.3, 7)
        # 5 neufs + au plus 6 repris = 11 au plus, jamais plus que le plafond
        self.assertFalse(r["complet"])
        self.assertEqual(len(r["nouveaux"]), 5)
        self.assertEqual(len(r["repris"]), 6)
        self.assertEqual(len(r["ids"]), 11)
        self.assertTrue(r["avertissements"])

    def test_cible_plus_petite_que_n_sans_precedent(self):
        r = tirage.tirer(self.personas[:12], 20, [], 0.3, 7)
        self.assertFalse(r["complet"])
        self.assertEqual(len(r["ids"]), 12)

    def test_cible_vide(self):
        r = tirage.tirer([], 20, [], 0.3, 7)
        self.assertEqual(r["ids"], [])
        self.assertFalse(r["complet"])

    def test_nouveaux_passent_avant_les_repris(self):
        cible = self.personas[:30]
        precedent = [p["id"] for p in cible[:20]]
        r = tirage.tirer(cible, 20, precedent, 0.3, 3)
        # 10 neufs disponibles, donc 10 neufs puis 6 repris au plus
        self.assertEqual(len(r["nouveaux"]), 10)
        self.assertEqual(len(r["repris"]), 6)


class TestCli(unittest.TestCase):
    def test_cli_complet(self):
        with tempfile.TemporaryDirectory() as d:
            chemin_p = os.path.join(d, "personas.json")
            chemin_f = os.path.join(d, "filtre.json")
            sortie1 = os.path.join(d, "tour-1.json")
            sortie2 = os.path.join(d, "tour-2.json")
            with open(chemin_p, "w", encoding="utf-8") as f:
                json.dump({"personas": fabriquer_personas()}, f)
            with open(chemin_f, "w", encoding="utf-8") as f:
                json.dump({"age_min": 20}, f)
            self.assertEqual(tirage.main(["--personas", chemin_p, "--filtre", chemin_f, "--n", "20",
                                          "--graine", "1", "--sortie", sortie1]), 0)
            self.assertEqual(tirage.main(["--personas", chemin_p, "--filtre", chemin_f, "--n", "20",
                                          "--precedent", sortie1, "--max-repris", "0.3",
                                          "--graine", "2", "--sortie", sortie2]), 0)
            with open(sortie1, encoding="utf-8") as f:
                t1 = json.load(f)
            with open(sortie2, encoding="utf-8") as f:
                t2 = json.load(f)
            self.assertEqual(t1["graine"], 1)
            self.assertEqual(t2["graine"], 2)
            self.assertLessEqual(len(set(t1["ids"]) & set(t2["ids"])), 6)
            self.assertEqual(len(t2["ids"]), 20)

    def test_cli_cree_le_dossier_et_refuse_d_ecraser(self):
        with tempfile.TemporaryDirectory() as d:
            chemin_p = os.path.join(d, "personas.json")
            with open(chemin_p, "w", encoding="utf-8") as f:
                json.dump(fabriquer_personas(), f)
            sortie = os.path.join(d, "tour-1", "profond", "tirage.json")
            self.assertEqual(tirage.main(["--personas", chemin_p, "--graine", "1", "--sortie", sortie]), 0)
            self.assertTrue(os.path.isfile(sortie))
            with open(sortie, encoding="utf-8") as f:
                avant = f.read()
            # un tirage existant n'est pas écrasé
            self.assertEqual(tirage.main(["--personas", chemin_p, "--graine", "2", "--sortie", sortie]), 2)
            with open(sortie, encoding="utf-8") as f:
                self.assertEqual(f.read(), avant)
            # sauf avec --force
            self.assertEqual(tirage.main(["--personas", chemin_p, "--graine", "2", "--sortie", sortie,
                                          "--force"]), 0)
            with open(sortie, encoding="utf-8") as f:
                self.assertNotEqual(f.read(), avant)

    def test_cli_fichier_absent(self):
        self.assertEqual(tirage.main(["--personas", "/nexiste/pas.json"]), 2)


if __name__ == "__main__":
    unittest.main()
