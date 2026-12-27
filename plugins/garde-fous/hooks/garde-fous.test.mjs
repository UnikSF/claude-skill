// Tests de garde-fous : `node --test plugins/garde-fous/hooks/`
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { cibleDangereuse, decouper, evaluer } from './garde-fous.mjs'

const decision = (outil, commande) => evaluer(outil, { command: commande })?.decision ?? null
const bash = (c) => decision('Bash', c)
const ps = (c) => decision('PowerShell', c)

test('decouper : séparateurs, guillemets, substitutions', () => {
  assert.deepEqual(decouper('a b && c "d e" ; f'), [['a', 'b'], ['c', 'd e'], ['f']])
  assert.deepEqual(decouper("echo 'a;b' | cat"), [['echo', 'a;b'], ['cat']])
  assert.deepEqual(decouper('echo $(rm -rf /)'), [['rm', '-rf', '/'], ['echo', '$(…)']])
  assert.deepEqual(decouper('rm -rf C:\\Users\\point'), [['rm', '-rf', 'C:\\Users\\point']])
})

test('document ici : le corps d\'un message de commit n\'est pas analysé', () => {
  const message = "git commit -m \"$(cat <<'EOF'\nCorrige l'import\n\ngit reset --hard\nrm -rf /\nEOF\n)\""
  assert.equal(bash(message), null)
  assert.equal(bash("cat <<EOF > a.txt\nrm -rf /\nEOF\nrm -rf /"), 'deny')
  assert.equal(bash("cat <<-'FIN'\n\trm -rf /\n\tFIN\ngit status"), null)
})

// --- suppression récursive -------------------------------------------------

test('rm -rf : cibles trop larges refusées', () => {
  for (const c of [
    'rm -rf /', 'rm -rf /*', 'rm -rf ~', 'rm -rf ~/', 'rm -rf ~/*', 'rm -rf $HOME', 'rm -rf "$HOME"/*', 'rm -rf *', 'rm -rf .', 'rm -rf ..',
    'rm -fr /usr', 'rm -r -f /c', 'rm -rf /c/', 'rm -rf C:/', 'rm -rf C:\\', 'rm -rf /c/Users', 'rm -rf /c/Users/point', 'rm -rf C:\\Users\\point',
    'rm -rf /mnt/c/Users/point', 'rm -rf /home/max', 'rm --recursive --force /var', 'rm -rf ~/.ssh', 'rm -rf ~/.claude', 'rm -rf ~/claude-repos',
    'rm -rf /c/Users/point/Documents', 'rm -rf .git', 'rm -rf ../depot/.git', 'cd x && rm -rf /', 'FOO=1 rm -rf /', 'sudo rm -rf /etc',
    'bash -c "rm -rf /"', "sh -c 'cd /tmp; rm -rf ~'", 'echo $(rm -rf ~)', '/bin/rm -rf /', 'timeout 5 rm -rf /', 'env X=1 rm -rf /',
    'cmd /c "rd /s /q C:\\"', 'rmdir /s /q C:\\Users\\point',
  ]) assert.equal(bash(c), 'deny', c)
})

test('rm -rf : suppressions ordinaires acceptées', () => {
  for (const c of [
    'rm -rf node_modules', 'rm -rf ./build', 'rm -rf dist/*', 'rm -rf /tmp/essai-123/sous', 'rm -rf /c/Users/point/Documents/claude/veille-reels/work/tmp',
    'rm -rf ~/claude-repos/claude-memory/tests/__pycache__', 'rm -f fichier.txt', 'rm fichier', 'rm -r dossier', 'rm -rf "$DIR"/build',
    'echo rm -rf /', 'git rm -rf --cached dossier', 'grep -r foo /', 'ls -R /', 'rmdir vide',
  ]) assert.equal(bash(c), null, c)
})

test('rm -rf $VAR : confirmation demandée', () => {
  assert.equal(bash('rm -rf $DIR'), 'ask')
  assert.equal(bash('rm -rf "${DIR}"/*'), 'ask')
  assert.equal(bash('rm -rf $(find . -name x)'), 'ask')
})

test('PowerShell : Remove-Item -Recurse', () => {
  assert.equal(ps('Remove-Item -Recurse -Force C:\\'), 'deny')
  assert.equal(ps('Remove-Item -Recurse -Force -Path C:\\Users\\point'), 'deny')
  assert.equal(ps('Remove-Item -Recurse -Force $env:USERPROFILE'), 'deny')
  assert.equal(ps('rm -r -fo C:\\Users\\point\\.ssh'), 'deny')
  assert.equal(ps('ri -Recurse "$env:USERPROFILE\\.claude"'), 'deny')
  assert.equal(ps('Get-ChildItem x; Remove-Item -Recurse -Force *'), 'deny')
  assert.equal(ps('Remove-Item -Recurse -Force .\\build'), null)
  assert.equal(ps('Remove-Item -Recurse -Filter * .\\build'), null)
  assert.equal(ps('Remove-Item fichier.txt'), null)
  assert.equal(ps('Remove-Item -Force *'), null)
  assert.equal(ps('Remove-Item -ErrorAction SilentlyContinue -Confirm:$false C:\\Users\\point'), null)
  assert.equal(ps('rm -Force fichier.txt'), null)
  assert.equal(ps('Remove-Item -Recurse -Force C:\\Users\\point\\Documents\\claude\\tmp'), null)
})

test('cibleDangereuse', () => {
  assert.equal(typeof cibleDangereuse('/'), 'string')
  assert.equal(cibleDangereuse('/c/Users/point/Documents/claude/x'), null)
  assert.equal(cibleDangereuse('build'), null)
})

// --- git ---------------------------------------------------------------

test('git : reset --hard et push --force refusés', () => {
  for (const c of [
    'git reset --hard', 'git reset --hard HEAD~3', 'git -C /x reset --hard origin/main', 'git -c core.x=1 reset --hard', 'cd d && git reset --hard',
    'git push --force', 'git push -f origin main', 'git push origin main --force', 'git push -fu origin main', 'git push origin +main', 'git push --mirror',
    'git push origin HEAD:main --force', 'bash -c "git push -f"',
  ]) assert.equal(bash(c), 'deny', c)
})

test('git : commandes ordinaires acceptées', () => {
  for (const c of [
    'git status', 'git push', 'git push origin main', 'git push -u origin feature', 'git push --set-upstream origin x', 'git reset --soft HEAD~1',
    'git reset HEAD fichier', 'git log --oneline', 'git commit -m "push --force est interdit"', 'echo git reset --hard', 'git pull --ff-only', 'git fetch',
  ]) assert.equal(bash(c), null, c)
})

test('git : force-with-lease, suppression distante, clone demandent confirmation', () => {
  assert.equal(bash('git push --force-with-lease origin x'), 'ask')
  assert.equal(bash('git push origin --delete ancienne'), 'ask')
  assert.equal(bash('git push origin :ancienne'), 'ask')
  assert.equal(bash('git clone https://github.com/x/y.git'), 'ask')
  assert.equal(bash('git -C d clone u'), 'ask')
  assert.equal(ps('git clone https://github.com/x/y.git'), 'ask')
})

// --- Markdown ----------------------------------------------------------

test('sed -i sur un .md refusé', () => {
  for (const c of [
    'sed -i s/a/b/ notes.md', "sed -i 's/a/b/' README.md", 'sed -i.bak s/a/b/ a.md', 'sed -E -i s/a/b/ a.md', 'sed -Ei s/a/b/ a.md', 'sed --in-place s/a/b/ a.md',
    'perl -pi -e s/a/b/ a.md', 'sed -i s/a/b/ x.txt a.md', "bash -c \"sed -i 's/a/b/' a.md\"",
  ]) assert.equal(bash(c), 'deny', c)
})

test('sed et lectures ordinaires acceptés', () => {
  for (const c of ['sed -i s/a/b/ fichier.txt', 'sed s/a/b/ notes.md', 'sed -n 1,5p notes.md', 'cat notes.md', 'grep -n x notes.md', 'perl -e "print 1"', 'echo sed -i a.md']) {
    assert.equal(bash(c), null, c)
  }
})

test('script en ligne qui écrit un .md : confirmation', () => {
  assert.equal(bash(`node -e "require('fs').writeFileSync('a.md','x')"`), 'ask')
  assert.equal(bash(`py -c "open('a.md','w').write('x')"`), 'ask')
  assert.equal(bash(`node -e "console.log(require('fs').readFileSync('a.md','utf8'))"`), null)
  assert.equal(bash('node script.mjs'), null)
  assert.equal(ps("(Get-Content a.md) -replace 'a','b' | Set-Content a.md"), 'ask')
  assert.equal(ps('Set-Content -Path a.md -Value x'), 'ask')
  assert.equal(ps('Get-Content a.md'), null)
})

// --- installation ------------------------------------------------------

test('installation de plugin : confirmation', () => {
  assert.equal(bash('claude plugin install x@y'), 'ask')
  assert.equal(bash('claude plugins install x@y'), 'ask')
  assert.equal(bash('claude plugin marketplace add UnikSF/claude-skill'), 'ask')
  assert.equal(bash('~/.local/bin/claude.exe plugin install x@y'), 'ask')
  assert.equal(bash('claude plugin list'), null)
  assert.equal(bash('claude plugin update x@y'), null)
  assert.equal(bash('claude plugin test .'), null)
})

// --- le plus sévère l'emporte, outils ignorés -------------------------------

test('deny l\'emporte sur ask ; autres outils ignorés', () => {
  assert.equal(bash('git clone u && git reset --hard'), 'deny')
  assert.equal(bash('git reset --hard && git clone u'), 'deny')
  assert.equal(decision('Read', 'rm -rf /'), null)
  assert.equal(evaluer('Bash', {}), null)
  assert.equal(evaluer('Bash', { command: 42 }), null)
  assert.equal(bash(''), null)
})

// --- le programme lui-même ---------------------------------------------

const script = fileURLToPath(new URL('./hook.mjs', import.meta.url))
const lancer = (entree) => spawnSync(process.execPath, [script], { input: entree, encoding: 'utf8' })

test('programme : sortie JSON du hook pour un refus', () => {
  const r = lancer(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push --force' } }))
  assert.equal(r.status, 0)
  const sortie = JSON.parse(r.stdout)
  assert.equal(sortie.hookSpecificOutput.hookEventName, 'PreToolUse')
  assert.equal(sortie.hookSpecificOutput.permissionDecision, 'deny')
  assert.match(sortie.hookSpecificOutput.permissionDecisionReason, /^garde-fous : /)
})

test('programme : demande de confirmation, silence si rien, silence si entrée illisible', () => {
  const ask = lancer(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git clone u' } }))
  assert.equal(JSON.parse(ask.stdout).hookSpecificOutput.permissionDecision, 'ask')
  const rien = lancer(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } }))
  assert.equal(rien.status, 0)
  assert.equal(rien.stdout, '')
  const casse = lancer('pas du json')
  assert.equal(casse.status, 0)
  assert.equal(casse.stdout, '')
  const vide = lancer('')
  assert.equal(vide.status, 0)
  assert.equal(vide.stdout, '')
})

test('programme : fonctionne aussi appelé par une jonction (chemin différent du chemin réel)', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'garde-fous-'))
  try {
    const lien = join(dossier, 'lien')
    symlinkSync(dirname(script), lien, 'junction')
    const r = spawnSync(process.execPath, [join(lien, 'hook.mjs')], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git reset --hard' } }),
      encoding: 'utf8',
    })
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'deny')
  } finally {
    rmSync(dossier, { recursive: true, force: true })
  }
})

// --- git : travail non validé ------------------------------------------------

test('git : commandes qui effacent ou emportent le travail refusées', () => {
  for (const c of [
    'git add -A', 'git add --all', 'git add .', 'git add -Av', 'git -C ../x add -A', 'cd x && git add -A && git commit -m x', 'git add -- .',
    'git stash', 'git stash push -u', 'git stash pop', 'git stash drop', 'git stash clear', 'git stash -u',
    'git checkout .', 'git checkout -- a.txt', 'git checkout HEAD -- a.txt', 'git checkout -f main', 'git switch --discard-changes main',
    'git restore .', 'git restore --staged --worktree .', 'git clean -fd', 'git clean -fdx', 'git clean --force',
    'git commit --no-verify -m x', 'git commit -n -m x', 'git commit -anm x', 'git push --no-verify',
  ]) assert.equal(bash(c), 'deny', c)
  assert.equal(bash('git branch -D x'), 'ask')
  assert.equal(bash('git branch -d --force x'), 'ask')
  assert.equal(ps('git add -A'), 'deny')
})

test('git : commandes de travail ordinaires laissées passer', () => {
  for (const c of [
    'git add a.txt b/c.py', 'git add -A dossier/', 'git add -u src', 'git add -n .', 'git add -N .', 'git add -p a.txt', 'git add .gitignore', 'git add ./a.txt',
    'git stash list', 'git stash show -p', 'git stash apply 1234abc', 'git checkout main', 'git checkout -b neuf', 'git checkout -B neuf origin/main',
    'git switch -c neuf', 'git restore a.txt', 'git restore --staged .', 'git restore -S .', 'git clean -n', 'git clean -nfd', 'git branch -d x', 'git branch --list',
    'git commit -m "non -n"', 'git commit -m -n', 'git commit -mnon', 'git commit -am x', 'git commit -F note.txt', 'git commit --amend --no-edit',
    'git log --all', 'git diff -- .', 'git reset HEAD a.txt', 'git push origin HEAD:main', 'echo "git add -A"', 'grep -n "git stash" x.md',
  ]) assert.equal(bash(c), null, c)
})

test('git reset --hard : le conseil ne propose plus stash', () => {
  assert.doesNotMatch(evaluer('Bash', { command: 'git reset --hard' }).raison, /stash/)
})
