# Exécution : périmètre, gros volumes, ressources partagées, ménage, garde-fous

Pour `/dev`, `/projet` et `/produit`. Consignes de l'utilisateur et incidents de la veille de décembre 2026 (non mesurés). L'advisor recopie dans chaque brief ce qui concerne l'agent.

## Périmètre et propositions
- Une borne qui réduit le périmètre demandé (nombre d'éléments, période, échantillon) ne se fixe jamais seul : propose-la dans la série de questions. Découverte en route (outil qui plafonne) : cherche une autre voie et va aussi loin que possible ; le reste est écrit comme manquant (NON VERT), pas redéfini comme fini.
- Des propositions à ordonner (audit, veille, liste d'idées) : classe-les toi-même selon la sécurité, l'utilité, le retour sur investissement (gain contre temps et jetons) et la vérifiabilité de la source ; écarte avec sa raison ce qui est risqué ou invérifiable. Ne demande pas à l'utilisateur de les trier.

## Gros volume : par étapes groupées
Quand la même opération revient sur beaucoup d'éléments (pages, vidéos, fichiers, sources), ne confie pas à un agent tout le trajet élément par élément :
1. **Collecter** : tout relever et télécharger d'un coup, avec la liste de ce qui manque et pourquoi ; les transformations mécaniques (conversion, transcription) passent ensuite en lot, par script.
2. **Lire** : des agents prennent des parts disjointes et écrivent leurs notes dans des fichiers (`contexte.md`, règle 3).
3. **Consolider** : un relecteur qui n'a pas écrit les notes retire les doublons, fusionne et vérifie que le tout fonctionne ensemble (dépendances, contradictions, mêmes noms et nombres partout). C'est une étape de production, pas la vérification finale.

## Ressource partagée : un agent à la fois
Navigateur, écran, port, base, build, compte d'un service : un seul agent à la fois ; les autres attendent ou travaillent sur des fichiers. Trois agents sur le même navigateur ont figé les pages et donné des relevés partiels.

## Ménage après chaque vague
Après chaque vague et à la fin : supprime ce qui ne sert plus (temporaires, scripts d'essai, doublons, onglets ouverts par les agents) et liste-le au compte rendu.
- Jamais un livrable, une note, un rapport, l'état ni les problèmes. Une source ne part qu'après contrôle de ce qui en a été tiré.
- Avant de supprimer un outil ou un script : cherche-le dans les documents et les tests. S'il est cité, garde-le, ou retire la référence dans le même changement.

## Garde-fous du poste
Des règles de permission et le plugin `garde-fous` peuvent filtrer les commandes. Un refus ne se contourne pas (autre écriture, script) : signale-le.
- Refusés : `git push --force`, `git reset --hard`, `sed -i` ou `perl -pi` sur un `.md`, suppression récursive trop large (dont un dossier directement sous `/tmp`).
- Confirmation : `git clone`, `claude plugin install`, `claude plugin marketplace add`, suppression récursive d'une variable (`rm -rf $DIR`). Sans personne pour répondre (utilisateur absent, session non interactive, tâche planifiée, agent ou workflow en arrière-plan), c'est un refus.
- Prévoir : cloner pendant la préparation, tant que l'utilisateur est là, ou partir d'une copie déjà présente (dépôt tiers : sandbox WSL, pas le PC) ; annoncer les autres confirmations dans la série de questions ; créer les temporaires dans un sous-dossier et les supprimer par leur chemin écrit en toutes lettres.
