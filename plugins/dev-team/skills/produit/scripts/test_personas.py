"""Tests de personas.py (sans réseau ni modèle)."""

import copy
import json
import os
import tempfile
import unittest

import personas


def cible(**extra):
    c = {"description": "Parents urbains qui achètent en ligne"}
    c.update(extra)
    return c


def persona_valide(i, **maj):
    """Persona conforme au schéma ; prénom et profil propres à chaque i."""
    p = {
        "id": "P%03d" % i,
        "prenom": "Prenom%s" % chr(65 + i % 26) + "x" * (i // 26),
        "age": 30 + i % 30,
        "genre": "femme" if i % 2 else "homme",
        "pays": "France",
        "region": "Bretagne",
        "ville_type": "grande ville",
        "metier": "métier%d spécifique%d" % (i, i * 7),
        "revenu": "moyen",
        "foyer": "en couple",
        "aisance_numerique": "moyenne",
        "appareils": ["smartphone"],
        "centres_interet": ["lecture%d" % i],
        "valeurs": ["famille"],
        "frustrations": ["prix"],
        "attitude_achat": "économe",
        "temperament": "bavard",
        "langue": "français",
        "accessibilite": "",
        "contexte": "Contexte numéro%d particulier%d." % (i, i * 13),
    }
    p.update(maj)
    return p


def liste_valide(n=200):
    liste = []
    for i in range(1, n + 1):
        p = persona_valide(i)
        if i <= int(0.35 * n):
            p["temperament"] = "critique"
        if i % 10 == 0:
            p["accessibilite"] = "dyslexie"
        liste.append(p)
    return liste


class TestRepartir(unittest.TestCase):
    def test_effectifs_exacts_et_total(self):
        import random
        liste = personas.repartir({"a": 0.5, "b": 0.3, "c": 0.2}, 200, random.Random(1))
        self.assertEqual(len(liste), 200)
        self.assertEqual((liste.count("a"), liste.count("b"), liste.count("c")), (100, 60, 40))

    def test_plus_grands_restes(self):
        import random
        liste = personas.repartir({"a": 1, "b": 1, "c": 1}, 10, random.Random(1))
        self.assertEqual(len(liste), 10)
        self.assertEqual(sorted((liste.count("a"), liste.count("b"), liste.count("c"))), [3, 3, 4])

    def test_poids_invalides(self):
        import random
        with self.assertRaises(ValueError):
            personas.repartir({"a": 0, "b": 0}, 5, random.Random(1))


class TestQuotas(unittest.TestCase):
    def test_nombre_et_determinisme(self):
        a = personas.construire_fiches(cible(), 200, 42)
        b = personas.construire_fiches(cible(), 200, 42)
        c = personas.construire_fiches(cible(), 200, 43)
        self.assertEqual(len(a), 200)
        self.assertEqual(a, b)
        self.assertNotEqual(a, c)

    def test_repartition_proche_de_la_cible(self):
        fiches = personas.construire_fiches(cible(genre={"femme": 0.75, "homme": 0.25}), 200, 1)
        self.assertEqual(sum(1 for f in fiches if f["genre"] == "femme"), 150)
        self.assertEqual(sum(1 for f in fiches if f["genre"] == "homme"), 50)

    def test_age_min_max(self):
        fiches = personas.construire_fiches(cible(age_min=30, age_max=45), 200, 1)
        for f in fiches:
            bas, haut = f["age_tranche"]
            self.assertGreaterEqual(bas, 30)
            self.assertLessEqual(haut, 45)

    def test_quotas_de_diversite(self):
        for graine in range(20):
            fiches = personas.construire_fiches(cible(), 200, graine)
            critiques = sum(1 for f in fiches if personas.est_critique(f))
            acc = sum(1 for f in fiches if f["accessibilite"])
            self.assertGreaterEqual(critiques, 60)
            self.assertEqual(acc, 20)

    def test_critiques_meme_si_la_cible_les_evite(self):
        c = cible(temperament={"bienveillant": 1}, attitude_achat={"fidèle": 1})
        fiches = personas.construire_fiches(c, 200, 3)
        self.assertGreaterEqual(sum(1 for f in fiches if personas.est_critique(f)), 60)

    def test_valeur_inconnue_refusee(self):
        with self.assertRaises(ValueError):
            personas.construire_fiches(cible(revenu={"riche": 1}), 20, 1)

    def test_generateurs(self):
        fiches = personas.construire_fiches(cible(), 200, 1)
        lots = personas.repartir_en_generateurs(fiches, 10)
        self.assertEqual(list(lots), ["G%02d" % i for i in range(1, 11)])
        for gid, lot in lots.items():
            self.assertEqual(len(lot), 20)
        self.assertEqual(lots["G01"][0]["id_provisoire"], "G01-01")
        self.assertEqual(lots["G10"][19]["id_provisoire"], "G10-20")
        ids = [f["id_provisoire"] for lot in lots.values() for f in lot]
        self.assertEqual(len(set(ids)), 200)

    def test_generateur_complementaire(self):
        fiches = personas.construire_fiches(cible(), 7, 5)
        lots = personas.repartir_en_generateurs(fiches, 1, premier=11)
        self.assertEqual(list(lots), ["G11"])
        self.assertEqual(len(lots["G11"]), 7)

    def test_cli_quotas(self):
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "cible.json")
            with open(chemin, "w", encoding="utf-8") as f:
                json.dump(cible(), f)
            sortie = os.path.join(d, "q")
            self.assertEqual(personas.main(["quotas", "--cible", chemin, "--graine", "7", "--sortie", sortie]), 0)
            fichiers = sorted(os.listdir(sortie))
            self.assertEqual(len(fichiers), 11)  # 10 quotas + resume.json
            with open(os.path.join(sortie, "quotas-G03.json"), encoding="utf-8") as f:
                data = json.load(f)
            self.assertEqual(data["generateur"], "G03")
            self.assertEqual(len(data["fiches"]), 20)
            self.assertIn("Parents urbains", data["description_cible"])


class TestFusion(unittest.TestCase):
    def brut(self, gid, n, depart=0):
        liste = []
        for k in range(1, n + 1):
            p = persona_valide(depart + k)
            p["id"] = "%s-%02d" % (gid, k)
            liste.append(p)
        return liste

    def test_renumerotation(self):
        res, rapport = personas.fusionner_listes([self.brut("G01", 5), self.brut("G02", 5, 100)], 10)
        self.assertEqual([p["id"] for p in res], ["P%03d" % i for i in range(1, 11)])
        self.assertEqual(rapport["manquants"], 0)
        self.assertEqual(list(res[0])[0], "id")

    def test_doublon_de_prenom_ecarte(self):
        a = self.brut("G01", 2)
        b = self.brut("G02", 1, 100)
        b[0].update(prenom=a[0]["prenom"], age=a[0]["age"] + 2, genre=a[0]["genre"], pays=a[0]["pays"])
        res, rapport = personas.fusionner_listes([a, b], 3)
        self.assertEqual(len(res), 2)
        self.assertEqual(rapport["manquants"], 1)
        self.assertEqual(rapport["rejets"][0][0], "G02-01")

    def test_meme_prenom_age_different_garde(self):
        a = self.brut("G01", 1)
        b = self.brut("G02", 1, 100)
        b[0].update(prenom=a[0]["prenom"], age=a[0]["age"] + 20, genre=a[0]["genre"], pays=a[0]["pays"])
        res, _ = personas.fusionner_listes([a, b], 2)
        self.assertEqual(len(res), 2)

    def test_profil_presque_identique_ecarte(self):
        a = self.brut("G01", 1)
        b = self.brut("G02", 1, 100)
        b[0]["metier"] = a[0]["metier"]
        b[0]["contexte"] = a[0]["contexte"]
        res, rapport = personas.fusionner_listes([a, b], 2)
        self.assertEqual(len(res), 1)
        self.assertEqual(rapport["manquants"], 1)

    def test_surplus_tronque(self):
        res, rapport = personas.fusionner_listes([self.brut("G01", 8)], 5)
        self.assertEqual(len(res), 5)
        self.assertEqual(rapport["en_trop"], 3)

    def test_fiche_non_respectee_ecartee(self):
        fiches = personas.construire_fiches(cible(), 20, 1)
        lot = personas.repartir_en_generateurs(fiches, 1)["G01"]
        par_id = {f["id_provisoire"]: f for f in lot}
        brut = []
        for f in lot:
            p = persona_valide(len(brut) + 1)
            p.update(id=f["id_provisoire"], genre=f["genre"], pays=f["pays"], ville_type=f["ville_type"],
                     revenu=f["revenu"], aisance_numerique=f["aisance_numerique"],
                     temperament=f["temperament"], attitude_achat=f["attitude_achat"],
                     age=f["age_tranche"][0], accessibilite=f["accessibilite"])
            brut.append(p)
        res, rapport = personas.fusionner_listes([brut], 20, par_id)
        self.assertEqual(len(res), 20, rapport["rejets"])
        brut2 = copy.deepcopy(brut)
        brut2[0]["revenu"] = "faible" if brut2[0]["revenu"] != "faible" else "élevé"
        brut2[1]["age"] = 99
        res2, rapport2 = personas.fusionner_listes([brut2], 20, par_id)
        self.assertEqual(len(res2), 18)
        self.assertEqual(len(rapport2["rejets"]), 2)

    def test_id_sans_fiche_ecarte(self):
        res, rapport = personas.fusionner_listes([self.brut("G01", 2)], 2, {})
        self.assertEqual(res, [])
        self.assertEqual(rapport["manquants"], 2)

    def test_cli_fusionner(self):
        with tempfile.TemporaryDirectory() as d:
            brut = os.path.join(d, "brut")
            os.makedirs(brut)
            for g in range(1, 4):
                with open(os.path.join(brut, "G%02d.json" % g), "w", encoding="utf-8") as f:
                    json.dump(self.brut("G%02d" % g, 4, g * 100), f)
            sortie = os.path.join(d, "personas.json")
            self.assertEqual(personas.main(["fusionner", "--entrees", brut, "--sortie", sortie, "--n", "12"]), 0)
            with open(sortie, encoding="utf-8") as f:
                self.assertEqual(len(json.load(f)), 12)
            # il en manque : code de sortie 1
            self.assertEqual(personas.main(["fusionner", "--entrees", brut, "--sortie", sortie, "--n", "20"]), 1)


class TestValider(unittest.TestCase):
    def test_liste_valide(self):
        erreurs, rep = personas.valider_personas(liste_valide(), 200)
        self.assertEqual(erreurs, [])
        self.assertEqual(rep["accessibilité (besoin déclaré)"], 20)
        self.assertIn("femme", rep["genre"])

    def test_mauvaise_taille(self):
        erreurs, _ = personas.valider_personas(liste_valide(150), 200)
        self.assertTrue(any("150 personas au lieu de 200" in e for e in erreurs))

    def test_champ_manquant_ou_en_plus(self):
        liste = liste_valide()
        del liste[0]["foyer"]
        liste[1]["bonus"] = 1
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertTrue(any("champs manquants" in e for e in erreurs))
        self.assertTrue(any("champs inconnus" in e for e in erreurs))

    def test_enumeration(self):
        liste = liste_valide()
        liste[0]["revenu"] = "riche"
        liste[1]["temperament"] = "joyeux"
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertTrue(any("revenu='riche'" in e for e in erreurs))
        self.assertTrue(any("temperament='joyeux'" in e for e in erreurs))

    def test_types(self):
        liste = liste_valide()
        liste[0]["age"] = "trente"
        liste[1]["appareils"] = []
        liste[2]["prenom"] = ""
        liste[3]["accessibilite"] = None
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertGreaterEqual(len(erreurs), 4)

    def test_ids_en_double(self):
        liste = liste_valide()
        liste[1]["id"] = liste[0]["id"]
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertTrue(any("id en double" in e for e in erreurs))

    def test_quota_critiques(self):
        liste = liste_valide()
        for p in liste:
            p["temperament"] = "bienveillant"
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertTrue(any("critiques" in e for e in erreurs))

    def test_critique_par_attitude(self):
        liste = liste_valide()
        for i, p in enumerate(liste):
            p["temperament"] = "bienveillant"
            if i < 60:
                p["attitude_achat"] = "sceptique"
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertEqual(erreurs, [])

    def test_quota_accessibilite(self):
        liste = liste_valide()
        for p in liste:
            p["accessibilite"] = ""
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertTrue(any("accessibilité" in e for e in erreurs))
        for p in liste[:60]:
            p["accessibilite"] = "dyslexie"
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertTrue(any("accessibilité" in e for e in erreurs))

    def test_prenom_trop_frequent(self):
        liste = liste_valide()
        for p in liste[:15]:
            p["prenom"] = "Marie"
        erreurs, _ = personas.valider_personas(liste, 200)
        self.assertTrue(any("marie" in e for e in erreurs))

    def test_cli_valider(self):
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "personas.json")
            with open(chemin, "w", encoding="utf-8") as f:
                json.dump(liste_valide(), f)
            self.assertEqual(personas.main(["valider", "--personas", chemin]), 0)
            self.assertEqual(personas.main(["valider", "--personas", chemin, "--n", "100"]), 1)
            self.assertEqual(personas.main(["valider", "--personas", os.path.join(d, "absent.json")]), 2)


class TestChaine(unittest.TestCase):
    def test_quotas_vers_fusion_vers_validation(self):
        """Des générateurs parfaits (qui recopient leurs fiches) donnent 200 personas valides."""
        fiches = personas.construire_fiches(cible(), 200, 11)
        lots = personas.repartir_en_generateurs(fiches, 10)
        par_id, listes, compteur = {}, [], 0
        for gid, lot in lots.items():
            brut = []
            for f in lot:
                compteur += 1
                par_id[f["id_provisoire"]] = f
                p = persona_valide(compteur, id=f["id_provisoire"], genre=f["genre"], pays=f["pays"],
                                   ville_type=f["ville_type"], revenu=f["revenu"],
                                   aisance_numerique=f["aisance_numerique"], temperament=f["temperament"],
                                   attitude_achat=f["attitude_achat"], age=f["age_tranche"][0],
                                   accessibilite=f["accessibilite"])
                brut.append(p)
            listes.append(brut)
        res, rapport = personas.fusionner_listes(listes, 200, par_id)
        self.assertEqual(rapport["manquants"], 0, rapport["rejets"][:3])
        erreurs, _ = personas.valider_personas(res, 200)
        self.assertEqual(erreurs, [])


if __name__ == "__main__":
    unittest.main()
