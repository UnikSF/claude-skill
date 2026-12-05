# token-whip

Un gag purement cosmétique, pour Claude Code : au-dessus du prompt, une scène pixel-art où un gant tenant un fouet claque sur une mascotte bleue pendant que Claude travaille. Bruit de fouet, bandeaux « CRACK! » et « MORE TOKENS. », carrés bleus qui giclent, et une ligne de compteurs entièrement parodiques :

```
12m 50s · 4204.85M tokens · ▲ 6.88M tok/s
```

Rien n'est réel dans cette ligne (durée, total et débit sont fictifs). Le mod ne touche ni au prompt, ni aux outils, ni au comportement de Claude, et n'écoute aucun micro.

Au repos : la mascotte, Monsieur Loyal et la ligne de statut. Dans l'app desktop, VS Code et mobile, la scène est dessinée en SVG ; dans le terminal (pas de SVG), un repli d'une seule ligne de texte.

## Commandes

| Commande | Effet |
| --- | --- |
| `/whip` | un coup de fouet tout de suite (même si Claude ne travaille pas) |
| `/whip off` / `/whip on` | masque la scène et arrête les tirages / les rétablit |
| `/whip mute` / `/whip unmute` | coupe / rétablit le bruit de fouet |

Les réglages `off` et `mute` sont conservés d'une session à l'autre (`$.store`). Un argument inconnu affiche l'aide.

## Quand les coups tombent-ils ?

Seulement quand la session est occupée (`busy`). Une fois par seconde, un tirage au sort a lieu avec la probabilité `P = 1 − exp(−λ/60)`, où

```
λ (coups/min) = λmax · (1 − exp(−(R / R0)^0.5))      λmax = 6, R0 = 20 000
```

`R` est le nombre de tokens réellement consommés sur les 60 dernières secondes : sortie + entrée non cachée de chaque réponse du modèle (usage lu dans `turn.step`, réparti sur la durée de la réponse). Sans consommation `λ = 0`, puis `λ` croît et sature à `λmax`. Deux coups sont séparés d'au moins 2 secondes.

Chaque coup fait bondir le débit parodique de 1 à 3 M tok/s ; il redescend ensuite exponentiellement vers 1 M tok/s.

## Régénérer le son

`assets/whip.wav` est synthétisé (bruit blanc filtré, attaque très courte, décroissance rapide, petite queue d'écho) par un script Node sans dépendance :

```
node tools/make-whip.mjs
```

## Développement

```
claude plugin validate .
claude plugin test .
```

Fichiers : `hooks/register.tsx` (hooks, commande, rendu), `hooks/logic.ts` (fonctions pures : fréquence, compteurs, formatage), `hooks/sprites.ts` (sprites dessinés en grilles de caractères, rendus en SVG), `hooks/whip.test.ts`.
