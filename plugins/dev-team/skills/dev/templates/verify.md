# Modèle de `.claude/skills/verify/SKILL.md`

À placer dans le dépôt du projet, une fois la vérification réelle réussie. N'y écrire que des commandes réellement lancées. 60 lignes au plus.

```markdown
---
name: verify
description: Vérifier pour de vrai un changement de <projet> : lancer l'application, l'utiliser, essayer de la casser. À utiliser avant de dire qu'un travail est fini.
---

## Lancer
- `<commande exacte>` ; prêt quand : `<message ou adresse attendus>`.
- Besoins : `<service, données d'essai, variable (son nom, jamais sa valeur)>`.

## Contrôler
1. `<parcours principal>` → `<ce qu'on doit voir>`.
2. Le changement du jour, là où l'utilisateur le regardera.

## Essayer de casser
- Entrée vide, valeur aux bornes, action faite deux fois, redémarrage au milieu.
- `<point fragile connu de ce projet>`.

## Rendre
Ce qui a été lancé, ce qui a été vu (sortie ou capture), ce qui n'a pas été vérifié.

## Arrêter
`<commande>`

Vérifié le <date>, commit <sha>.
```
