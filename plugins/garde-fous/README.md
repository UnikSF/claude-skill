# garde-fous

Garde-fous qui ne dépendent pas du prompt : un hook `PreToolUse` (outils Bash et PowerShell) lit chaque commande avant son exécution et la refuse ou demande confirmation. Utile aux agents autonomes (sous-agents, workflows, tâches planifiées), pour qui une consigne écrite ne suffit pas.

Statut : **activé le 2026-12-16** à la demande de Maxime. Il est dans `marketplace.json`, donc installé sur chaque PC par le hook de session (`hook-local.sh`) et dans le cloud (`cloud-setup.sh`). Retour arrière : `activation-lot2.md` du projet veille-reels.

## Ce qu'il fait

| Commande | Réponse |
| --- | --- |
| `rm -rf` (ou `rm -r`, `Remove-Item -Recurse`, `rd /s`) sur `/`, `~`, `$HOME`, un disque, un dossier système ou personnel de premier niveau, `*`, `.`, `..`, `.git`, `~/.ssh`, `~/.claude`, `~/claude-repos`… | refus |
| même commande sur une variable ou une substitution (`rm -rf $DIR`) | confirmation |
| `git reset --hard` | refus |
| `git add` de tout le dossier (`-A`, `--all`, `.`), `git stash` (sauf `list`, `show`, `create`, `apply`, `branch`) | refus |
| `git checkout` de fichiers (`-- fichier`, `.`) ou forcé, `git switch` forcé, `git restore .`, `git clean -f` | refus |
| `git commit --no-verify` (ou `-n`), `git push --no-verify` | refus |
| `git branch -D` | confirmation |
| `git push --force`, `-f`, `--mirror`, refspec `+branche` | refus |
| `git push --force-with-lease`, `--delete`, `:branche` | confirmation |
| `git clone` | confirmation (rappel : dépôt tiers = sandbox WSL) |
| `sed -i`, `perl -pi` sur un fichier `.md` | refus |
| `node -e`, `py -c`, `Set-Content`, `-replace` qui écrivent un `.md` | confirmation |
| `claude plugin install`, `claude plugin marketplace add` | confirmation (vérifier la source) |

Tout le reste passe sans avis : le circuit normal des permissions s'applique.

## Limites

Un filet contre l'erreur, pas une frontière de sécurité. Le hook lit le texte de la commande : une commande cachée dans un script, un fichier ou un `eval` construit n'est pas vue. Les cibles de suppression sont jugées sur leur écriture (pas de résolution de `..` ni de lien symbolique). `git checkout fichier` sans `--` passe (impossible à distinguer d'une branche). Une confirmation devient un refus en session non interactive. Panne du hook (Node absent, entrée illisible) : la commande passe, jamais de blocage du travail. Un refus se contourne par Maxime seul, en lançant la commande lui-même (préfixe `!`).

## Tests

```
node --test plugins/garde-fous/hooks/garde-fous.test.mjs
claude plugin validate plugins/garde-fous
```

Essai à la main : `echo '{"tool_name":"Bash","tool_input":{"command":"git push -f"}}' | node plugins/garde-fous/hooks/hook.mjs`

Fichiers : `hooks/hook.mjs` (point d'entrée du hook, appelle toujours le programme), `hooks/garde-fous.mjs` (règles et programme, testables), `hooks/garde-fous.test.mjs`.

## Installation à la main (autre poste)

```
/plugin marketplace add UnikSF/claude-skill
/plugin install garde-fous@uniksf-skills
```
