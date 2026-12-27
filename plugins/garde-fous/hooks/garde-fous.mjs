#!/usr/bin/env node
// garde-fous : hook PreToolUse (outils Bash et PowerShell).
// Refuse (deny) ou demande confirmation (ask) pour quelques commandes destructrices ou risquées.
// Un filet de sécurité contre une erreur d'agent, pas une frontière de sécurité : une commande
// construite dans un script ou un fichier n'est pas analysée. Aucune dépendance, Node 18+.
//
// Entrée : JSON du hook sur stdin. Sortie : JSON hookSpecificOutput sur stdout, code 0.
// Rien sur stdout = pas d'avis, le circuit normal des permissions s'applique.
// Toute erreur interne laisse passer (code 0, silencieux) : un hook cassé ne doit pas bloquer le travail.

import { readFileSync } from 'node:fs'

const REPRISE = ' Si Maxime le veut vraiment, il la lance lui-même dans le terminal (préfixe « ! » dans Claude Code).'

// ---------------------------------------------------------------------------
// Découpage d'une ligne de commande en commandes simples (listes de mots)

/**
 * Découpe `texte` en commandes simples. `mode` : 'bash' (antislash d'échappement limité, accent grave =
 * substitution) ou 'ps' (accent grave = échappement, antislash toujours littéral). Les contenus de
 * `$( )` et des accents graves (bash) sont analysés comme des commandes à part ; le mot qui les porte
 * devient `$(…)`, traité comme une variable inconnue.
 */
export function decouper(texte, mode = 'bash') {
  const commandes = []
  let mots = []
  let mot = ''
  let present = false
  let guillemet = ''
  const documentsIci = []

  const finMot = () => {
    if (present) mots.push(mot)
    mot = ''
    present = false
  }
  const finCommande = () => {
    finMot()
    if (mots.length) commandes.push(mots)
    mots = []
  }
  const sousCommande = (interieur) => {
    for (const c of decouper(interieur, mode)) commandes.push(c)
    mot += '$(…)'
    present = true
  }

  for (let i = 0; i < texte.length; i++) {
    const c = texte[i]
    const suivant = texte[i + 1]

    if (guillemet === "'") {
      if (c === "'") guillemet = ''
      else mot += c
      continue
    }
    if (c === '$' && suivant === '(' && texte[i + 2] !== '(') {
      let profondeur = 1
      let j = i + 2
      for (; j < texte.length && profondeur > 0; j++) {
        if (texte[j] === '(') profondeur++
        else if (texte[j] === ')') profondeur--
      }
      sousCommande(texte.slice(i + 2, j - 1))
      i = j - 1
      continue
    }
    if (c === '`' && mode === 'bash') {
      const fin = texte.indexOf('`', i + 1)
      const j = fin < 0 ? texte.length : fin
      sousCommande(texte.slice(i + 1, j))
      i = j
      continue
    }
    if (guillemet === '"') {
      if (c === '"') guillemet = ''
      else if (c === '\\' && mode === 'bash' && '"\\$`'.includes(suivant ?? '')) mot += texte[++i]
      else if (c === '`' && mode === 'ps' && suivant !== undefined) mot += texte[++i]
      else mot += c
      continue
    }
    if (c === "'" || c === '"') {
      guillemet = c
      present = true
      continue
    }
    if (c === '\\' && mode === 'bash' && suivant !== undefined && ' "\'$\\`;&|()<>\n'.includes(suivant)) {
      mot += texte[++i]
      present = true
      continue
    }
    if (c === '`' && mode === 'ps' && suivant !== undefined) {
      mot += texte[++i]
      present = true
      continue
    }
    // Document ici (<<EOF, <<'EOF', <<-EOF) : le corps est du texte, pas des commandes
    if (c === '<' && suivant === '<' && texte[i + 2] !== '<' && mode === 'bash') {
      let j = i + 2
      const tabs = texte[j] === '-'
      if (tabs) j++
      while (texte[j] === ' ') j++
      const q = texte[j] === "'" || texte[j] === '"' ? texte[j++] : ''
      let delim = ''
      while (j < texte.length && (q ? texte[j] !== q : !' \t\n;&|()<>'.includes(texte[j]))) delim += texte[j++]
      if (q) j++
      if (delim) documentsIci.push({ delim, tabs })
      i = j - 1
      finMot()
      continue
    }
    if (c === '\n' && documentsIci.length) {
      finCommande()
      let j = i + 1
      for (const { delim, tabs } of documentsIci.splice(0)) {
        while (j < texte.length) {
          const fin = texte.indexOf('\n', j)
          const ligne = texte.slice(j, fin < 0 ? texte.length : fin)
          j = fin < 0 ? texte.length : fin + 1
          if ((tabs ? ligne.replace(/^\t+/, '') : ligne).replace(/\r$/, '') === delim) break
        }
      }
      i = j - 1
      continue
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      finMot()
      continue
    }
    if (';&|\n(){}'.includes(c)) {
      finCommande()
      continue
    }
    mot += c
    present = true
  }
  finCommande()
  return commandes
}

// ---------------------------------------------------------------------------
// Aides

const MOTS_DE_TETE = new Set(['then', 'do', 'else', 'elif', 'if', 'while', 'until', '!', 'time', 'exec', 'command', 'builtin', 'nohup', 'sudo', 'doas', 'nice', 'stdbuf'])
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh'])
const POWERSHELLS = new Set(['powershell', 'pwsh'])

/** `C:\\Git\\bin\\RM.EXE` devient `rm`. */
function nom(mot) {
  return mot.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '')
}

/** Retire affectations, mots-clés et enveloppes ; renvoie [tête, ...arguments] ou null. */
function nettoyerTete(mots) {
  let i = 0
  for (;;) {
    const m = mots[i]
    if (m === undefined) return null
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(m)) { i++; continue }
    const n = nom(m)
    if (MOTS_DE_TETE.has(n)) { i++; continue }
    if (n === 'timeout') { i++; while (mots[i]?.startsWith('-')) i++; i++; continue }
    if (n === 'env') { i++; while (mots[i]?.startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(mots[i] ?? '')) i++; continue }
    if (n === 'xargs') { i++; while (mots[i]?.startsWith('-')) i++; continue }
    break
  }
  return [nom(mots[i]), ...mots.slice(i + 1)]
}

const pire = (a, b) => (a?.decision === 'deny' ? a : b?.decision === 'deny' ? b : a ?? b ?? null)
const refus = (raison) => ({ decision: 'deny', raison: raison + REPRISE })
const demande = (raison) => ({ decision: 'ask', raison })

// ---------------------------------------------------------------------------
// Règle 1 : suppression récursive d'une cible trop large

const SYSTEME = new Set(['users', 'home', 'windows', 'program files', 'program files (x86)', 'programdata', 'usr', 'etc', 'var', 'opt', 'bin', 'sbin', 'lib', 'lib64', 'root', 'mnt', 'boot', 'sys', 'proc', 'dev', 'srv', 'run', 'tmp'])
const SOUS_DOSSIER_PERSO = new Set(['.ssh', '.claude', '.gnupg', '.config', '.aws', 'claude-repos', 'documents', 'desktop', 'downloads', 'onedrive', 'appdata'])

/** Décrit pourquoi `cible` est trop large pour une suppression récursive, ou null. */
export function cibleDangereuse(brut) {
  let p = brut.trim().replace(/\\/g, '/')
  if (p === '') return null
  p = p.replace(/\/{2,}/g, '/')
  const sansGlob = (s) => s.replace(/\/\*+$/, '')

  if (/^(\*|\.\*|\.|\.\.|\.\/|\.\.\/|\.\/\*|\.\.\/\*|\.\/\.\*)$/.test(p)) return `la cible « ${brut} » vise le dossier courant ou son parent`
  if (/\$\(…\)|^\$\{?[A-Za-z_]\w*\}?\/?\*?$|^\$env:\w+\/?\*?$|^%\w+%\/?\*?$/i.test(p)) {
    if (/^(\$\{?home\}?|\$env:(home|userprofile)|%userprofile%|%homepath%)\/?\*?$/i.test(p)) return 'la cible est le dossier personnel'
    return { ask: `la cible « ${brut} » est une variable ou une substitution : si elle est vide ou inattendue, la suppression vise bien plus large` }
  }
  if (/^~\/?\*?$/.test(p)) return 'la cible est le dossier personnel'

  let base = sansGlob(p).replace(/\/$/, '') || '/'
  if (/(^|\/)\.git$/.test(base)) return 'la cible est un dossier .git (tout l\'historique du dépôt)'

  // Dossiers perso directement sous le dossier personnel
  let m = /^(?:~|\$\{?home\}?|\$env:(?:home|userprofile)|%userprofile%)\/([^/]+)$/i.exec(base)
  if (m && SOUS_DOSSIER_PERSO.has(m[1].toLowerCase())) return `la cible « ${m[1]} » est un dossier personnel important`

  // Chemin absolu : lecteur (C:, /c, /mnt/c) puis segments
  let reste = null
  let lecteur = false
  if ((m = /^[A-Za-z]:(?:\/(.*))?$/.exec(base))) { reste = m[1] ?? ''; lecteur = true }
  else if ((m = /^\/mnt\/[a-z](?:\/(.*))?$/i.exec(base))) { reste = m[1] ?? ''; lecteur = true }
  else if ((m = /^\/([A-Za-z])(?:\/(.*))?$/.exec(base))) { reste = m[2] ?? ""; lecteur = true }
  else if (base.startsWith('/')) reste = base.slice(1)
  if (reste === null) return null
  const segments = reste.split('/').filter(Boolean)
  if (segments.length === 0) return lecteur ? 'la cible est la racine d\'un disque' : 'la cible est la racine du système'
  if (segments.length === 1) return `la cible « ${brut} » est un dossier de premier niveau du système`
  if (segments.length === 2 && SYSTEME.has(segments[0].toLowerCase())) return `la cible « ${brut} » est un dossier personnel de premier niveau (${segments[0]})`
  if (segments.length === 3 && SYSTEME.has(segments[0].toLowerCase()) && SOUS_DOSSIER_PERSO.has(segments[2].toLowerCase())) return `la cible « ${brut} » est un dossier personnel important`
  return null
}

function regleSuppression(tete, args) {
  const unix = tete === 'rm' || tete === 'unlink' || tete === 'shred'
  const cmd = ['rd', 'rmdir', 'del', 'erase'].includes(tete)
  const ps = ['remove-item', 'ri'].includes(tete)
  if (!unix && !cmd && !ps) return null
  const recursif = args.some((a) =>
    // rm : lettres d'options Unix (-rf, -fr, -Rf) ou --recursive ; Remove-Item : -r à -Recurse ; rd, rmdir, del : /s.
    // Un mot PowerShell comme -Force, -ErrorAction ou -Confirm n'est pas récursif.
    (unix && (a === '--recursive' || (/^-[rRfivIdx]+$/.test(a) && /[rR]/.test(a)))) ||
    ((unix || ps) && /^-r(e(c(u(r(s(e)?)?)?)?)?)?$/i.test(a)) ||
    (cmd && /^\/s$/i.test(a)))
  if (!recursif) return null
  const IGNORE_VALEUR = new Set(['-include', '-exclude', '-filter', '-stream', '-credential'])
  const cibles = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (IGNORE_VALEUR.has(a.toLowerCase())) { i++; continue }
    if (/^-(path|literalpath)$/i.test(a)) { if (args[i + 1] !== undefined) cibles.push(args[++i]); continue }
    if (a.startsWith('-') || (cmd && /^\/[a-z]$/i.test(a))) continue
    if (a === '--') continue
    cibles.push(a)
  }
  let resultat = null
  for (const c of cibles) {
    const v = cibleDangereuse(c)
    if (typeof v === 'string') return refus(`Suppression récursive de « ${c} » refusée : ${v}.`)
    if (v && v.ask) resultat = pire(resultat, demande(`Suppression récursive : ${v.ask}.`))
  }
  return resultat
}

// ---------------------------------------------------------------------------
// Règle 2 : git

const OPTIONS_GIT_AVEC_VALEUR = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--super-prefix', '--config-env'])

const TOUT = new Set(['.', './', '*', ':/', ':/*', ':', '..'])

/** Options courtes groupées de `git commit` (-anm) : la lettre `n` compte seulement avant une option à valeur. */
function commitSansControle(reste) {
  for (let i = 0; i < reste.length; i++) {
    const a = reste[i]
    if (a === '--') return false
    if (a === '--no-verify') return true
    if (['--message', '--file', '--author', '--date', '--template', '--fixup', '--squash', '--trailer', '--reuse-message', '--reedit-message', '--cleanup', '--pathspec-from-file'].includes(a)) { i++; continue }
    if (!/^-[A-Za-z]/.test(a)) continue
    const valeur = a.slice(1).search(/[mFCctuS]/)
    if ((valeur < 0 ? a : a.slice(0, valeur + 1)).includes('n')) return true
    if (valeur >= 0 && 'mFCct'.includes(a[valeur + 1]) && a.length === valeur + 2) i++ // valeur dans le mot suivant
  }
  return false
}

/** Commandes git qui effacent ou emportent le travail non validé, le sien ou celui d'une autre session. */
function regleGitTravail(sous, reste) {
  const fin = reste.indexOf('--')
  const options = (fin < 0 ? reste : reste.slice(0, fin)).filter((a) => a.startsWith('-'))
  const chemins = [...(fin < 0 ? reste : reste.slice(0, fin)).filter((a) => !a.startsWith('-')), ...(fin < 0 ? [] : reste.slice(fin + 1))]
  const court = (lettre) => options.some((a) => /^-[A-Za-z]+$/.test(a) && a.includes(lettre))
  const large = chemins.some((c) => TOUT.has(c))
  if (sous === 'add' && !court('n') && !court('N') && !options.includes('--intent-to-add') && !options.includes('--dry-run')) {
    const tout = court('A') || options.includes('--all')
    if (large || (tout && chemins.length === 0)) return refus('`git add` de tout le dossier refusé : il emporte les fichiers des autres sessions et les secrets. Ajoute des chemins précis.')
  }
  if (sous === 'stash' && !['list', 'show', 'create', 'apply', 'branch'].includes(reste[0])) {
    return refus('`git stash` refusé : la pile est partagée par tous les worktrees, une autre session peut la reprendre. Commite par chemins précis sur ta branche.')
  }
  if (sous === 'checkout' && (fin >= 0 && reste.length > fin + 1 || large || court('f') || options.includes('--force'))) {
    return refus('`git checkout` de fichiers refusé : il efface les modifications non validées. Lis `git diff`, puis `git restore <fichier>` si le fichier est à toi.')
  }
  if (sous === 'switch' && (court('f') || options.includes('--force') || options.includes('--discard-changes'))) {
    return refus('`git switch` forcé refusé : il efface les modifications non validées.')
  }
  if (sous === 'restore' && large) {
    const indexSeul = (options.includes('--staged') || court('S')) && !(options.includes('--worktree') || court('W'))
    if (!indexSeul) return refus('`git restore` de tout le dossier refusé : il efface les modifications non validées. Nomme les fichiers un par un.')
  }
  if (sous === 'clean' && (court('f') || options.includes('--force')) && !court('n') && !options.includes('--dry-run')) {
    return refus('`git clean -f` refusé : il supprime sans retour les fichiers non suivis. Liste-les avec `git clean -n`, puis supprime les tiens un par un.')
  }
  if (sous === 'branch' && (court('D') || ((court('d') || options.includes('--delete')) && (court('f') || options.includes('--force'))))) {
    return demande('`git branch -D` supprime une branche même non fusionnée : vérifie `git log main..<branche>` ; `git branch -d` refuse de lui-même si du travail serait perdu.')
  }
  if ((sous === 'commit' && commitSansControle(reste)) || (sous === 'push' && options.includes('--no-verify'))) {
    return refus('`--no-verify` refusé : il saute les contrôles (secrets, tests). Corrige ce que le contrôle signale.')
  }
  return null
}

function regleGit(args) {
  let i = 0
  while (i < args.length && args[i].startsWith('-')) {
    i += OPTIONS_GIT_AVEC_VALEUR.has(args[i]) ? 2 : 1
  }
  const sous = args[i]
  const reste = args.slice(i + 1)
  if (sous === 'reset' && reste.includes('--hard')) {
    return refus('`git reset --hard` refusé : il détruit les modifications non validées sans retour. Commite ce qui compte par chemins précis, puis `git restore <fichier>` fichier par fichier.')
  }
  const travail = regleGitTravail(sous, reste)
  if (travail) return travail
  if (sous === 'push') {
    const options = reste.filter((a) => a !== '--' )
    if (options.some((a) => a === '--force' || a === '--mirror' || /^-[A-Za-z]*f[A-Za-z]*$/.test(a) || /^\+[^\s]/.test(a))) {
      return refus('`git push --force` (ou -f, --mirror, refspec « + ») refusé : il réécrit l\'historique distant. Aucun push --force sans accord explicite de Maxime.')
    }
    if (options.some((a) => a.startsWith('--force-with-lease') || a === '--force-if-includes')) {
      return demande('`git push --force-with-lease` réécrit l\'historique distant : à confirmer par Maxime (branche, raison).')
    }
    if (options.some((a) => a === '--delete' || a === '-d' || /^:[^\s]/.test(a))) {
      return demande('Ce `git push` supprime une branche ou un tag distant : à confirmer par Maxime.')
    }
  }
  if (sous === 'clone') {
    return demande('`git clone` : vérifie la source (dépôt officiel, auteur, activité). Un dépôt tiers se clone dans la sandbox WSL `claude-sandbox` (`sbx shell`), pas sur le PC.')
  }
  return null
}

// ---------------------------------------------------------------------------
// Règle 3 : modification de Markdown par un outil de texte en ligne

const MARKDOWN = /\.(md|markdown|mdx)(["']|\s|$)/i
const estMarkdown = (s) => /\.(md|markdown|mdx)$/i.test(s)

function regleMarkdown(tete, args, mode) {
  const RAISON = 'Prose Markdown : à modifier avec Edit ou Write, jamais avec sed, perl ou un script en ligne (règle de Maxime).'
  if (tete === 'sed' || tete === 'perl' || tete === 'gawk' || tete === 'awk') {
    const surPlace = args.some((a) => /^--in-place/.test(a) || (/^-[A-Za-z]*i/.test(a) && tete !== 'awk') || (tete.endsWith('awk') && a === 'inplace'))
    if (surPlace && args.some(estMarkdown)) return refus(`\`${tete} -i\` sur un fichier .md refusé. ${RAISON}`)
    return null
  }
  const INLINE = { node: ['-e', '--eval', '-p'], nodejs: ['-e', '--eval', '-p'], bun: ['-e', '--eval'], deno: ['eval'], py: ['-c'], python: ['-c'], python3: ['-c'], ruby: ['-e'] }
  if (INLINE[tete]) {
    const iCode = args.findIndex((a) => INLINE[tete].includes(a))
    const code = iCode >= 0 ? args.slice(iCode + 1).join(' ') : ''
    if (code && MARKDOWN.test(code) && /write|open\(|replace|rename|unlink|appendFile|truncate/i.test(code)) {
      return demande(`Script en ligne qui semble modifier un fichier .md. ${RAISON}`)
    }
    return null
  }
  if (mode === 'ps' || POWERSHELLS.has(tete)) {
    const ligne = args.join(' ')
    if (['set-content', 'out-file', 'add-content', 'sc', 'ac'].includes(tete) && args.some(estMarkdown)) {
      return demande(`\`${tete}\` sur un fichier .md. ${RAISON}`)
    }
    if (['get-content', 'gc'].includes(tete) && /-replace/i.test(ligne) && MARKDOWN.test(ligne)) {
      return demande(`Remplacement de texte dans un fichier .md. ${RAISON}`)
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Règle 4 : installation de plugins, de marketplaces ou de skills

function regleInstallation(tete, args) {
  if (tete === 'claude' && args.some((a) => /^plugins?$/i.test(a))) {
    const i = args.findIndex((a) => /^plugins?$/i.test(a))
    const suite = args.slice(i + 1).filter((a) => !a.startsWith('-'))
    if (suite[0] === 'install' || suite[0] === 'i' || (suite[0] === 'marketplace' && suite[1] === 'add')) {
      return demande('Installation d\'un plugin ou ajout d\'une marketplace : vérifie la source (marketplace officielle ou dépôt de Maxime, auteur, contenu des hooks et des commandes) avant d\'accepter.')
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Évaluation

/** Analyse une liste de mots (une commande simple). `profondeur` limite les imbrications. */
function evaluerMots(mots, mode, profondeur) {
  const nette = nettoyerTete(mots)
  if (!nette) return null
  const [tete, ...args] = nette
  let r = null

  // Commandes imbriquées : bash -c "…", powershell -Command "…", cmd /c "…", eval "…"
  if (profondeur < 4) {
    let interne = null
    let modeInterne = mode
    if (SHELLS.has(tete)) {
      const i = args.findIndex((a) => /^-[A-Za-z]*c$/.test(a))
      if (i >= 0 && args[i + 1] !== undefined) interne = args.slice(i + 1).join(' ')
      modeInterne = 'bash'
    } else if (POWERSHELLS.has(tete)) {
      const i = args.findIndex((a) => /^-(c|command)$/i.test(a))
      if (i >= 0) interne = args.slice(i + 1).join(' ')
      modeInterne = 'ps'
    } else if (tete === 'cmd') {
      const i = args.findIndex((a) => /^\/[ck]$/i.test(a))
      if (i >= 0) interne = args.slice(i + 1).join(' ')
      modeInterne = 'ps'
    } else if (tete === 'eval') {
      interne = args.join(' ')
    }
    if (interne) r = pire(r, evaluerTexte(interne, modeInterne, profondeur + 1))
  }

  if (tete === 'git') r = pire(r, regleGit(args))
  r = pire(r, regleSuppression(tete, args))
  r = pire(r, regleMarkdown(tete, args, mode))
  r = pire(r, regleInstallation(tete, args))
  return r
}

function evaluerTexte(texte, mode, profondeur = 0) {
  let r = null
  for (const mots of decouper(texte, mode)) r = pire(r, evaluerMots(mots, mode, profondeur))
  return r
}

/**
 * Évalue un appel d'outil. Renvoie `{ decision: 'deny' | 'ask', raison }` ou null (pas d'avis).
 */
export function evaluer(toolName, toolInput) {
  const commande = toolInput?.command
  if (typeof commande !== 'string' || commande === '') return null
  if (toolName === 'Bash') return evaluerTexte(commande, 'bash')
  if (toolName === 'PowerShell') return evaluerTexte(commande, 'ps')
  return null
}

// ---------------------------------------------------------------------------
// Programme principal (hook) : appelé par hook.mjs, sans test du « fichier principal » qui échoue
// silencieusement derrière une jonction ou une casse de lecteur différente

export function principal() {
  let sortie = null
  try {
    const entree = JSON.parse(readFileSync(0, 'utf8'))
    sortie = evaluer(entree.tool_name, entree.tool_input)
  } catch {
    return // erreur interne : on laisse passer
  }
  if (!sortie) return
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: sortie.decision,
        permissionDecisionReason: `garde-fous : ${sortie.raison}`,
      },
    }),
  )
}

