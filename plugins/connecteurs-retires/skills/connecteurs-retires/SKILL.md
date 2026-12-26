---
name: "connecteurs-retires"
description: "Remplacer un connecteur absent : doc de l'API Claude, Gmail, Google Drive, Figma, LinkedIn, Graphify."
---

# Connecteurs retirés

| Besoin | Remplacement | Fiche (dépôt privé `claude-memory`) |
|---|---|---|
| Doc de l'API Claude | `py -3 doc_claude.py chercher prompt caching`, puis `lire <adresse>` (script dans ce dossier ; ailleurs que Windows : `python3`) | `outillage/connecteurs/claude-platform-docs.md` |
| Lire ou écrire un e-mail Gmail | aucun sans connexion : réactiver | `outillage/connecteurs/gmail.md` |
| Fichier Google Drive | aucun sans connexion : réactiver | `outillage/connecteurs/google-drive.md` |
| Maquette Figma | aucun sans connexion : réactiver | `outillage/connecteurs/figma.md` |
| LinkedIn | aucun sans connexion : réactiver | `outillage/connecteurs/linkedin.md` |
| Graphify | aucun sans connexion : réactiver | `outillage/connecteurs/graphify.md` |

Réactiver, en une étape, par l'utilisateur : claude.ai → Paramètres → Connecteurs → le service → Connecter. Puis ouvrir une session neuve.
