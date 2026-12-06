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
const MAX_REPOS = 8
const PER_REPO = 3
/** Sans relevé de limites, un appel Haiku d'un jeton en obtient un ; au plus un toutes les 10 minutes. */
const PING_MS = 10 * 60_000
let lastPing = 0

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
  "if token: req.add_header('PRIVATE-TOKEN', token)",
  'try:',
  '    print(urllib.request.urlopen(req, timeout=10).read().decode())',
  'except urllib.error.HTTPError as e:',
  "    why = 'jeton GITLAB_TOKEN refusé (expiré ou sans droit read_api)' if e.code == 401 and token else 'projet privé : définir GITLAB_TOKEN (droit read_api)' if e.code in (401, 404) else f'HTTP {e.code}'",
  "    print(json.dumps({'error': why}))",
  'except Exception as e:',
  "    print(json.dumps({'error': str(e)[:200]}))",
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
    let usage = await $.session.usage()
    // La session /sessions ne parle presque jamais à l'API : ses fenêtres de limite restent vides. Un appel minuscule les relève.
    const nowPing = await $.clock.now()
    if (usage.rateLimits.length === 0 && nowPing - lastPing > PING_MS) {
      lastPing = nowPing
      await $.model.complete({ model: 'haiku', prompt: 'ok', maxTokens: 1 }).catch(() => undefined)
      usage = await $.session.usage()
    }
    limits = usage.rateLimits.map(one => ({ kind: one.kind, percent: one.percentUsed, ...(one.resetsAt === undefined ? {} : { resetsAt: one.resetsAt }) }))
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
    if (!repos.some(one => one.source === 'github')) why.github ??= 'aucun dépôt GitHub dans les dossiers des sessions'
    if (!repos.some(one => one.source === 'gitlab')) why.gitlab ??= 'aucun dépôt GitLab dans les dossiers des sessions'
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

/** Le menu, de la hauteur `rows`. */
export function drawSide(elements: Elements, side: SessionGridSide, now: number, rows: number, onRefresh: () => void) {
  const { Box, Text, Button } = elements
  const Link = 'Link' in elements ? elements.Link : undefined
  const color = (percent: number) => (percent >= 90 ? '#e5484d' : percent >= 70 ? '#e8a33d' : '#4cc38a')
  const title = (text: string) => (
    <Text key={`side:t:${text}`} bold color="#d97757">
      {text}
    </Text>
  )
  const pipes = (source: 'github' | 'gitlab') => {
    const list = side.pipelines.filter(one => one.source === source)
    if (list.length === 0) {
      return [
        <Text key={`side:${source}:none`} color="#8a91a3" wrap="wrap">
          {side.at === 0 ? 'Lecture…' : side.why[source] ?? 'aucun pipeline'}
        </Text>,
      ]
    }

    return list.map((one, at) => {
      const glyph = GLYPH[one.status]
      const label = `${one.repo} · ${one.branch}`
      // Le nom ouvre le pipeline dans le navigateur, là où les liens existent.
      return (
        <Box key={`side:${source}:${at}`} flexDirection="column">
          <Box>
            <Text color={glyph.color}>{`${glyph.mark} `}</Text>
            {Link !== undefined && one.url.startsWith('https://') ? (
              <Link key={`side:${source}:l:${at}`} href={one.url} label={label} />
            ) : (
              <Text color="#d6d9e0" wrap="truncate-end">
                {label}
              </Text>
            )}
          </Box>
          <Text color="#8a91a3" wrap="truncate-end">{`  ${one.name !== '' ? `${one.name} · ` : ''}${ago(one.at, now)}`}</Text>
        </Box>
      )
    })
  }

  return (
    <Box key="side" flexDirection="column" width={SIDE_W} height={rows} paddingX={1} borderStyle="round" borderColor="#343946" overflow="hidden">
      <Box justifyContent="space-between">
        {title('Jetons')}
        <Button key="side:refresh" plain label={side.isLoading ? '…' : '↻'} onPress={onRefresh} />
      </Box>
      {side.limits.length === 0 ? (
        <Text color="#8a91a3" wrap="wrap">{side.at === 0 ? 'Lecture…' : 'aucun relevé de limite (abonnement Claude requis ; ↻ pour réessayer)'}</Text>
      ) : (
        side.limits.map(one => (
          <Box key={`side:limit:${one.kind}`} flexDirection="column">
            <Box>
              <Text color="#d6d9e0">{`${(LIMIT_NAMES[one.kind] ?? one.kind).padEnd(9)}`}</Text>
              <Text color={color(one.percent)}>{bar(one.percent, 12)}</Text>
              <Text color="#d6d9e0">{` ${Math.round(one.percent)} %`}</Text>
            </Box>
            {one.resetsAt !== undefined && <Text color="#8a91a3">{`  ${resetIn(one.resetsAt, now)}`}</Text>}
          </Box>
        ))
      )}
      {side.contextPercent !== undefined && <Text color="#8a91a3">{`Contexte de cette session : ${Math.round(side.contextPercent)} %`}</Text>}
      {side.costUsd !== undefined && <Text color="#8a91a3">{`Coût estimé de cette session : ${side.costUsd.toFixed(2)} $`}</Text>}
      <Text> </Text>
      {title('GitHub')}
      {pipes('github')}
      <Text> </Text>
      {title('GitLab')}
      {pipes('gitlab')}
    </Box>
  )
}
