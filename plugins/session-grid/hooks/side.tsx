// Le menu de droite de /sessions : l'utilisation des jetons (fenêtres 5 h et 7 jours, contexte, coût)
// et les derniers pipelines GitHub Actions et GitLab CI des dépôts où tournent les sessions.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import type { SessionGridPipeline, SessionGridSession, SessionGridSide } from '../types'

type Dollar = EngineInterface
type Elements = ReturnType<EngineInterface['ui']['resolve']>

/** Largeur du menu, en cases. */
export const SIDE_W = 38
/** Une lecture a plus d'une minute : on relit. */
const STALE_MS = 60_000
/** Au plus tant de dépôts lus, tant de pipelines par dépôt. */
const MAX_REPOS = 20
const PER_REPO = 3
/** Les limites relevées par n'importe quelle session (session.measure), gardées dans le store commun. */
export const LIMITS_KEY = 'limits'

export const sideAtom = atom({ plugin: 'session-grid', key: 'side' } as const, {
  isOpen: false,
  isLoading: false,
  at: 0,
  limits: [],
  pipelines: [],
  why: {},
} as SessionGridSide)

type Repo = { source: 'github' | 'gitlab'; host: string; path: string }

/** Le dépôt d'une adresse git : github.com ou un hôte GitLab (dont le nom contient « gitlab »). */
export function repoOf(url: string): Repo | undefined {
  const match = /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/(?:[^@/]+@)?|[^@/]+@)([^/:]+)(?::\d+)?[:/](.+?)(?:\.git)?\/?$/.exec(url.trim())
  if (match === null) return undefined
  const [, host = '', path = ''] = match
  if (!/^[\w.-]+$/.test(host) || !/^[\w.-]+(?:\/[\w.-]+)+$/.test(path)) return undefined
  if (host === 'github.com') return { source: 'github', host, path }
  if (/gitlab/i.test(host)) return { source: 'gitlab', host, path }

  return undefined
}

const STATUS: Record<string, SessionGridPipeline['status']> = {
  success: 'success',
  failure: 'failed',
  failed: 'failed',
  timed_out: 'failed',
  startup_failure: 'failed',
  in_progress: 'running',
  running: 'running',
  queued: 'pending',
  pending: 'pending',
  waiting: 'pending',
  requested: 'pending',
  created: 'pending',
  preparing: 'pending',
  scheduled: 'pending',
  waiting_for_resource: 'pending',
  manual: 'pending',
  cancelled: 'canceled',
  canceled: 'canceled',
  skipped: 'canceled',
}
const statusOf = (value: unknown): SessionGridPipeline['status'] => (typeof value === 'string' ? STATUS[value] ?? 'other' : 'other')
const str = (value: unknown): string => (typeof value === 'string' ? value : '')

/** Les pipelines GitLab d'un projet, par son API ; le jeton GITLAB_TOKEN de l'environnement, s'il y en a un, ne quitte pas Python. */
const GITLAB_PY = [
  'import json, os, sys, urllib.error, urllib.parse, urllib.request',
  'host, path, n = sys.argv[1], sys.argv[2], sys.argv[3]',
  "url = f'https://{host}/api/v4/projects/{urllib.parse.quote(path, safe=\"\")}/pipelines?per_page={n}'",
  "req = urllib.request.Request(url, headers={'User-Agent': 'session-grid'})",
  "token = os.environ.get('GITLAB_TOKEN') or os.environ.get('GL_TOKEN')",
  // Une session lancée avant que le jeton soit posé ne l'a pas dans son environnement : on le relit là où Windows le garde.
  'if not token and os.name == "nt":',
  '    try:',
  '        import winreg',
  '        token = winreg.QueryValueEx(winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment"), "GITLAB_TOKEN")[0]',
  '    except OSError:',
  '        token = None',
  "if token: req.add_header('PRIVATE-TOKEN', token)",
  'try:',
  '    print(urllib.request.urlopen(req, timeout=10).read().decode())',
  'except urllib.error.HTTPError as e:',
  "    why = 'jeton GITLAB_TOKEN refusé (expiré ou sans droit read_api)' if e.code == 401 and token else 'projet privé : définir GITLAB_TOKEN (droit read_api)' if e.code in (401, 404) else f'HTTP {e.code}'",
  "    print(json.dumps({'error': why}))",
  'except Exception as e:',
  "    print(json.dumps({'error': str(e)[:200]}))",
].join('\n')

/** Les projets GitLab du compte, les plus actifs d'abord ; rien sans jeton valable. */
const GITLAB_PROJECTS_PY = [
  'import json, os, urllib.request',
  "token = os.environ.get('GITLAB_TOKEN') or os.environ.get('GL_TOKEN')",
  // Une session lancée avant que le jeton soit posé ne l'a pas dans son environnement : on le relit là où Windows le garde.
  'if not token and os.name == "nt":',
  '    try:',
  '        import winreg',
  '        token = winreg.QueryValueEx(winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment"), "GITLAB_TOKEN")[0]',
  '    except OSError:',
  '        token = None',
  'out = []',
  'if token:',
  '    try:',
  "        req = urllib.request.Request('https://gitlab.com/api/v4/projects?membership=true&order_by=last_activity_at&per_page=4&simple=true', headers={'PRIVATE-TOKEN': token, 'User-Agent': 'session-grid'})",
  "        out = [p['path_with_namespace'] for p in json.load(urllib.request.urlopen(req, timeout=10))]",
  '    except Exception:',
  '        pass',
  'print(json.dumps(out))',
].join('\n')

async function readRepo($: Dollar, repo: Repo): Promise<SessionGridPipeline[] | string> {
  const argv =
    repo.source === 'github'
      ? ['gh', 'run', 'list', '-R', repo.path, '-L', String(PER_REPO), '--json', 'status,conclusion,workflowName,headBranch,createdAt,url']
      : ['py', '-I', '-c', GITLAB_PY, repo.host, repo.path, String(PER_REPO)]
  const { exitCode, stdout, stderr } = await $.process.run(argv, { timeoutMs: 15000 })
  if (exitCode !== 0) return (stderr.trim().split('\n')[0] ?? '').slice(0, 120) || `code ${exitCode}`
  const data: unknown = JSON.parse(stdout)
  if (!Array.isArray(data)) return str((data as { error?: unknown; message?: unknown })?.error ?? (data as { message?: unknown })?.message) || 'réponse inattendue'
  const name = repo.path.split('/').pop() ?? repo.path

  return data.slice(0, PER_REPO).map((one: Record<string, unknown>): SessionGridPipeline =>
    repo.source === 'github'
      ? {
          source: 'github',
          repo: name,
          name: str(one.workflowName),
          branch: str(one.headBranch),
          status: one.status === 'completed' ? statusOf(one.conclusion) : statusOf(one.status),
          at: str(one.createdAt),
          url: str(one.url),
        }
      : {
          source: 'gitlab',
          repo: name,
          name: `#${String(one.iid ?? one.id ?? '')}`,
          branch: str(one.ref),
          status: statusOf(one.status),
          at: str(one.created_at),
          url: str(one.web_url),
        },
  )
}

/** Les dépôts des sessions locales, chacun une fois. */
async function reposOf($: Dollar, sessions: SessionGridSession[]): Promise<Repo[]> {
  const folders = [...new Set(sessions.filter(one => one.origin === 'local' && one.cwd !== '').map(one => one.cwd))]
  const found = await Promise.all(
    folders.map(async cwd => {
      try {
        const { exitCode, stdout } = await $.process.run(['git', '-C', cwd, 'remote', 'get-url', 'origin'], { timeoutMs: 5000 })
        return exitCode === 0 ? repoOf(stdout) : undefined
      } catch {
        return undefined
      }
    }),
  )
  // Et les dépôts du compte les plus récemment actifs : GitHub par gh, GitLab par son API (jeton requis).
  try {
    const gh = await $.process.run(['gh', 'api', 'user/repos?sort=pushed&per_page=15', '--jq', '[.[].full_name]'], { timeoutMs: 15000 })
    if (gh.exitCode === 0) for (const path of JSON.parse(gh.stdout) as unknown[]) if (typeof path === 'string') found.push(repoOf(`https://github.com/${path}`))
  } catch {
    // gh absent ou hors ligne
  }
  try {
    const gl = await $.process.run(['py', '-I', '-c', GITLAB_PROJECTS_PY], { timeoutMs: 15000 })
    if (gl.exitCode === 0) for (const path of JSON.parse(gl.stdout) as unknown[]) if (typeof path === 'string') found.push(repoOf(`https://gitlab.com/${path}`))
  } catch {
    // pas de jeton ou hors ligne
  }
  const seen = new Set<string>()

  return found
    .filter((one): one is Repo => one !== undefined)
    .filter(one => (seen.has(`${one.host}/${one.path}`) ? false : (seen.add(`${one.host}/${one.path}`), true)))
    .slice(0, MAX_REPOS)
}

/** Relit tout ; une seule lecture à la fois. */
export async function refreshSide($: Dollar, sessions: SessionGridSession[]): Promise<void> {
  if ((await read($, sideAtom)).isLoading) return
  await update($, sideAtom, side => ({ ...side, isLoading: true }))
  const why: SessionGridSide['why'] = {}
  let limits: SessionGridSide['limits'] = []
  let contextPercent: number | undefined
  let costUsd: number | undefined
  try {
    const usage = await $.session.usage()
    // La session /sessions parle peu à l'API : ses limites viennent du dernier relevé de n'importe quelle session.
    if (usage.rateLimits.length === 0) {
      const saved: unknown = await $.store.get(LIMITS_KEY)
      if (Array.isArray((saved as { limits?: unknown })?.limits)) limits = (saved as { limits: SessionGridSide['limits'] }).limits.slice(0, 6)
    }
    if (usage.rateLimits.length > 0) limits = usage.rateLimits.map(one => ({ kind: one.kind, percent: one.percentUsed, ...(one.resetsAt === undefined ? {} : { resetsAt: one.resetsAt }) }))
    contextPercent = usage.context.percent ?? undefined
    costUsd = usage.cost?.usd
  } catch {
    // pas de chiffres : la rubrique le dit
  }
  const pipelines: SessionGridPipeline[] = []
  try {
    const repos = await reposOf($, sessions)
    const results = await Promise.all(repos.map(repo => readRepo($, repo).catch((error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 120))))
    results.forEach((result, at) => {
      const repo = repos[at]
      if (repo === undefined) return
      if (typeof result === 'string') why[repo.source] = `${repo.path} : ${result}`
      else pipelines.push(...result)
    })
    if (!repos.some(one => one.source === 'github')) why.github ??= 'aucun dépôt GitHub trouvé (gh auth login ?)'
    if (!repos.some(one => one.source === 'gitlab')) why.gitlab ??= 'aucun projet GitLab : GITLAB_TOKEN absent ou refusé'
  } catch (error) {
    why.github = why.gitlab = (error instanceof Error ? error.message : String(error)).slice(0, 120)
  }
  pipelines.sort((a, b) => b.at.localeCompare(a.at))
  const now = await $.clock.now()
  await update($, sideAtom, side => ({
    ...side,
    isLoading: false,
    at: now,
    // Un relevé vide garde le précédent : la limite ne disparaît pas entre deux réponses.
    limits: limits.length > 0 ? limits : side.limits,
    ...(contextPercent === undefined ? {} : { contextPercent }),
    ...(costUsd === undefined ? {} : { costUsd }),
    pipelines,
    why,
  }))
}

/** Une lecture est due : le menu est ouvert et ses chiffres ont plus d'une minute. */
export const isStale = (side: SessionGridSide, now: number): boolean => side.isOpen && !side.isLoading && now - side.at > STALE_MS

const LIMIT_NAMES: Record<string, string> = { five_hour: '5 h', seven_day: '7 jours', spend_limit: 'Dépenses' }
const GLYPH: Record<SessionGridPipeline['status'], { mark: string; color: string }> = {
  success: { mark: '✓', color: '#4cc38a' },
  failed: { mark: '✗', color: '#e5484d' },
  running: { mark: '●', color: '#e8a33d' },
  pending: { mark: '○', color: '#8a91a3' },
  canceled: { mark: '⊘', color: '#8a91a3' },
  other: { mark: '·', color: '#8a91a3' },
}

/** « il y a 5 min », « il y a 3 h », « il y a 2 j ». */
export const ago = (iso: string, now: number): string => {
  const then = Date.parse(iso)
  if (!Number.isFinite(then)) return ''
  const minutes = Math.max(0, Math.round((now - then) / 60000))
  if (minutes < 60) return `il y a ${minutes} min`
  if (minutes < 48 * 60) return `il y a ${Math.round(minutes / 60)} h`

  return `il y a ${Math.round(minutes / 1440)} j`
}

const bar = (percent: number, width: number) => {
  const full = Math.round((Math.min(100, Math.max(0, percent)) / 100) * width)

  return '█'.repeat(full) + '░'.repeat(width - full)
}

const resetIn = (iso: string | undefined, now: number): string => {
  const then = iso === undefined ? NaN : Date.parse(iso)
  if (!Number.isFinite(then)) return ''
  const minutes = Math.max(0, Math.round((then - now) / 60000))

  return minutes < 60 ? `reprise dans ${minutes} min` : minutes < 48 * 60 ? `reprise dans ${Math.round(minutes / 60)} h` : `reprise dans ${Math.round(minutes / 1440)} j`
}

/** Le menu, de la hauteur `rows` : trois cartes (jetons, GitHub, GitLab) sur fond sombre. */
export function drawSide(elements: Elements, side: SessionGridSide, now: number, rows: number, onRefresh: () => void) {
  const { Box, Text, Button } = elements
  const Link = 'Link' in elements ? elements.Link : undefined
  const level = (percent: number) => (percent >= 90 ? '#e5484d' : percent >= 70 ? '#e8a33d' : '#4cc38a')
  const W = SIDE_W - 6
  const card = (key: string, icon: string, name: string, accent: string, count: string, body: unknown) => (
    <Box key={`side:card:${key}`} flexDirection="column" backgroundColor="#1d2027" paddingX={1} marginBottom={1}>
      <Box justifyContent="space-between">
        <Box>
          <Text color={accent} bold>{`${icon} `}</Text>
          <Text color="#e6e8ee" bold>
            {name}
          </Text>
        </Box>
        <Text color="#8a91a3">{count}</Text>
      </Box>
      <Text color="#343946">{'─'.repeat(W)}</Text>
      {body as never}
    </Box>
  )
  const note = (key: string, text: string) => (
    <Text key={key} color="#8a91a3" italic wrap="wrap">
      {text}
    </Text>
  )
  const limits =
    side.limits.length === 0
      ? [note('side:limits:none', side.at === 0 ? 'Lecture…' : 'En attente d’un relevé : il arrive avec la prochaine réponse de Claude, dans n’importe quelle session.')]
      : side.limits.map(one => {
          const percent = Math.round(one.percent)
          const reset = resetIn(one.resetsAt, now)

          return (
            <Box key={`side:limit:${one.kind}`} flexDirection="column" marginBottom={1}>
              <Box justifyContent="space-between">
                <Text color="#e6e8ee">{LIMIT_NAMES[one.kind] ?? one.kind}</Text>
                <Text color={level(one.percent)} bold>{`${percent} %`}</Text>
              </Box>
              <Text color={level(one.percent)}>{bar(one.percent, W)}</Text>
              {reset !== '' && <Text color="#8a91a3">{reset}</Text>}
            </Box>
          )
        })
  const extra = [
    side.contextPercent !== undefined ? `Contexte ${Math.round(side.contextPercent)} %` : '',
    side.costUsd !== undefined ? `coût ${side.costUsd.toFixed(2)} $` : '',
  ].filter(one => one !== '')
  const pipes = (source: 'github' | 'gitlab') => {
    const list = side.pipelines.filter(one => one.source === source).slice(0, 6)
    if (list.length === 0) return [note(`side:${source}:none`, side.at === 0 ? 'Lecture…' : side.why[source] ?? 'aucun pipeline récent')]

    return list.map((one, at) => {
      const glyph = GLYPH[one.status]
      const label = truncate(`${one.repo} · ${one.branch}`, W - 2)

      return (
        <Box key={`side:${source}:${at}`} flexDirection="column" marginBottom={at < list.length - 1 ? 1 : 0}>
          <Box>
            <Text color={glyph.color} bold>{`${glyph.mark} `}</Text>
            {Link !== undefined && one.url.startsWith('https://') ? (
              <Link key={`side:${source}:l:${at}`} href={one.url} label={label} />
            ) : (
              <Text color="#e6e8ee">{label}</Text>
            )}
          </Box>
          <Text color="#8a91a3" wrap="truncate-end">{`  ${[one.name, ago(one.at, now)].filter(part => part !== '').join(' · ')}`}</Text>
        </Box>
      )
    })
  }
  const count = (source: 'github' | 'gitlab') => {
    const list = side.pipelines.filter(one => one.source === source)
    const failed = list.filter(one => one.status === 'failed').length

    return list.length === 0 ? '' : failed > 0 ? `${failed} en échec` : 'tout va bien'
  }

  return (
    <Box key="side" flexDirection="column" width={SIDE_W} height={rows} paddingX={1} backgroundColor="#15171c" overflow="hidden">
      <Box justifyContent="space-between" marginBottom={1}>
        <Text color="#d97757" bold>
          Tableau de bord
        </Text>
        <Box gap={1}>
          {side.at > 0 && <Text color="#8a91a3">{ago(new Date(side.at).toISOString(), now).replace('il y a ', '')}</Text>}
          <Button key="side:refresh" plain label={side.isLoading ? '…' : '↻'} onPress={onRefresh} />
        </Box>
      </Box>
      {card('tokens', '◔', 'Limites', '#d97757', extra.join(' · '), limits)}
      {card('github', '', 'GitHub', '#e6e8ee', count('github'), pipes('github'))}
      {card('gitlab', '', 'GitLab', '#fc6d26', count('gitlab'), pipes('gitlab'))}
    </Box>
  )
}

const truncate = (text: string, width: number) => (text.length <= width ? text : `${text.slice(0, Math.max(1, width - 1))}…`)
