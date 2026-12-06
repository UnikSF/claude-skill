// The contract of session-grid: what its `$.state` values hold, and the plain
// data its hooks module hands the grid's surface module as props. Plain `type`
// aliases (not interfaces) so that they stay assignable to JSON data.

export type SessionGridStatus = 'busy' | 'idle' | 'unknown'

/** One line of a session's history, already cleaned and truncated. */
export type SessionGridMessage = {
  /** `tool` is a call the session made: its text is `Tool(short summary of the input)`; `thinking`, the model's reasoning. */
  role: 'user' | 'assistant' | 'tool' | 'thinking'
  /** The whole message, line breaks kept; the window wraps it. */
  text: string
  /** Stable id of a call or a reasoning (from the transcript): what unfolding it remembers. */
  id?: string
  /** A call's input in full and its result, shown when it is unfolded. */
  detail?: string
}

/** Where a session lives: this machine's registry, a Remote Control session, or a cloud one. */
export type SessionGridOrigin = 'local' | 'remote' | 'cloud'

/** One running session, as the registry (or the engine's ListAgents) and its transcript describe it. */
export type SessionGridSession = {
  id: string
  name: string
  cwd: string
  status: SessionGridStatus
  /** The session the grid runs in: shown, but never written to. */
  isHost: boolean
  /** The newest messages, as many as the window's share of the props allows; empty for a window that is hidden or minimized. */
  messages: SessionGridMessage[]
  /** True when neither the API nor the transcript file gave any history. */
  isHistoryUnavailable: boolean
  /** Pourquoi l'historique n'a pas pu être lu (session distante), quand on le sait. */
  historyWhy?: string
  origin: SessionGridOrigin
  /** Why nothing can be written to this window ('' when something can). */
  sendNote: string
  /** The questions the session asked and nobody answered yet (one per part of an AskUserQuestion): drawn as a pop-up. */
  questions?: SessionGridQuestion[]
}

/** One question waiting for an answer: its text and its choices. */
export type SessionGridQuestion = { text: string; options: string[] }

/** The arrangement of the windows; `maximized` is never persisted. */
export type SessionGridLayout = {
  order: string[]
  minimized: string[]
  hidden: string[]
  maximized?: string
  /** La part de chaque fenêtre redimensionnée : largeur dans sa rangée, hauteur de sa rangée (1 par défaut). */
  sizes?: Record<string, { w: number; h: number }>
  /** Fenêtres par rangée choisies par la personne (1 : en lignes, 12 : en colonnes) ; absent : automatique. */
  perLine?: number
}

/** What the person sees of the last send to one session. */
export type SessionGridFeedback = {
  /** How many sends succeeded: a field is cleared when this moves past what it was typed under. */
  clears: number
  state: 'none' | 'sent' | 'error'
  reason: string
  at: number
}

/** What the top of the grid filters the windows by; all at once. `cwd` '' and `query` '' filter nothing. */
export type SessionGridFilters = {
  status: 'all' | 'busy' | 'idle'
  origin: 'all' | 'local' | 'remote' | 'cloud'
  /** The folder of a local session, whole. */
  cwd: string
  /** Part of a session's name or folder, whatever the case and the accents. */
  query: string
}

/** The props of the `Client` that draws the grid (hooks/grid.tsx). */
export type SessionGridProps = {
  /** The visible sessions, in grid order. */
  sessions: SessionGridSession[]
  minimized: string[]
  /** Les parts des fenêtres redimensionnées (SessionGridLayout.sizes). */
  sizes?: Record<string, { w: number; h: number }>
  /** Fenêtres par rangée (SessionGridLayout.perLine) ; absent : automatique. */
  perLine?: number
  maximized: string | null
  feedback: Record<string, SessionGridFeedback>
  /** Per window, the first line it shows when the person scrolled it up; no entry: it follows the end. */
  scroll: Record<string, number>
  /** Per window, the calls and reasonings unfolded (their message ids). */
  expanded: Record<string, string[]>
  /** La fenêtre que le chef fouette en ce moment, et depuis combien de ticks. */
  whipped?: { id: string; t: number } | null
  /** Dessinée sur le bureau : les bulles y sont arrondies. */
  isDesktop?: boolean
}

/** Le fouet : compteurs parodiques, instantané à l'instant `at` (ms), extrapolé par `meterAt`. */
export type WhipMeter = {
  at: number
  /** durée fictive affichée, en secondes */
  s: number
  /** total fictif de tokens */
  tok: number
  /** débit fictif, tokens par seconde */
  rate: number
}

/** Le dernier coup de fouet : quand, et combien depuis le début. */
export type WhipHit = { at: number; n: number }

declare module 'claude-code' {
  interface PluginState {
    'session-grid': {
      sessions: SessionGridSession[]
      layout: SessionGridLayout
      feedback: Record<string, SessionGridFeedback>
      /** Remote or cloud sessions the engine lists as offline: counted, not drawn. */
      offline: number
      scroll: Record<string, number>
      filters: SessionGridFilters
      /** Whether the grid shows in the chat, above the prompt. */
      band: boolean
      /** Le fouet (ex token-whip). */
      whipHit: WhipHit
      whipMeter: WhipMeter
      whipFrame: number
      whipTick: number
      whipOff: boolean
      whipMuted: boolean
      /** Un pas du chef : redessine le panneau. */
      bossTick: number
      /** Per window, the calls and reasonings unfolded. */
      expanded: Record<string, string[]>
      /** Le menu de droite : jetons et pipelines. */
      side: SessionGridSide
    }
  }
}

/** Un pipeline GitHub Actions ou GitLab CI, le plus récent d'abord. */
export type SessionGridPipeline = {
  source: 'github' | 'gitlab'
  repo: string
  name: string
  branch: string
  status: 'success' | 'failed' | 'running' | 'pending' | 'canceled' | 'other'
  /** ISO 8601. */
  at: string
  url: string
}

/** Ce que montre le menu de droite. */
export type SessionGridSide = {
  isOpen: boolean
  isLoading: boolean
  /** Dernière lecture, en millisecondes de l'horloge ; 0 : jamais. */
  at: number
  limits: { kind: string; percent: number; resetsAt?: string }[]
  contextPercent?: number
  costUsd?: number
  pipelines: SessionGridPipeline[]
  /** Pourquoi une source n'a rien donné, par source. */
  why: { github?: string; gitlab?: string }
}
