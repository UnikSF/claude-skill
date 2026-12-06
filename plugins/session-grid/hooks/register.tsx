// session-grid: `/sessions` opens a full-window panel with one window per running
// Claude Code session. This module reads the registry and the transcripts,
// keeps the state, applies what the grid posts and sends messages; the grid
// itself is drawn by hooks/grid.tsx.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SessionGridQuestion, SessionGridSide } from '../types'
import type {
  SessionGridFeedback,
  SessionGridMessage,
  SessionGridOrigin,
  SessionGridProps,
  SessionGridSession,
  SessionGridStatus,
} from '../types'
import {
  COLORS,
  NO_FILTERS,
  bodyLines,
  bodyRows,
  chatWidth,
  cells,
  clean,
  cleanBlock,
  cut,
  headerRows,
  hide,
  isFiltering,
  matchesFilters,
  move,
  parseFilters,
  persistable,
  projectOptions,
  reconcile,
  show,
  toggleMaximized,
  resize,
  stretch,
  toggleMinimized,
  truncate,
  visibleIds,
  windowAt,
} from './layout'
import type { Filterable, Filters, Layout } from './layout'

const PANE = 'session-grid'
const REFRESH_MS = 2000
/** Messages kept per window, each in full up to MAX_MESSAGE characters, and the room the windows share in the grid's props. */
const HISTORY = 60
const MAX_MESSAGE = 12000
/** What an unfolded call shows: each input field, and the whole of it with its result. */
const DETAIL_FIELD = 600
const DETAIL_MAX = 2000
const PROPS_BUDGET = 90000
/** What a window keeps of the budget however many windows share it. */
const MIN_BUDGET = 300
/** How much of a transcript's end is read when the API does not give it. */
const TAIL_BYTES = 262144
/** Lines a wheel tick moves a window. */
const WHEEL_LINES = 3
/** What a pick of "all folders" is in the Select, whose values cannot be empty. */
const ALL_FOLDERS = '*'
/** How long a transcript read stays good: a busy session changes more. */
const FRESH_BUSY_MS = 4000
const FRESH_IDLE_MS = 20000
/** A session missing from the registry keeps its place in the arrangement this long. */
const GRACE_MS = 10000
const SENT_MS = 4000
const ERROR_MS = 12000
const MAX_SEND = 20000
/** The engine's list of remote and cloud sessions is asked for at most this often... */
const REMOTE_MS = 15000
/** ...and the history of one of them at most this often. */
const REMOTE_HISTORY_MS = 20000
const MAX_REMOTE = 40
const MAX_REMOTE_TEXT = 20000
/** A window of a remote or cloud session is `remote:` and what names it there. */
const REMOTE = 'remote:'
const NO_ID = 'Ni nom ni identifiant utilisable pour cette session distante : envoi désactivé.'
const SESSION_ID = /^(?:session|cse)_[A-Za-z0-9_-]{1,90}$/
const HELP =
  'Ce que vous écrivez arrive à l’autre session comme un message d’une session pair (pas comme sa propre saisie).'

const sessionsAtom = atom({ plugin: 'session-grid', key: 'sessions' } as const, [])
const layoutAtom = atom({ plugin: 'session-grid', key: 'layout' } as const, {
  order: [],
  minimized: [],
  hidden: [],
})
const feedbackAtom = atom({ plugin: 'session-grid', key: 'feedback' } as const, {})
const offlineAtom = atom({ plugin: 'session-grid', key: 'offline' } as const, 0)
/**
 * Per window, the first line shown once the person scrolled it up; no entry: it
 * follows the end. Counted from the top of the lines, not the end, so that a
 * message arriving below does not move what is being read.
 */
const scrollAtom = atom({ plugin: 'session-grid', key: 'scroll' } as const, {})
const expandedAtom = atom({ plugin: 'session-grid', key: 'expanded' } as const, {} as Record<string, string[]>)
/** Le menu de droite (side.tsx le remplit, sous la même clé). */
const sideAtom = atom({ plugin: 'session-grid', key: 'side' } as const, {
  isOpen: false,
  isLoading: false,
  at: 0,
  limits: [],
  pipelines: [],
  why: {},
} as SessionGridSide)

/** Whether the grid shows in the chat, in the band above the prompt (/sessions turns it on and off). Kept in the store. */
const bandAtom = atom({ plugin: 'session-grid', key: 'band' } as const, false)
/** What the top of the grid filters the windows by; kept in the store as `filters`. */
const filtersAtom = atom({ plugin: 'session-grid', key: 'filters' } as const, {
  status: 'all',
  origin: 'all',
  cwd: '',
  query: '',
})

type Dollar = EngineInterface

/** One live session as its file in the registry describes it. */
type Entry = {
  id: string
  name: string
  cwd: string
  status: SessionGridStatus
  startedAt: number
  updatedAt: number
  /** Its id on the Remote Control side, when it has one. */
  bridgeId: string
  /** Its id in the desktop app (`local_…`), '' when it runs elsewhere: what its claude:// link names. */
  appId: string
}

/** One remote or cloud session as the engine's ListAgents lists it. */
type RemoteRow = {
  /** The window's id: `remote:` and the session id, else the short ref, else the name. */
  key: string
  name: string
  origin: Exclude<SessionGridOrigin, 'local'>
  status: SessionGridStatus | 'offline'
  /** `session_…` / `cse_…`, or '' when the listing gave none. */
  sessionId: string
  /** Where a message goes: the id, else `Name [ref]`, else the name; '' when the row has neither id nor name. */
  to: { sessionId: string } | string
}

type Cached = { status: string; at: number; messages: SessionGridMessage[]; isUnavailable: boolean; why?: string; size?: number }

/**
 * The windows that passed the filters in force: they stay drawn while those filters hold,
 * even once they no longer match (a session that went idle under "Occupé"). A change of filters starts it over.
 */
const stuck = new Set<string>()

/** The question each local session asked and that has no answer yet, as its transcript's end says. */
const questions = new Map<string, SessionGridQuestion[]>()

/** The desktop app's id of each local session that has one. */
const appIds = new Map<string, string>()

/** The questions of an AskUserQuestion call (4 at most), undefined when its input has none. */
const questionsOf = (input: unknown): SessionGridQuestion[] | undefined => {
  const all = isRecord(input) && Array.isArray(input.questions) ? (input.questions as unknown[]) : []
  const out = all.slice(0, 4).flatMap(one => {
    if (!isRecord(one) || typeof one.question !== 'string' || !Array.isArray(one.options)) return []
    const options = (one.options as unknown[]).flatMap(o => (isRecord(o) && typeof o.label === 'string' ? [clean(o.label)] : []))

    return options.length > 0 ? [{ text: clean(one.question), options: options.slice(0, 9) }] : []
  })

  return out.length > 0 ? out : undefined
}

/**
 * A question in plain text at the end of a remote or cloud session: its last message is Claude's,
 * with a line ending in "?" and two numbered choices or more ("1. …", "2) …").
 * ponytail: a heuristic on text whose format is not known; a numbered list beside any "?" passes too.
 */
const askedIn = (messages: SessionGridMessage[]): SessionGridQuestion[] | undefined => {
  const last = messages[messages.length - 1]
  if (last === undefined || last.role !== 'assistant') return undefined
  const lines = last.text.split('\n').map(line => line.trim())
  const options = lines.flatMap(line => /^\(?(\d)[.)]\s+(.+)$/.exec(line)?.[2] ?? []).slice(0, 9)
  const text = lines.filter(line => line.endsWith('?')).pop()

  return options.length >= 2 && text !== undefined ? [{ text: clean(text), options: options.map(clean) }] : undefined
}
const shows = (filters: Filters, one: Filterable & { id: string }): boolean => stuck.has(one.id) || matchesFilters(filters, one)

/** The size of a session's transcript file, undefined when it cannot be read. */
const transcriptSize = async ($: Dollar, home: string, entry: Entry): Promise<number | undefined> => {
  try {
    const file = await transcriptFile($, home, entry)

    return file === undefined ? undefined : (await $.fs.stat(file)).size
  } catch {
    return undefined
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const basename = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? ''

/** What a user row holds that is the engine's, not the person's. */
const NOISE = /^<(command-|local-command|system-reminder|bash-|task-notification)/

function toMessage(role: unknown, text: unknown): SessionGridMessage | undefined {
  if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') return undefined
  const line = cleanBlock(text)
  if (line === '' || (role === 'user' && NOISE.test(line))) return undefined

  return { role, text: cut(line, MAX_MESSAGE) }
}

const PEER = /<cross-session-message[^>]*>\n?([\s\S]*?)\n?<\/cross-session-message>/

/** Le texte d'un message d'une autre session : en tête de tour (ligne méta) ou arrivé pendant un tour (pièce jointe). */
function peerText(row: Record<string, unknown>): string | undefined {
  const attached = isRecord(row.attachment) && row.attachment.type === 'queued_command' ? row.attachment.prompt : undefined
  const meta = row.type === 'user' && row.isMeta === true && isRecord(row.message) ? row.message.content : undefined
  const raw = typeof attached === 'string' ? attached : typeof meta === 'string' ? meta : undefined

  return raw === undefined ? undefined : PEER.exec(raw)?.[1]
}

/** The input fields that say best what a call does, in the order they are looked for. */
const SUMMARY_KEYS = ['command', 'file_path', 'pattern', 'url', 'query', 'path', 'description', 'prompt']

/** A call of a tool as one line: `Bash(npm test)`, `Read(src/a.ts)`. */
function toolMessage(tool: unknown, input: unknown, id?: unknown): SessionGridMessage | undefined {
  const name = typeof tool === 'string' ? clean(tool).slice(0, 60) : ''
  if (name === '') return undefined
  let arg = ''
  if (isRecord(input)) {
    const key = SUMMARY_KEYS.find(one => typeof input[one] === 'string' && clean(String(input[one])) !== '')
    const value = key !== undefined ? input[key] : Object.values(input).find(one => typeof one === 'string')
    arg = typeof value === 'string' ? truncate(clean(value), 80) : ''
  }

  const detail = isRecord(input)
    ? Object.entries(input)
        .map(([key, value]) => `${key}: ${cut(cleanBlock(typeof value === 'string' ? value : JSON.stringify(value) ?? ''), DETAIL_FIELD)}`)
        .join('\n')
    : ''

  return {
    role: 'tool',
    text: arg === '' ? name : `${name}(${arg})`,
    ...(typeof id === 'string' && id !== '' ? { id: id.slice(0, 120), detail: cut(detail, DETAIL_MAX) } : {}),
  }
}

/** What a call's result says, in text: a string, or the text blocks of a list. */
function resultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''

  return content.flatMap(block => (isRecord(block) && block.type === 'text' && typeof block.text === 'string' ? [block.text] : [])).join('\n')
}

let timer: { cancel: () => void } | undefined
/** Le chef qui se promène sur la grille, et son minuteur (actif tant que le panneau est là). */
let boss: Boss | undefined

let bossTimer: { cancel: () => void } | undefined
const bossTickAtom = atom({ plugin: 'session-grid', key: 'bossTick' } as const, 0)
let isRefreshing = false
let isPending = false
let isLayoutLoaded = false
let lastStored = ''
/** Whether the registry was read at least once since the pane opened. */
let hasRegistry = false
let isHostKnown = true
/** The last ListAgents answer that could be read, when it was asked, and whether one ever was. */
let remoteRows: RemoteRow[] = []
let remoteAt = -Infinity
let hasRemote = false
const lastSeen = new Map<string, number>()
const transcripts = new Map<string, Cached>()
const projectFiles = new Map<string, string>()

const nowMs = async ($: Dollar): Promise<number> => {
  try {
    return await $.clock.now()
  } catch {
    return 0
  }
}

const homeOf = async ($: Dollar): Promise<string | undefined> => {
  try {
    const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME'))

    return home ? home.replace(/[\\/]+$/, '') : undefined
  } catch {
    return undefined
  }
}

/** Every readable file of the registry; the ones that are not are skipped. */
const readRegistry = async ($: Dollar, home: string): Promise<Entry[] | null> => {
  const dir = `${home}/.claude/sessions`
  let files
  try {
    files = await $.fs.list(dir)
  } catch {
    return null
  }
  const found = await Promise.all(
    files
      .filter(file => file.kind === 'file' && /^\d+\.json$/.test(file.name))
      .map(async (file): Promise<Entry | undefined> => {
        try {
          const raw: unknown = JSON.parse(await $.fs.read(`${dir}/${file.name}`))
          if (!isRecord(raw) || typeof raw.sessionId !== 'string') return undefined
          // The id ends up in a file name: only plain characters pass.
          if (!/^[A-Za-z0-9_-]{1,100}$/.test(raw.sessionId)) return undefined
          const cwd = typeof raw.cwd === 'string' ? clean(raw.cwd) : ''
          const name = typeof raw.name === 'string' ? clean(raw.name) : ''

          return {
            id: raw.sessionId,
            name: name || basename(cwd) || raw.sessionId.slice(0, 8),
            cwd,
            status: raw.status === 'busy' || raw.status === 'idle' ? raw.status : 'unknown',
            startedAt: num(raw.startedAt),
            updatedAt: num(raw.updatedAt),
            bridgeId: typeof raw.bridgeSessionId === 'string' ? raw.bridgeSessionId.slice(0, 200) : '',
            // Only the shape the app gives: it goes into a command line.
            appId: typeof raw.hostSessionId === 'string' && /^local_[0-9a-f-]{36}$/.test(raw.hostSessionId) ? raw.hostSessionId : '',
          }
        } catch {
          return undefined
        }
      }),
  )
  const byId = new Map<string, Entry>()
  for (const entry of found) {
    const had = entry === undefined ? undefined : byId.get(entry.id)
    if (entry !== undefined && (had === undefined || entry.updatedAt >= had.updatedAt)) {
      byId.set(entry.id, entry)
    }
  }

  return [...byId.values()].sort(
    (a, b) => a.startedAt - b.startedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
}

/** The transcript file of a session: the folder is its cwd spelled with dashes, else found by looking. */
const transcriptFile = async ($: Dollar, home: string, entry: Entry): Promise<string | undefined> => {
  const known = projectFiles.get(entry.id)
  if (known !== undefined) return known
  const root = `${home}/.claude/projects`
  const guess = entry.cwd.replace(/[^A-Za-z0-9]/g, '-')
  let folders = [guess]
  try {
    const listed = await $.fs.list(root)
    folders = [guess, ...listed.filter(f => f.kind === 'dir' && f.name !== guess).map(f => f.name)]
  } catch {
    // the guess alone
  }
  for (const folder of folders) {
    const file = `${root}/${folder}/${entry.id}.jsonl`
    try {
      if (await $.fs.exists(file)) {
        projectFiles.set(entry.id, file)

        return file
      }
    } catch {
      // next folder
    }
  }

  return undefined
}

/** The end of the transcript file, parsed line by line; null when it cannot be read. */
const readTail = async ($: Dollar, home: string, entry: Entry): Promise<SessionGridMessage[] | null> => {
  try {
    const file = await transcriptFile($, home, entry)
    if (file === undefined) return null
    const { size } = await $.fs.stat(file)
    if (size <= 0) return []
    const offset = Math.max(0, size - TAIL_BYTES)
    const text = await $.fs.read(file, { offset, length: size - offset })
    const lines = text.split('\n').slice(offset > 0 ? 1 : 0)
    const out: SessionGridMessage[] = []
    /** Each call by its id, to put its result under it. */
    const calls = new Map<string, SessionGridMessage>()
    let asked: SessionGridQuestion[] | undefined
    for (const line of lines) {
      try {
        const row: unknown = JSON.parse(line)
        if (!isRecord(row) || row.isSidechain === true) continue
        // Un message envoyé depuis la grille (ou une autre session) : rangé à part par le moteur, montré comme le vôtre.
        const peer = peerText(row)
        if (peer !== undefined) {
          const message = toMessage('user', peer)
          if (message !== undefined && out[out.length - 1]?.text !== message.text) out.push(message)
          continue
        }
        if (!isRecord(row.message) || row.isMeta === true) continue
        if (row.type !== 'user' && row.type !== 'assistant') continue
        const { content } = row.message
        // Anything the person sends after a question answers it.
        if (row.type === 'user') asked = undefined
        if (!Array.isArray(content)) {
          const message = toMessage(row.type, content)
          if (message !== undefined) out.push(message)
          continue
        }
        // The text blocks and the tool calls, in the order they were written; tool results stay out.
        let texts: string[] = []
        let at = 0
        const flush = () => {
          const message = toMessage(row.type, texts.join('\n'))
          if (message !== undefined) out.push(message)
          texts = []
        }
        for (const block of content as unknown[]) {
          if (!isRecord(block)) continue
          at++
          if (block.type === 'text' && typeof block.text === 'string') texts.push(block.text)
          else if (block.type === 'thinking' && row.type === 'assistant' && typeof block.thinking === 'string') {
            // La réflexion, repliée en une ligne comme dans une session.
            const thought = cleanBlock(block.thinking)
            if (thought === '') continue
            flush()
            out.push({ role: 'thinking', id: `${typeof row.uuid === 'string' ? row.uuid.slice(0, 80) : out.length}:${at}`, text: cut(thought, MAX_MESSAGE) })
          } else if (block.type === 'tool_use' && row.type === 'assistant') {
            const found = block.name === 'AskUserQuestion' ? questionsOf(block.input) : undefined
            if (found !== undefined) asked = found
            flush()
            const call = toolMessage(block.name, block.input, block.id)
            if (call !== undefined) {
              out.push(call)
              if (call.id !== undefined) calls.set(call.id, call)
            }
          } else if (block.type === 'tool_result' && typeof block.tool_use_id === 'string') {
            // Le résultat va sous l'appel, visible quand on le déplie.
            const call = calls.get(block.tool_use_id.slice(0, 120))
            const result = cleanBlock(resultText(block.content))
            if (call !== undefined && result !== '') {
              call.detail = cut(`${call.detail ?? ''}\n── ${block.is_error === true ? '⚠ erreur' : 'résultat'} ──\n${cut(result, DETAIL_MAX)}`.trim(), DETAIL_MAX * 2)
            }
          }
        }
        flush()
      } catch {
        // a line that is no JSON is skipped
      }
    }

    if (asked === undefined) questions.delete(entry.id)
    else questions.set(entry.id, asked)

    return out.slice(-HISTORY)
  } catch {
    return null
  }
}

/** The newest messages of a session: the end of its file first, the API when the file gives none. */
const readHistory = async (
  $: Dollar,
  home: string,
  entry: Entry,
  isHost: boolean,
): Promise<{ messages: SessionGridMessage[]; isUnavailable: boolean }> => {
  let tail: SessionGridMessage[] | null = null
  if (!isHost) tail = await readTail($, home, entry)
  if (tail !== null && tail.length > 0) return { messages: tail, isUnavailable: false }
  // Reading a whole transcript through the API is the dearer way: it comes second.
  try {
    let rows
    if (!isHost) rows = await $.session.messages({ id: entry.id })
    else {
      try {
        rows = await $.session.messages({ last: HISTORY * 4 })
      } catch {
        rows = await $.session.messages()
      }
    }
    if (Array.isArray(rows)) {
      // A row's text, then its tool calls.
      const messages = rows
        .flatMap(row => [
          toMessage(row.role, row.text),
          ...(Array.isArray(row.toolUses) ? row.toolUses : []).map(use => toolMessage(use.tool, use.input)),
        ])
        .filter((m): m is SessionGridMessage => m !== undefined)

      return { messages: messages.slice(-HISTORY), isUnavailable: false }
    }
  } catch {
    // the file's end, if it gave anything
  }
  if (isHost) tail = await readTail($, home, entry)

  return tail === null ? { messages: [], isUnavailable: true } : { messages: tail, isUnavailable: false }
}

const kindOf = (type: string): RemoteRow['origin'] | undefined => {
  const low = type.toLowerCase()

  return low.includes('remote') ? 'remote' : low.includes('cloud') ? 'cloud' : undefined
}

/** One row of the listing, or nothing when it is no remote or cloud session or has no name to go by. */
function remoteRow(name: unknown, ref: unknown, id: unknown, type: unknown, status: unknown): RemoteRow | undefined {
  const origin = typeof type === 'string' ? kindOf(type) : undefined
  if (origin === undefined) return undefined
  const text = (value: unknown, max: number) => (typeof value === 'string' ? truncate(clean(value), max) : '')
  const sessionId = SESSION_ID.test(text(id, 100)) ? text(id, 100) : ''
  const shortRef = /^[A-Za-z0-9_-]{1,100}$/.test(text(ref, 101)) ? text(ref, 100) : ''
  const label = text(name, 80) || shortRef || sessionId.slice(0, 12)
  const key = sessionId || shortRef || label.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  if (label === '' || key === '') return undefined
  const word = text(status, 30).toLowerCase()
  // The name is the address SendMessage knows, with ` [ref]` where the name alone may not do.
  const plain = typeof name === 'string' ? clean(name).slice(0, 200) : ''
  const to = sessionId !== '' ? { sessionId } : plain === '' ? '' : shortRef === '' ? plain : `${plain} [${shortRef}]`

  return {
    key: `${REMOTE}${key}`,
    name: label,
    origin,
    status: word === 'offline' ? 'offline' : word === 'running' || word === 'busy' ? 'busy' : word === 'idle' ? 'idle' : 'unknown',
    sessionId,
    to,
  }
}

/** The rows of a ListAgents answer: its sections first, else its listing text line by line; null when it says nothing readable. */
function parseRemote(ran: { text?: unknown; result?: unknown }): RemoteRow[] | null {
  const { result } = ran
  const found: RemoteRow[] = []
  let isReadable = false
  if (isRecord(result) && Array.isArray(result.sections)) {
    isReadable = true
    for (const section of result.sections) {
      if (!isRecord(section) || !Array.isArray(section.rows)) continue
      for (const row of section.rows.slice(0, 500)) {
        const one = isRecord(row) ? remoteRow(row.name, row.ref, row.id, row.type, row.status) : undefined
        if (one !== undefined) found.push(one)
      }
    }
  }
  const listing = isRecord(result) && typeof result.listing === 'string' ? result.listing : ran.text
  if (found.length === 0 && typeof listing === 'string') {
    isReadable = true
    // "  Name [ref]  ·  Remote Control  ·  running  ·  more"
    for (const line of listing.slice(0, 100000).split('\n').slice(0, 500)) {
      const [head = '', type = '', status = ''] = line.split('·')
      const named = /^(.*?)\s*\[([^\]]{1,100})\]\s*$/.exec(head.trim())
      const id = /(?:session|cse)_[A-Za-z0-9_-]{1,90}/.exec(line)?.[0]
      const one = remoteRow(named?.[1] ?? head, named?.[2], id, type.trim(), status.trim())
      if (one !== undefined) found.push(one)
    }
  }

  return isReadable ? found.filter((one, at) => found.findIndex(other => other.key === one.key) === at) : null
}

/** Why the remote and cloud sessions could not be listed ('' : they could). */
let remoteWhy = ''

/** The engine's list of remote and cloud sessions, asked again after REMOTE_MS; a failed ask keeps the last list. */
const listRemote = async ($: Dollar, now: number): Promise<void> => {
  if (now > 0 ? now - remoteAt < REMOTE_MS : remoteAt !== -Infinity) return
  remoteAt = now
  try {
    const ran = await $.tool.call({ tool: 'ListAgents' })
    const rows = typeof ran.deny === 'string' || ran.isError === true ? null : parseRemote(ran)
    if (rows === null) {
      remoteWhy = typeof ran.deny === 'string' ? `refusé (${clean(ran.deny).slice(0, 80)})` : 'réponse illisible'
      return
    }
    remoteRows = rows
    hasRemote = true
    remoteWhy = ''
  } catch (error) {
    // the last list stays; the summary says why there is none
    const why = error instanceof Error ? error.message : String(error)
    remoteWhy = /no tool named/i.test(why) ? 'pas d’outil ListAgents dans cette session' : clean(why).slice(0, 80)
  }
}

const normalized = (id: string): string => id.replace(/^(?:session|cse)_/, '')

/** The remote windows to draw (the local sessions' own are left out) and how many are offline. */
const remoteShown = (rows: RemoteRow[], local: Entry[]): { shown: RemoteRow[]; offline: number } => {
  const mine = rows.filter(
    row =>
      !local.some(
        entry =>
          (row.sessionId !== '' && entry.bridgeId !== '' && normalized(entry.bridgeId) === normalized(row.sessionId)) ||
          entry.name === row.name,
      ),
  )

  return {
    shown: mine.filter(row => row.status !== 'offline').slice(0, MAX_REMOTE),
    offline: mine.filter(row => row.status === 'offline').length,
  }
}

/** What `$.session.send` is given for each remote window drawn, as of the last reading. */
const remoteTo = new Map<string, RemoteRow['to']>()

/** "User: …" / "Assistant: …" lines become messages; any other line goes on the message before it. */
function cloudMessages(text: string): SessionGridMessage[] {
  const rows: { role: 'user' | 'assistant'; text: string }[] = []
  for (const raw of text.slice(-MAX_REMOTE_TEXT).split('\n')) {
    const line = clean(raw)
    if (line === '') continue
    const said = /^[*#\s[]*(user|human|you|assistant|claude)[\]*\s]*[:>]\s*(.*)$/i.exec(line)
    const last = rows[rows.length - 1]
    if (said !== null) {
      rows.push({ role: /^(user|human|you)$/i.test(said[1] ?? '') ? 'user' : 'assistant', text: said[2] ?? '' })
    } else if (last !== undefined) last.text = `${last.text}\n${line}`.trim().slice(0, MAX_MESSAGE * 2)
    else rows.push({ role: 'assistant', text: line })
  }

  return rows
    .map(row => toMessage(row.role, row.text))
    .filter((m): m is SessionGridMessage => m !== undefined)
    .slice(-HISTORY)
}

/** The newest lines of a remote or cloud session, through the engine's ReadCloudSession (best effort). */
const readRemote = async (
  $: Dollar,
  row: RemoteRow,
): Promise<{ messages: SessionGridMessage[]; isUnavailable: boolean; why?: string }> => {
  // ponytail: la raison du refus est affichée telle quelle dans la fenêtre, pour voir ce qui bloque.
  const failed = (why: unknown) => ({ messages: [], isUnavailable: true, why: clean(String(why ?? '')).slice(0, 160) })
  try {
    const ran = await $.tool.call({ tool: 'ReadCloudSession', session_id: row.sessionId || row.name })
    const { result } = ran
    if (typeof ran.deny === 'string') return failed(`refusé (${ran.deny})`)
    if (!isRecord(result)) return failed(ran.isError === true ? 'erreur de lecture' : 'réponse vide')
    if (ran.isError === true || result.ok !== true || typeof result.text !== 'string') return failed(result.text ?? 'erreur de lecture')

    return { messages: cloudMessages(result.text), isUnavailable: false }
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error)
    // Sans outil de lecture des sessions distantes (ReadCloudSession), rien ne lit une session d'une autre machine.
    if (/no tool named/i.test(why)) return failed('cette session tourne ailleurs et cette session-ci n’a pas d’outil pour lire son historique ; vous pouvez quand même lui écrire')
    return failed(why)
  }
}

const store = async ($: Dollar, layout: Layout): Promise<void> => {
  const json = JSON.stringify(persistable(layout))
  if (json === lastStored) return
  try {
    await $.store.set('layout', persistable(layout))
    lastStored = json
  } catch {
    // the arrangement is kept in memory; the next change tries again
  }
}

/** The newest messages that fit `budget` characters; the oldest fall first. */
const fit = (messages: SessionGridMessage[], budget: number): SessionGridMessage[] => {
  const out: SessionGridMessage[] = []
  let used = 0
  for (const message of [...messages].reverse()) {
    const size = message.text.length + (message.detail?.length ?? 0) + 8
    if (out.length > 0 && used + size > budget) break
    // Not even the newest one may take more than the budget.
    out.unshift(out.length === 0 && size > budget ? { ...message, text: cut(message.text, Math.max(40, budget - 20)) } : message)
    used += size
  }

  return out
}

/** The ids the arrangement keeps: the live ones, and those missing for less than the grace. */
const keptIds = (ids: string[], layout: Layout, now: number): string[] => [
  ...ids,
  ...layout.order.filter(id => !ids.includes(id) && now > 0 && now - (lastSeen.get(id) ?? -Infinity) < GRACE_MS),
]

const refreshOnce = async ($: Dollar): Promise<void> => {
  // A pane that is gone takes the timer with it, whoever closed it.
  try {
    if (timer !== undefined && !(await read($, bandAtom)) && !(await $.ui.panes()).some(pane => pane.id === PANE)) {
      timer.cancel()
      timer = undefined
      bossTimer?.cancel()
      bossTimer = undefined

      return
    }
  } catch {
    // not knowing is not a reason to stop
  }
  const home = await homeOf($)
  let entries: Entry[] = []
  if (home !== undefined) {
    const listed = await readRegistry($, home)
    // A registry that cannot be read this time changes nothing, once it has been read.
    if (listed === null && hasRegistry) return
    if (listed !== null) hasRegistry = true
    entries = listed ?? []
  }
  const ids = entries.map(entry => entry.id)
  let hostId = ''
  try {
    hostId = await $.session.id()
    isHostKnown = true
  } catch {
    // without it nothing is sent: a session might be written to itself
    isHostKnown = false
  }
  const now = await nowMs($)
  // Before the arrangement is read, so that a saved remote window finds its session.
  await listRemote($, now)
  const { shown, offline } = remoteShown(remoteRows, entries)
  const allIds = [...ids, ...shown.map(row => row.key)]
  remoteTo.clear()
  for (const row of shown) remoteTo.set(row.key, row.to)
  for (const id of allIds) lastSeen.set(id, now)
  // While no listing was ever read, the saved remote windows are kept, not forgotten.
  const pinned = (list: unknown): string[] =>
    hasRemote || !Array.isArray(list)
      ? []
      : list.filter((id): id is string => typeof id === 'string' && id.startsWith(REMOTE) && !allIds.includes(id))

  // The arrangement is written from what it holds when it is written: a click that
  // came while the history was read must not be undone.
  let layout: Layout
  if (!isLayoutLoaded) {
    let saved: unknown
    try {
      saved = await $.store.get('layout')
    } catch {
      saved = undefined
    }
    isLayoutLoaded = true
    lastStored = JSON.stringify(saved ?? null)
    // The filters come with the arrangement; what is not their shape is no filter.
    let savedFilters: unknown
    try {
      savedFilters = await $.store.get('filters')
    } catch {
      savedFilters = undefined
    }
    await update($, filtersAtom, () => parseFilters(savedFilters))
    const keep = pinned(isRecord(saved) ? saved.order : undefined)
    for (const id of keep) lastSeen.set(id, now)
    layout = await update($, layoutAtom, () => reconcile(saved, [...allIds, ...keep]))
    // An unreadable registry must not wipe what was saved.
    if (allIds.length > 0) await store($, layout)
  } else {
    const had = await read($, layoutAtom)
    for (const id of pinned(had.order)) lastSeen.set(id, now)
    layout = had
    if (!same(had, reconcile(had, keptIds(allIds, had, now)))) {
      layout = await update($, layoutAtom, cur => reconcile(cur, keptIds(allIds, cur, now)))
      if (allIds.length > 0) await store($, layout)
    }
  }

  // Only the windows the filters let through are drawn, so only those are read.
  const filters = await read($, filtersAtom)
  const facts = new Map<string, Filterable>()
  appIds.clear()
  for (const entry of entries) {
    facts.set(entry.id, { name: entry.name, cwd: entry.cwd, status: entry.status, origin: 'local' })
    if (entry.appId !== '') appIds.set(entry.id, entry.appId)
  }
  for (const one of shown) {
    facts.set(one.key, { name: one.name, cwd: '', status: one.status === 'offline' ? 'unknown' : one.status, origin: one.origin })
  }
  const passes = (id: string) => {
    const fact = facts.get(id)

    if (fact === undefined || stuck.has(id)) return true
    if (!matchesFilters(filters, fact)) return false
    stuck.add(id)

    return true
  }
  const wanted = new Set(
    layout.maximized !== undefined && passes(layout.maximized)
      ? [layout.maximized]
      : visibleIds(layout).filter(id => passes(id) && !layout.minimized.includes(id)),
  )
  // The windows share what the props can hold: each keeps its newest messages that fit its part.
  const budget = Math.max(MIN_BUDGET, Math.floor(PROPS_BUDGET / Math.max(1, wanted.size)))
  const withHistory = (row: SessionGridSession, got: Cached | undefined): SessionGridSession => ({
    ...row,
    messages: fit(got?.messages ?? [], budget),
    isHistoryUnavailable: got?.isUnavailable ?? false,
    ...(got?.why ? { historyWhy: got.why } : {}),
    ...(questions.has(row.id) ? { questions: questions.get(row.id) } : {}),
  })
  const remoteWindows = await Promise.all(
    shown.map(async (one): Promise<SessionGridSession> => {
      const row: SessionGridSession = {
        id: one.key,
        name: one.name,
        cwd: '',
        status: one.status === 'offline' ? 'unknown' : one.status,
        isHost: false,
        messages: [],
        isHistoryUnavailable: false,
        origin: one.origin,
        sendNote: one.to === '' ? NO_ID : '',
      }
      if (!wanted.has(one.key)) return row
      let got = transcripts.get(one.key)
      if (got === undefined || (now > 0 && now - got.at >= REMOTE_HISTORY_MS)) {
        const history = await readRemote($, one)
        got = { status: one.status, at: now, messages: history.messages, isUnavailable: history.isUnavailable, why: history.why }
        transcripts.set(one.key, got)
        const asked = askedIn(history.messages)
        if (asked === undefined) questions.delete(one.key)
        else questions.set(one.key, asked)
      }

      return withHistory(row, got)
    }),
  )
  const localWindows = await Promise.all(
    entries.map(async (entry): Promise<SessionGridSession> => {
      const isHost = entry.id === hostId
      const row: SessionGridSession = {
        id: entry.id,
        name: entry.name,
        cwd: entry.cwd,
        status: entry.status,
        isHost,
        messages: [],
        isHistoryUnavailable: false,
        origin: 'local',
        sendNote: '',
      }
      if (!wanted.has(entry.id) || home === undefined) return row
      // A status that changed or a read too old: read again.
      const cached = transcripts.get(entry.id)
      const fresh = entry.status === 'busy' ? FRESH_BUSY_MS : FRESH_IDLE_MS
      let got = cached
      // The file grew: a message was written, it shows at the next tick whatever the status says.
      const size = await transcriptSize($, home, entry)
      const grew = size !== undefined && cached?.size !== undefined && size !== cached.size
      if (cached === undefined || grew || cached.status !== entry.status || now === 0 || now - cached.at >= fresh) {
        const history = await readHistory($, home, entry, isHost)
        got = { status: entry.status, at: now, messages: history.messages, isUnavailable: history.isUnavailable, size }
        transcripts.set(entry.id, got)
      }

      return withHistory(row, got)
    }),
  )
  const rows = [...localWindows, ...remoteWindows]
  for (const id of [...transcripts.keys()]) if (!allIds.includes(id)) transcripts.delete(id)
  for (const id of [...questions.keys()]) if (!allIds.includes(id)) questions.delete(id)

  const kept = new Set(keptIds(allIds, layout, now))
  const expire = (all: Record<string, SessionGridFeedback>): Record<string, SessionGridFeedback> => {
    const out: Record<string, SessionGridFeedback> = {}
    for (const [id, fb] of Object.entries(all)) {
      if (!kept.has(id)) continue
      const limit = fb.state === 'sent' ? SENT_MS : ERROR_MS
      out[id] = fb.state !== 'none' && now > 0 && now - fb.at >= limit ? { ...fb, state: 'none', reason: '' } : fb
    }

    return out
  }

  // A value is written only when it changed: every write redraws the pane. The
  // feedback is changed from what it holds when written, as a send may have set it.
  const had = await read($, feedbackAtom)
  if (!same(had, expire(had))) await update($, feedbackAtom, expire)
  if (!same(await read($, sessionsAtom), rows)) await update($, sessionsAtom, () => rows)
  if ((await read($, offlineAtom)) !== offline) await update($, offlineAtom, () => offline)
  // A window that is gone has no place to keep.
  const scrolled = await read($, scrollAtom)
  if (Object.keys(scrolled).some(id => !kept.has(id))) {
    await update($, scrollAtom, all => Object.fromEntries(Object.entries(all).filter(([id]) => kept.has(id))))
  }
}

/** Nothing leaves it; a call while one runs asks for one more pass after it. */
const refresh = async ($: Dollar): Promise<void> => {
  // Le tableau de bord se relit tout seul chaque minute, même quand rien d'autre ne redessine la grille.
  try {
    if (isStale(await read($, sideAtom), await $.clock.now())) void refreshSide($, await read($, sessionsAtom))
  } catch {
    // la prochaine passe réessaie
  }
  if (isRefreshing) {
    isPending = true

    return
  }
  isRefreshing = true
  try {
    do {
      isPending = false
      await refreshOnce($)
    } while (isPending)
  } catch {
    // the next tick tries again
  } finally {
    isRefreshing = false
  }
}

const WAIT_NOTE_MS = 5000
const WAITING = 'Autorisation en attente dans la conversation /sessions : fermez la grille pour l’accepter'

const setFeedback = async ($: Dollar, id: string, state: 'sent' | 'error', reason: string) => {
  const at = await nowMs($)
  await update($, feedbackAtom, all => {
    const clears = all[id]?.clears ?? 0

    return { ...all, [id]: { clears: state === 'sent' ? clears + 1 : clears, state, reason, at } }
  })
}

const send = async ($: Dollar, session: SessionGridSession, raw: unknown): Promise<void> => {
  if (typeof raw !== 'string' || raw.trim() === '') return
  if (session.isHost) return setFeedback($, session.id, 'error', 'Une session ne s’écrit pas à elle-même.')
  if (!isHostKnown) return setFeedback($, session.id, 'error', 'Session hôte inconnue : envoi désactivé.')
  if (raw.length > MAX_SEND) return setFeedback($, session.id, 'error', 'Message trop long.')
  const to = session.origin === 'local' ? { sessionId: session.id } : remoteTo.get(session.id)
  if (to === undefined || to === '') return setFeedback($, session.id, 'error', session.sendNote || NO_ID)
  let reason = ''
  let isDelivered = false
  let isDone = false
  // Un envoi vers une session distante peut attendre une autorisation : elle s'affiche dans la conversation
  // de /sessions, cachée derrière la grille plein écran. Sans réponse après quelques secondes, on le dit.
  void $.clock
    .sleep(WAIT_NOTE_MS)
    .then(() => (isDone ? undefined : setFeedback($, session.id, 'error', WAITING)))
    .catch(() => undefined)
  try {
    const result = await $.session.send({ to, text: raw.trim() })
    isDone = true
    isDelivered = result.isDelivered
    reason = result.isDelivered ? '' : clean(result.reason ?? '')
  } catch (error) {
    isDone = true
    reason = clean(error instanceof Error ? error.message : String(error))
  }

  return setFeedback($, session.id, isDelivered ? 'sent' : 'error', isDelivered ? '' : reason || 'Envoi refusé.')
}

/**
 * The size of the grid's region as the pane last drew it, and the rows of the
 * pane above it: what the windows' cells are worked out from, here as in the grid.
 */
const geom = { columns: 0, rows: 0, header: 0 }

/** Where each window sits in the region, as the grid lays them out: the ones the filters let through only. */
const placed = (sessions: SessionGridSession[], layout: Layout, filters: Filters) => {
  const drawn = sessions.filter(one => shows(filters, one))
  const visible = visibleIds(layout).filter(id => drawn.some(one => one.id === id))
  const maximized = layout.maximized !== undefined && visible.includes(layout.maximized) ? layout.maximized : undefined

  return { maximized, laid: cells(visible, geom.columns, geom.rows, layout.minimized, maximized, layout.sizes, layout.perLine) }
}

/** Moves a window's lines by `by` (negative: toward the start) or to the end, where it follows again. */
const scrollWindow = async ($: Dollar, id: string, by: number | 'end'): Promise<void> => {
  const sessions = await read($, sessionsAtom)
  const layout = await read($, layoutAtom)
  const { maximized, laid } = placed(sessions, layout, await read($, filtersAtom))
  const at = laid.find(one => one.id === id)
  const session = sessions.find(one => one.id === id)
  if (at === undefined || session === undefined || (layout.minimized.includes(id) && maximized !== id)) return
  const lines = bodyLines(session.messages, chatWidth(at.w), (await read($, expandedAtom))[id]).length
  const max = Math.max(0, lines - bodyRows(at.h, !(session.isHost || session.sendNote !== '')))
  const had = (await read($, scrollAtom))[id]
  const top = by === 'end' ? max : Math.min(max, Math.max(0, Math.min(had ?? max, max) + by))
  const next = top >= max ? undefined : top
  if (next === had) return
  await update($, scrollAtom, all => {
    const rest = Object.fromEntries(Object.entries(all).filter(([one]) => one !== id))

    return next === undefined ? rest : { ...rest, [id]: next }
  })
}

/** Changes some of the filters, keeps them, and reads the windows that may now show. `patch` is untrusted. */
const setFilters = async ($: Dollar, patch: unknown): Promise<void> => {
  const had = await read($, filtersAtom)
  const next = parseFilters({ ...had, ...(isRecord(patch) ? patch : {}) })
  if (same(had, next)) return
  stuck.clear()
  await update($, filtersAtom, () => next)
  try {
    await $.store.set('filters', next)
  } catch {
    // they stay in memory; the next change tries again
  }
  await refresh($)
}

/** La disposition choisie : `perLine` fenêtres par rangée (1 : en lignes, 12 : en colonnes), 0 : automatique. */
const arrange = async ($: Dollar, perLine: number): Promise<void> => {
  const layout = await read($, layoutAtom)
  const { perLine: _had, sizes: _sizes, ...base } = layout
  // Les rangées changent : les étirements d'avant n'y ont plus de sens.
  const next: Layout = perLine >= 1 && perLine <= 12 ? { ...base, perLine } : base
  if (same(next, layout)) return
  await update($, layoutAtom, () => next)
  await store($, next)
}

/** Opens a session in the desktop app through its claude:// link, by the system's own opener. */
const openInApp = async ($: Dollar, id: string): Promise<void> => {
  const appId = appIds.get(id)
  if (appId === undefined) return setFeedback($, id, 'error', 'Cette session n’est pas dans l’app : pas de lien.')
  const url = `claude://claude.ai/epitaxy/${appId}`
  try {
    const { sysname } = await $.session.machine()
    const argv = /windows/i.test(sysname) ? ['explorer.exe', url] : /darwin/i.test(sysname) ? ['open', url] : ['xdg-open', url]
    // explorer.exe answers 1 even when it opened the link: the exit code says nothing.
    await $.process.run(argv, { timeoutMs: 10000 })
  } catch (error) {
    return setFeedback($, id, 'error', `Ouverture impossible : ${clean(error instanceof Error ? error.message : String(error))}`)
  }
}

/** What the grid, or a button of the top bar, asks for. `data` is untrusted. */
const act = async ($: Dollar, data: unknown): Promise<void> => {
  if (!isRecord(data) || typeof data.type !== 'string' || typeof data.id !== 'string') return
  const { id } = data
  const session = (await read($, sessionsAtom)).find(one => one.id === id)
  if (session === undefined) return
  // Le chef de la grille vient de fouetter cette fenêtre : le claquement.
  if (data.type === 'whip') return whip($, await $.clock.now())
  if (data.type === 'send') return send($, session, data.text)
  if (data.type === 'open') return openInApp($, id)
  if (data.type === 'expand') {
    // Déplier ou replier un appel ou une réflexion ; `key` vient de la grille, non fiable.
    const { key } = data
    if (typeof key !== 'string' || key === '' || key.length > 200) return
    await update($, expandedAtom, all => {
      const now = all[id] ?? []
      const next = now.includes(key) ? now.filter(one => one !== key) : [...now, key].slice(-50)

      return { ...all, [id]: next }
    })
    return
  }
  if (data.type === 'scroll') {
    if (data.to === 'end') return scrollWindow($, id, 'end')
    // La ligne du haut choisie par la grille, qui connaît sa propre hauteur.
    if (typeof data.top === 'number' && Number.isInteger(data.top) && data.top >= 0 && data.top <= 100000) {
      const top = data.top
      await update($, scrollAtom, all => ({ ...all, [id]: top }))
      return
    }
    if (typeof data.by === 'number' && Number.isFinite(data.by)) {
      return scrollWindow($, id, Math.max(-100000, Math.min(100000, Math.round(data.by))))
    }

    return
  }
  const layout = await read($, layoutAtom)
  let next: Layout = layout
  if (data.type === 'minimize') next = toggleMinimized(layout, id)
  else if (data.type === 'maximize') next = toggleMaximized(layout, id)
  else if (data.type === 'resize') {
    // `dw`, `dh` viennent de la grille, non fiables : seul leur signe compte.
    const sign = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.sign(value) : 0)
    next = resize(layout, id, sign(data.dw), sign(data.dh))
  } else if (data.type === 'stretch') {
    // Le coin bas-droit tiré jusqu'au pointeur : `w`, `h` en cases, non fiables.
    const { w, h, columns, rows } = data
    const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2000
    if (typeof w !== 'number' || typeof h !== 'number' || !isCount(columns) || !isCount(rows)) return
    const sessions = await read($, sessionsAtom)
    const filters = await read($, filtersAtom)
    const shown = visibleIds(layout).filter(one => sessions.some(session => session.id === one && shows(filters, session)))
    if (layout.maximized !== undefined && shown.includes(layout.maximized)) return
    const laid = cells(shown, columns, rows, layout.minimized, undefined, layout.sizes, layout.perLine)
    next = stretch(layout, laid, id, w, h, columns, rows)
  } else if (data.type === 'hide') next = hide(layout, id)
  else if (data.type === 'show') next = show(layout, id)
  else if (data.type === 'move') {
    const { toId } = data
    if (typeof toId !== 'string' || toId === id || layout.hidden.includes(toId)) return
      if (!(await read($, sessionsAtom)).some(one => one.id === toId)) return
    const to = layout.order.indexOf(toId)
    if (to >= 0) next = move(layout, id, to)
  } else return
  if (same(next, layout)) return
  await update($, layoutAtom, () => next)
  await store($, next)
  // A window just shown or opened up has no history yet.
  await refresh($)
}

/**
 * Starts the refresh timer when none runs. A module reloaded (/reload-plugins, an update)
 * finds its pane still up but its timer gone: the pane's next draw starts it again.
 */
const ensureTimer = ($: Dollar): void => {
  if (timer !== undefined) return
  timer = $.clock.every(REFRESH_MS, () => {
    void refresh($)
  })
}

/** Opens the grid's pane afresh: one timer, the arrangement read again from the store. */
const openGrid = async ($: Dollar, placement: 'full' | 'widget'): Promise<void> => {
  timer?.cancel()
  timer = undefined
  isLayoutLoaded = false
  hasRegistry = false
  remoteRows = []
  remoteAt = -Infinity
  hasRemote = false
  lastSeen.clear()
  stuck.clear()
  await refresh($)
  await $.ui.open({ id: PANE, title: 'Sessions', placement, closeOnEscape: true })
  ensureTimer($)
}

/** Un pas du chef ; au claquement, le coup de fouet (son, compteurs, scène). */
const stepChef = async ($: Dollar): Promise<void> => {
  if (geom.columns <= 0 || (await isWhipOff($))) return
  const { laid } = placed(await read($, sessionsAtom), await read($, layoutAtom), await read($, filtersAtom))
  const { boss: next, cracked } = stepBoss(boss ?? newBoss(geom.columns, geom.rows), laid, geom.columns, geom.rows, Math.random)
  boss = next
  if (cracked !== null) await whip($, await $.clock.now())
  await update($, bossTickAtom, n => n + 1)
}

/** Le chef et les buddies, en Svg par-dessus la grille (le module Client n'a que du texte) ; null sans Svg ou /whip off. */
const drawChef = async ($: Dollar, e: Drawable) => {
  const elements = $.ui.resolve(e)
  if (!('Svg' in elements) || (await isWhipOff($))) return null
  const { Box, Svg, Text } = elements
  const tick = await read($, bossTickAtom)
  bossTimer ??= $.clock.every(TICK_MS, () => void stepChef($).catch(() => {}))
  const sessions = await read($, sessionsAtom)
  const { laid } = placed(sessions, await read($, layoutAtom), await read($, filtersAtom))
  const b = boss
  const hurt = whippedOf(b)
  const buddies = laid.map(c => {
    const at = buddySpot(c)
    const one = sessions.find(s => s.id === c.id)
    // veille, réflexion, question en attente, état inconnu ; le coup de fouet passe avant tout
    const mood: BuddyMood =
      hurt?.id === c.id ? 'ouch'
      : (one?.questions?.length ?? 0) > 0 ? 'ask'
      : one?.status === 'busy' ? 'think'
      : one?.status === 'idle' ? 'sleep'
      : 'unknown'

    return (
      <Box key={`buddy:${c.id}`} position="absolute" top={at.y} left={at.x}>
        <Svg source={buddySvg(mood, Math.floor(tick / 3))} alt="Le buddy de la session" width={BUDDY_PX * BUDDY_SCALE} height={BUDDY_PX * BUDDY_SCALE} />
      </Box>
    )
  })
  if (b === undefined || laid.length === 0) return buddies
  const bubbleW = b.say.length + 2
  const bubbleLeft = Math.max(0, Math.min(geom.columns - bubbleW - 1, b.x - Math.floor(bubbleW / 2) + 4))
  const isBubbleBelow = b.y < 3

  return [
    ...buddies,
    <Box key="chef" position="absolute" top={b.y} left={b.x}>
      <Svg
        source={chefSvg(isMouthOpen(b), whipPose(b), !b.isFacingLeft)}
        alt="Monsieur Loyal, le chef"
        width={CHEF_W * TINY_SCALE}
        height={CHEF_H * TINY_SCALE}
      />
    </Box>,
    hurt !== null && (
      <Box key="crack" position="absolute" top={Math.max(0, b.y - 1)} left={b.x + 6}>
        <Text bold color="#1b1200" backgroundColor="#ffd21f">{' CRACK! '}</Text>
      </Box>
    ),
    b.phase === 'talk' && (
      <Box key="say" position="absolute" top={isBubbleBelow ? b.y + BOSS_H : b.y - 2} left={bubbleLeft} flexDirection="column">
        {isBubbleBelow && <Text color="#ffffff">{`${' '.repeat(Math.max(1, b.x + 3 - bubbleLeft))}▲`}</Text>}
        <Text bold color="#111111" backgroundColor="#ffffff">{` ${b.say} `}</Text>
        {!isBubbleBelow && <Text color="#ffffff">{`${' '.repeat(Math.max(1, b.x + 3 - bubbleLeft))}▼`}</Text>}
      </Box>
    ),
  ]
}

/** What the grid is drawn in: the full pane, or the band above the prompt. */
type Drawable = Parameters<Dollar['ui']['resolve']>[0]

/** The grid, its filters and its windows, `columns` by `rows`; `placement` as the pane's props say it. */
const drawGrid = async ($: Dollar, e: Drawable, columns: number, rows: number, placement: string) => {
  const elements = $.ui.resolve(e)
  const { Box, Text, Button, Select, Input } = elements
  if (timer === undefined) {
    ensureTimer($)
    void refresh($)
  }
  const sessions = await read($, sessionsAtom)
  const layout = await read($, layoutAtom)
  const feedback = await read($, feedbackAtom)
  const filters = await read($, filtersAtom)
  const isFilter = isFiltering(filters)
  const matching = sessions.filter(one => shows(filters, one))
  // The hidden windows are the person's choice: the filters do not touch them.
  const hidden = sessions.filter(one => layout.hidden.includes(one.id))
  const visible = visibleIds(layout).flatMap(id => matching.find(one => one.id === id) ?? [])
  const count = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`
  const offline = await read($, offlineAtom)
  const total = count(sessions.length, 'session')
  const summary = `${isFilter ? `${count(visible.length, 'affichée')} / ` : ''}${total} · ${count(hidden.length, 'masquée')}${offline > 0 ? ` · ${offline} hors ligne` : ''}${remoteWhy !== '' ? ` · Remote/Cloud indisponibles : ${remoteWhy}` : ''}`
  if (placement !== 'full' && placement !== 'dock' && placement !== 'inline') {
    return <Text>{summary}</Text>
  }

  const grid: SessionGridProps = {
    sessions: visible,
    minimized: layout.minimized,
    sizes: layout.sizes ?? {},
    ...(layout.perLine === undefined ? {} : { perLine: layout.perLine }),
    maximized: layout.maximized !== undefined && visible.some(one => one.id === layout.maximized) ? layout.maximized : null,
    feedback,
    scroll: await read($, scrollAtom),
    expanded: await read($, expandedAtom),
  }
  // Le menu de droite (jetons, pipelines) prend sa largeur à la grille, s'il reste de la place.
  const side = await read($, sideAtom)
  const now = await $.clock.now()
  if (isStale(side, now)) void refreshSide($, sessions)
  const hasSide = side.isOpen && columns >= SIDE_W + 40
  geom.columns = hasSide ? columns - SIDE_W : columns
  geom.header = headerRows(columns, hidden.length > 0)
  geom.rows = rows - geom.header
  let body = (
    <Text color={COLORS.dim}>
      Aucune session en cours (le registre des sessions est vide ou introuvable).
    </Text>
  )
  if (sessions.length > 0 && visible.length === 0) {
    body =
      isFilter && matching.length === 0 ? (
        <Text color={COLORS.dim}>Aucune session ne correspond aux filtres.</Text>
      ) : (
        <Text color={COLORS.dim}>Toutes les sessions sont masquées : réaffichez-en une avec les boutons ci-dessus.</Text>
      )
  } else if (visible.length > 0 && (e.surface === 'terminal' || e.surface === 'desktop') && 'Client' in elements) {
    const { Client } = elements
    const chef = e.surface === 'desktop' ? await drawChef($, e) : null
    if (chef !== null && !(await isWhipOff($))) grid.whipped = whippedOf(boss)
    if (e.surface === 'desktop') grid.isDesktop = true
    // Sur le bureau, la grille est sur la case à chasse fixe : une ligne de texte y fait une case, comme ses
    // calculs de lignes le supposent. Sans elle, une ligne est plus haute qu'une case : la fenêtre croit tout
    // tenir, coupe le haut, et rien ne défile.
    // Sur le bureau, une ligne de plus que la vue : le panneau a de quoi défiler, donc il reçoit la molette
    // (ui.scroll), que le hook détourne vers la fenêtre sous le pointeur sans jamais bouger le panneau.
    const isDesktop = e.surface === 'desktop'
    body = (
      <Box mono={isDesktop ? true : undefined} position="relative" flexGrow={isDesktop ? undefined : 1} height={isDesktop ? geom.rows + 1 : undefined} flexDirection="column">
        <Client key="grid" module="./grid.tsx" props={grid} flexGrow={1} />
        {chef}
      </Box>
    )
  } else if (visible.length > 0) {
    body = <Text color={COLORS.dim}>{visible.map(one => `${one.name} (${one.status})`).join(', ')}</Text>
  }

  // One small button per choice, the one in force in the accent.
  const pill = (group: 'status' | 'origin', value: string, label: string) => (
    <Button
      key={`filter:${group}:${value}`}
      label={label}
      variant={filters[group] === value ? 'primary' : undefined}
      onPress={() => setFilters($, { [group]: value })}
    />
  )
  const folders = [
    { value: ALL_FOLDERS, label: 'Tous' },
    ...projectOptions(sessions, filters.cwd),
  ]

  return (
    <Box flexDirection="column" height={rows}>
      <Box paddingX={1} gap={2}>
        <Text bold color={COLORS.accent}>
          Sessions
        </Text>
        <Text color={COLORS.dim}>{summary}</Text>
        {isFilter && <Button key="filter:clear" label="Effacer les filtres" onPress={() => setFilters($, NO_FILTERS)} />}
        <Button
          key="side:toggle"
          label={side.isOpen ? '☰ Fermer le menu' : '☰ Jetons et pipelines'}
          variant={side.isOpen ? 'primary' : undefined}
          onPress={async () => {
            const next = await update($, sideAtom, one => ({ ...one, isOpen: !one.isOpen }))
            if (isStale(next, await $.clock.now())) void refreshSide($, await read($, sessionsAtom))
          }}
        />
      </Box>
      <Box paddingX={1} gap={2} flexWrap="wrap">
        <Box gap={1}>
          <Text color={COLORS.dim}>Statut</Text>
          {pill('status', 'all', 'Tous')}
          {pill('status', 'busy', 'Occupé')}
          {pill('status', 'idle', 'Inactif')}
        </Box>
        <Box gap={1}>
          <Text color={COLORS.dim}>Origine</Text>
          {pill('origin', 'all', 'Toutes')}
          {pill('origin', 'local', 'Locale')}
          {pill('origin', 'remote', 'Remote')}
          {pill('origin', 'cloud', 'Cloud')}
        </Box>
      </Box>
      <Box paddingX={1} gap={2} flexWrap="wrap">
        <Box gap={1}>
          <Text color={COLORS.dim}>Disposition</Text>
          {(
            [
              [0, 'Auto'],
              [1, '▤ Lignes'],
              [12, '▥ Colonnes'],
              [2, '2'],
              [3, '3'],
              [4, '4'],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={`arrange:${value}`}
              label={label}
              variant={(layout.perLine ?? 0) === value ? 'primary' : undefined}
              onPress={() => arrange($, value)}
            />
          ))}
        </Box>
        <Select
          key="filter:project"
          label="Projet"
          options={folders}
          value={filters.cwd === '' ? ALL_FOLDERS : filters.cwd}
          onSelect={value => {
            if (folders.some(one => one.value === value)) void setFilters($, { cwd: value === ALL_FOLDERS ? '' : value })
          }}
        />
        <Input
          key="filter:query"
          label="Recherche"
          placeholder="nom ou dossier"
          value={filters.query}
          onInput={value => void setFilters($, { query: value })}
          onSubmit={value => void setFilters($, { query: value })}
        />
      </Box>
      {hidden.length > 0 && (
        <Box paddingX={1} gap={1} flexWrap="wrap">
          <Text color={COLORS.dim}>Masquées :</Text>
          {hidden.map(one => (
            <Button
              key={`show:${one.id}`}
              label={`+ ${truncate(one.name, 24)}`}
              onPress={() => act($, { type: 'show', id: one.id })}
            />
          ))}
        </Box>
      )}
      <Box paddingX={1}>
        <Text color={COLORS.dim} wrap="truncate-end">
          {HELP}
        </Text>
      </Box>
      {hasSide ? (
        <Box flexDirection="row" flexGrow={1}>
          <Box width={geom.columns} flexDirection="column">
            {body}
          </Box>
          {drawSide(elements, side, now, geom.rows, () => void refreshSide($, sessions))}
        </Box>
      ) : (
        body
      )}
    </Box>
  )
}

import { isWhipOff, registerWhip, startWhip, whip } from './whip'
import { LIMITS_KEY, SIDE_W, drawSide, isStale, refreshSide } from './side'
import { BOSS_H, TICK_MS, buddySpot, isMouthOpen, newBoss, stepBoss, whipPose, whippedOf } from './boss'
import type { Boss } from './boss'
import { BUDDY_PX, BUDDY_SCALE, CHEF_H, CHEF_W, TINY_SCALE, buddySvg, chefSvg } from './whip-sprites'
import type { BuddyMood } from './whip-sprites'

export const register: Register = on => {
  // Le fouet vit dans le même mod : sa scène est au-dessus de la grille, /whip le pilote.
  registerWhip(on)

  // Chaque session note ses limites (5 h, 7 jours) dans le store commun : le menu de /sessions les lit.
  let limitsAt = 0
  on('session.measure', async ($, e, next) => {
    try {
      const now = await $.clock.now()
      if (e.rateLimits.length > 0 && now - limitsAt > 30_000) {
        limitsAt = now
        const limits = e.rateLimits.map(one => ({ kind: one.kind, percent: one.percentUsed, ...(one.resetsAt === undefined ? {} : { resetsAt: one.resetsAt }) }))
        await $.store.set(LIMITS_KEY, { at: now, limits })
      }
    } catch {
      // le prochain relevé réessaie
    }

    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'sessions',
      description: 'Ouvre la grille des sessions en plein écran, avec la scène du fouet',
    })
    try {
      await startWhip($)
    } catch {
      // le fouet est cosmétique : la grille démarre quand même
    }
    const started = await next(e)

    return started
  })

  // /sessions ouvre la grille sur toute la fenêtre principale.
  on('command.run', { command: 'sessions' }, async $ => {
    await openGrid($, 'full')

    return { text: 'Grille des sessions ouverte en plein écran.' }
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)
    // The band keeps the grid, and its timer, going.
    if (!(await read($, bandAtom))) {
      timer?.cancel()
      timer = undefined
      bossTimer?.cancel()
      bossTimer = undefined
    }

    return closed
  })

  on('ui.message', { element: 'grid' }, async ($, e, next) => {
    try {
      await act($, e.data)
    } catch {
      // a bad message from the grid changes nothing
    }

    return next(e)
  })

  // The wheel moves the window under the pointer, not the pane: it answers without `next`.
  // Over no window, or by keys (no pointer), the engine does as it would.
  on('ui.scroll', { requestId: PANE }, async ($, e, next) => {
    const { pointer } = e
    // Le panneau lui-même ne bouge jamais : les touches font défiler la fenêtre cliquée (grid.tsx).
    if (pointer === undefined) return {}
    try {
      const { laid } = placed(await read($, sessionsAtom), await read($, layoutAtom), await read($, filtersAtom))
      const id = windowAt(laid, pointer.column, pointer.row - geom.header)
      if (id === undefined) return {}
      await scrollWindow($, id, e.by * WHEEL_LINES)

      return {}
    } catch {
      return {}
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) =>
    drawGrid($, e, e.props.bodyColumns, Math.max(e.props.scroll.bodyRows, 6), e.props.placement),
  )
}
