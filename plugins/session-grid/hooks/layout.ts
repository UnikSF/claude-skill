// Pure logic of the grid: no `$`, no elements. Shared by the hooks module
// (arrangement, persistence) and the grid's surface module (geometry).
import type { SessionGridFilters, SessionGridLayout, SessionGridMessage } from '../types'

export type Layout = SessionGridLayout

/** A window's rectangle, in the grid region's cells. */
export type Cell = { id: string; x: number; y: number; w: number; h: number }

/** The one dark palette of the grid and of its top bar. */
export const COLORS = {
  card: '#15171c',
  bar: '#20232b',
  border: '#343946',
  accent: '#d97757',
  text: '#d6d9e0',
  dim: '#8a91a3',
  user: '#8fb4ff',
  idle: '#4cc38a',
  busy: '#e8a33d',
  error: '#f0656d',
  remote: '#b79cff',
  cloud: '#4fc3e8',
} as const

/** A window that is only its title bar: border, one row, border. */
export const MIN_ROWS = 3
/** La largeur la plus petite qu'un étirement laisse à une fenêtre. */
export const MIN_COLUMNS = 12
/** Narrower than this, a column is dropped from the grid. */
export const MIN_CELL_COLUMNS = 28

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const unique = (ids: string[]): string[] =>
  ids.filter((id, at) => ids.indexOf(id) === at)

const toggle = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter(one => one !== id) : [...ids, id]

/** One line of plain text: control characters and runs of blanks become one space. */
export function clean(text: string): string {
  return text
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export type Filters = SessionGridFilters

/** No filter: every session is drawn. */
export const NO_FILTERS: Filters = { status: 'all', origin: 'all', cwd: '', query: '' }

/** Whatever the store, a pick or a field gave, as filters: a value of the wrong kind is the default one. */
export function parseFilters(value: unknown): Filters {
  if (!isRecord(value)) return { ...NO_FILTERS }
  const { status, origin, cwd, query } = value

  return {
    status: status === 'busy' || status === 'idle' ? status : 'all',
    origin: origin === 'local' || origin === 'remote' || origin === 'cloud' ? origin : 'all',
    cwd: typeof cwd === 'string' ? clean(cwd).slice(0, 500) : '',
    // Blanks are kept: a field redrawn without the space just typed would not take a second word.
    query: typeof query === 'string' ? query.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').slice(0, 100) : '',
  }
}

/** Without case and without accents, for a search. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

export function isFiltering(filters: Filters): boolean {
  return filters.status !== 'all' || filters.origin !== 'all' || filters.cwd !== '' || fold(filters.query).trim() !== ''
}

/** What a filter looks at in a session. */
export type Filterable = { name: string; cwd: string; status: string; origin: string }

/** All the filters at once (AND). A session with no folder (remote, cloud) is in only when no folder is picked. */
export function matchesFilters(filters: Filters, one: Filterable): boolean {
  if (filters.status !== 'all' && one.status !== filters.status) return false
  if (filters.origin !== 'all' && one.origin !== filters.origin) return false
  if (filters.cwd !== '' && !(one.origin === 'local' && one.cwd === filters.cwd)) return false
  const query = fold(filters.query).trim()

  return query === '' || fold(one.name).includes(query) || fold(one.cwd).includes(query)
}

/** The folders of the local sessions, a short name for each (two more segments where names collide); the picked one stays listed. */
export function projectOptions(sessions: Filterable[], picked: string): { value: string; label: string }[] {
  const cwds = [...new Set(sessions.flatMap(one => (one.origin === 'local' && one.cwd !== '' ? [one.cwd] : [])))]
  if (picked !== '' && !cwds.includes(picked)) cwds.push(picked)
  const parts = (cwd: string) => cwd.split(/[\\/]/).filter(Boolean)
  const last = (cwd: string) => parts(cwd).pop() ?? cwd

  return cwds
    .map(cwd => ({
      value: cwd,
      label: cwds.filter(other => last(other) === last(cwd)).length > 1 ? parts(cwd).slice(-2).join('/') : last(cwd),
    }))
    .sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
}

/** Columns the two rows of filters take, as the pane draws them: when narrower, a row wraps. */
const PILLS_WIDTH = 94
const SEARCH_WIDTH = 135

/**
 * Rows the pane draws above the grid: the title bar, the filters (a row each
 * for the pills and for the pick and the search, more when `columns` is
 * narrow), the hidden windows' buttons when there are some, the help line.
 * The one place that counts them: the pane's height for the grid, and the
 * pointer's row to a window, both come from it.
 */
export function headerRows(columns: number, hasHidden: boolean): number {
  const width = Math.max(1, Math.floor(columns))

  return 1 + Math.ceil(PILLS_WIDTH / width) + Math.ceil(SEARCH_WIDTH / width) + (hasHidden ? 1 : 0) + 1
}

/** One message, line breaks kept: control characters dropped, long runs of blanks squeezed, at most one empty line in a row. */
export function cleanBlock(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]+/g, ' ')
    .split('\n')
    .map(line => line.replace(/ {9,}/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** At most `max` characters, then a mark saying the rest is not shown. */
export function cut(text: string, max: number): string {
  if (text.length <= max) return text
  let end = Math.max(0, max)
  const last = text.charCodeAt(end - 1)
  if (last >= 0xd800 && last <= 0xdbff) end -= 1

  return `${text.slice(0, end)} … [tronqué]`
}

/** The lines `text` takes in `width` columns: cut at blanks, a word longer than a line cut where it must. */
export function wrapLine(text: string, width: number): string[] {
  const room = Math.max(1, Math.floor(width))
  if (text.length <= room) return [text]
  const out: string[] = []
  let line = ''
  for (let word of text.split(' ')) {
    while (word.length > room) {
      if (line !== '') out.push(line)
      let end = room
      const last = word.charCodeAt(end - 1)
      if (last >= 0xd800 && last <= 0xdbff && end > 1) end -= 1
      out.push(word.slice(0, end))
      word = word.slice(end)
      line = ''
    }
    if (line === '') line = word
    else if (line.length + 1 + word.length <= room) line += ` ${word}`
    else {
      out.push(line)
      line = word
    }
  }
  out.push(line)

  return out
}

/** One row of a window's body, with the role that tells how to colour it. */
export type BodyLine = {
  text: string
  role: SessionGridMessage['role']
  /** The call or reasoning the row belongs to (to unfold it). */
  id?: string
  /** A row of an unfolded call or reasoning, under its head. */
  isDetail?: boolean
  /** The head of a call that has something to unfold. */
  hasDetail?: boolean
}

const MARKS = { user: '> ', assistant: '● ', tool: '⏺ ', thinking: '∴ ' } as const

/**
 * What a window shows of its messages, as a terminal would: every message in
 * full, a mark on its first row, wrapped to `width` columns (the window's
 * inside), the rows after it indented under the text. A reasoning is one row
 * and a call one head; `open` (their ids) unfolds them, as a session does.
 */
export function bodyLines(messages: SessionGridMessage[], width: number, open: readonly string[] = []): BodyLine[] {
  const out: BodyLine[] = []
  const unfold = (message: SessionGridMessage, text: string, indent: string) => {
    for (const paragraph of text.split('\n')) {
      for (const part of wrapLine(paragraph, width - indent.length)) out.push({ role: message.role, id: message.id, isDetail: true, text: `${indent}${part}` })
    }
  }
  for (const message of messages) {
    const isOpen = message.id !== undefined && open.includes(message.id)
    if (message.role === 'thinking') {
      out.push({ role: 'thinking', id: message.id, hasDetail: true, text: `${MARKS.thinking}Réflexion` })
      if (isOpen) unfold(message, message.text, '  ')
      continue
    }
    let isFirst = true
    for (const paragraph of message.text.split('\n')) {
      for (const part of wrapLine(paragraph, width - 2)) {
        out.push({
          role: message.role,
          text: `${isFirst ? MARKS[message.role] : '  '}${part}`,
          ...(message.role === 'tool' && message.id !== undefined ? { id: message.id, hasDetail: message.detail !== undefined } : {}),
        })
        isFirst = false
      }
    }
    if (message.role === 'tool' && isOpen && message.detail !== undefined) unfold(message, message.detail, '    ')
  }

  return out
}

/** A piece of a line of Markdown, with its style. */
export type MdPiece = { text: string; bold?: boolean; italic?: boolean; code?: boolean; link?: boolean }

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/

/**
 * One line of Markdown as a session draws it: a title in bold, a list item with
 * a bullet, a quote with a bar, and inside the line bold, italic, `code` and
 * [links](url) (their text alone). Code blocks are the caller's: it knows the fences.
 */
export function mdLine(line: string): MdPiece[] {
  let text = line
  let isTitle = false
  const title = /^#{1,6}\s+/.exec(text)
  if (title !== null) {
    text = text.slice(title[0].length)
    isTitle = true
  }
  text = text.replace(/^(\s*)[-*+]\s+/, '$1• ').replace(/^>\s?/, '│ ')
  const pieces: MdPiece[] = []
  for (const part of text.split(INLINE)) {
    if (part === '') continue
    if (/^(\*\*|__).+(\*\*|__)$/.test(part)) pieces.push({ text: part.slice(2, -2), bold: true })
    else if (/^`.+`$/.test(part)) pieces.push({ text: part.slice(1, -1), code: true })
    else if (/^\*.+\*$/.test(part)) pieces.push({ text: part.slice(1, -1), italic: true })
    else if (/^\[.+\]\(.+\)$/.test(part)) pieces.push({ text: part.slice(1, part.indexOf('](')), link: true })
    else pieces.push({ text: part })
  }

  return isTitle ? pieces.map(piece => ({ ...piece, bold: true })) : pieces
}

/** A code fence: ``` and its language. */
export const isFence = (line: string): boolean => /^\s*```/.test(line)

/** Rows a window of height `h` gives its messages: the border, the title bar and the footer are not. */
/** Largeur à laquelle une fenêtre de `w` colonnes coupe ses messages : les bulles en prennent les 4/5. */
export const chatWidth = (w: number): number => Math.max(8, Math.floor((w - 4) * 0.8))

/** Lignes du champ d'écriture d'une fenêtre : au-delà, le texte défile dedans. */
export const INPUT_ROWS = 3

export const bodyRows = (h: number, hasInput: boolean): number => Math.max(0, h - 2 - 1 - (hasInput ? 1 + INPUT_ROWS : 1))

/** At most `max` characters, the last one an ellipsis when something was cut. */
export function truncate(text: string, max: number): string {
  if (max <= 0) return ''
  if (text.length <= max) return text
  if (max === 1) return '…'
  let end = max - 1
  const last = text.charCodeAt(end - 1)
  if (last >= 0xd800 && last <= 0xdbff) end -= 1

  return `${text.slice(0, end)}…`
}

/**
 * What to show for `saved` (anything the store held) given the sessions alive
 * now: dead ids dropped, new sessions appended in order, and a saved value of
 * the wrong shape ignored for the default arrangement.
 */
export function reconcile(saved: unknown, liveIds: string[]): Layout {
  const live = unique(liveIds)
  if (
    !isRecord(saved) ||
    !Array.isArray(saved.order) ||
    !Array.isArray(saved.minimized) ||
    !Array.isArray(saved.hidden)
  ) {
    return { order: live, minimized: [], hidden: [] }
  }
  const keep = (list: unknown[]): string[] =>
    unique(list.filter((id): id is string => typeof id === 'string' && live.includes(id)))
  const kept = keep(saved.order as unknown[])
  const hidden = keep(saved.hidden as unknown[])
  const layout: Layout = {
    order: [...kept, ...live.filter(id => !kept.includes(id))],
    minimized: keep(saved.minimized as unknown[]),
    hidden,
  }
  // Les parts gardées : des nombres sûrs, pour des fenêtres encore là.
  if (isRecord(saved.sizes)) {
    const sizes: NonNullable<Layout['sizes']> = {}
    for (const [id, size] of Object.entries(saved.sizes)) {
      if (!live.includes(id) || !isRecord(size)) continue
      const w = clampPart(size.w)
      const h = clampPart(size.h)
      if (w !== 1 || h !== 1) sizes[id] = { w, h }
    }
    if (Object.keys(sizes).length > 0) layout.sizes = sizes
  }
  if (typeof saved.perLine === 'number' && Number.isInteger(saved.perLine) && saved.perLine >= 1 && saved.perLine <= 12) layout.perLine = saved.perLine
  const { maximized } = saved
  if (typeof maximized === 'string' && live.includes(maximized) && !hidden.includes(maximized)) {
    layout.maximized = maximized
  }

  return layout
}

/** What goes to the store: the arrangement, not the transient maximized window. */
export function persistable(layout: Layout): Omit<Layout, 'maximized'> {
  return { order: layout.order, minimized: layout.minimized, hidden: layout.hidden, ...(layout.sizes === undefined ? {} : { sizes: layout.sizes }), ...(layout.perLine === undefined ? {} : { perLine: layout.perLine }) }
}

/** Une part de fenêtre : entre un dixième et dix fois la normale ; tout le reste vaut 1. */
const clampPart = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(10, Math.max(0.1, Math.round(value * 100) / 100)) : 1

/**
 * Agrandit (`+1`) ou rétrécit (`-1`) une fenêtre en largeur (`dw`) ou en hauteur (`dh`), d'un cran de 25 % ;
 * `0, 0` la remet à sa taille normale.
 */
export function resize(layout: Layout, id: string, dw: number, dh: number): Layout {
  if (!layout.order.includes(id)) return layout
  const had = layout.sizes?.[id] ?? { w: 1, h: 1 }
  const step = (value: number, by: number) => clampPart(by > 0 ? value * 1.25 : by < 0 ? value / 1.25 : value)
  const next = dw === 0 && dh === 0 ? { w: 1, h: 1 } : { w: step(had.w, dw), h: step(had.h, dh) }
  const rest = Object.fromEntries(Object.entries(layout.sizes ?? {}).filter(([one]) => one !== id))
  const sizes = next.w === 1 && next.h === 1 ? rest : { ...rest, [id]: next }
  const { sizes: _drop, ...base } = layout

  return Object.keys(sizes).length > 0 ? { ...base, sizes } : base
}

/** The windows on show, in grid order. */
export function visibleIds(layout: Layout): string[] {
  return layout.order.filter(id => !layout.hidden.includes(id))
}

/** `id` goes to place `toIndex` of the order (clamped); the others shift. */
export function move(layout: Layout, id: string, toIndex: number): Layout {
  const from = layout.order.indexOf(id)
  if (from < 0 || !Number.isInteger(toIndex)) return layout
  const to = Math.min(Math.max(toIndex, 0), layout.order.length - 1)
  if (to === from) return layout
  const order = layout.order.filter(one => one !== id)
  order.splice(to, 0, id)

  return { ...layout, order }
}

export function toggleMinimized(layout: Layout, id: string): Layout {
  return layout.order.includes(id)
    ? { ...layout, minimized: toggle(layout.minimized, id) }
    : layout
}

/** Maximizing a window also opens it up if it was minimized. */
export function toggleMaximized(layout: Layout, id: string): Layout {
  if (!layout.order.includes(id) || layout.hidden.includes(id)) return layout
  const next: Layout = {
    ...layout,
    minimized: layout.minimized.filter(one => one !== id),
  }
  if (layout.maximized === id) delete next.maximized
  else next.maximized = id

  return next
}

export function hide(layout: Layout, id: string): Layout {
  if (!layout.order.includes(id)) return layout
  const next: Layout = { ...layout, hidden: unique([...layout.hidden, id]) }
  if (next.maximized === id) delete next.maximized

  return next
}

export function show(layout: Layout, id: string): Layout {
  return { ...layout, hidden: layout.hidden.filter(one => one !== id) }
}

/** 1 column for one window, 2 up to four, else 3; fewer when the width is low. */
export function gridColumns(count: number, width: number): number {
  let columns = count <= 1 ? 1 : count <= 4 ? 2 : 3
  while (columns > 1 && Math.floor(width / columns) < MIN_CELL_COLUMNS) columns -= 1

  return columns
}

/**
 * Where each window sits in a region of `columns` by `rows` cells. A grid row
 * of minimized windows takes only its title bars; the others share the rest;
 * a short last row spreads its windows over the whole width. A maximized
 * window has the whole region to itself.
 */
export function cells(
  ids: string[],
  columns: number,
  rows: number,
  minimized: string[] = [],
  maximized?: string,
  sizes: Layout['sizes'] = {},
  perLine?: number,
): Cell[] {
  const width = Math.floor(columns)
  const height = Math.floor(rows)
  if (ids.length === 0 || !(width > 0) || !(height > 0)) return []
  if (maximized !== undefined && ids.includes(maximized)) {
    return [{ id: maximized, x: 0, y: 0, w: width, h: height }]
  }
  const each_ = perLine !== undefined && perLine > 0 ? Math.min(perLine, ids.length) : gridColumns(ids.length, width)
  const lines: string[][] = []
  for (let at = 0; at < ids.length; at += each_) lines.push(ids.slice(at, at + each_))
  const isShort = (line: string[]) => line.every(id => minimized.includes(id))
  // Chaque rangée prend sa part de la hauteur (la plus haute part de ses fenêtres), chaque fenêtre sa part de la rangée.
  const part = (id: string, side: 'w' | 'h') => sizes?.[id]?.[side] ?? 1
  const lineWeight = (line: string[]) => Math.max(...line.filter(id => !minimized.includes(id)).map(id => part(id, 'h')))
  let weightLeft = lines.filter(line => !isShort(line)).reduce((sum, line) => sum + lineWeight(line), 0)
  let tallLeft = lines.filter(line => !isShort(line)).length
  let spareLeft = height - (lines.length - tallLeft) * MIN_ROWS
  const out: Cell[] = []
  let y = 0
  for (const line of lines) {
    let h = MIN_ROWS
    if (!isShort(line)) {
      const weight = lineWeight(line)
      h = tallLeft === 1 ? Math.max(MIN_ROWS, spareLeft) : Math.max(MIN_ROWS, Math.floor((spareLeft * weight) / weightLeft))
      tallLeft -= 1
      weightLeft -= weight
      spareLeft -= h
    }
    const total = line.reduce((sum, id) => sum + part(id, 'w'), 0)
    let x = 0
    line.forEach((id, at) => {
      const w = at === line.length - 1 ? width - x : Math.floor((width * part(id, 'w')) / total)
      out.push({ id, x, y, w, h })
      x += w
    })
    y += h
  }

  return out
}

/** The window under a point of the region, if any. */
export function windowAt(laid: Cell[], x: number, y: number): string | undefined {
  return laid.find(c => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h)?.id
}

/**
 * Étire une fenêtre pour que son coin bas-droit aille à `wantW` × `wantH` cases de son coin haut-gauche :
 * sa part de la rangée (largeur) et la part de sa rangée (hauteur), les autres gardant les leurs.
 */
export function stretch(layout: Layout, laid: Cell[], id: string, wantW: number, wantH: number, columns: number, rows: number): Layout {
  const at = laid.find(one => one.id === id)
  if (at === undefined || !Number.isFinite(wantW) || !Number.isFinite(wantH)) return layout
  const part = (one: string, side: 'w' | 'h') => layout.sizes?.[one]?.[side] ?? 1
  const row = laid.filter(one => one.y === at.y)
  const others = row.filter(one => one.id !== id)
  let w = part(id, 'w')
  if (others.length > 0) {
    const want = Math.min(columns - MIN_COLUMNS * others.length, Math.max(MIN_COLUMNS, Math.round(wantW)))
    w = (want * others.reduce((sum, one) => sum + part(one.id, 'w'), 0)) / Math.max(1, columns - want)
  }
  // La hauteur se partage entre les rangées pleines ; une rangée de fenêtres réduites garde la sienne.
  const isTall = (one: Cell) => !layout.minimized.includes(one.id)
  const tops = [...new Set(laid.filter(isTall).map(one => one.y))]
  const lineWeight = (y: number) => Math.max(...laid.filter(one => one.y === y && isTall(one)).map(one => part(one.id, 'h')))
  let h = part(id, 'h')
  if (tops.length > 1) {
    const room = rows - (new Set(laid.map(one => one.y)).size - tops.length) * MIN_ROWS
    const want = Math.min(room - MIN_ROWS * (tops.length - 1), Math.max(MIN_ROWS + 2, Math.round(wantH)))
    h = (want * tops.filter(y => y !== at.y).reduce((sum, y) => sum + lineWeight(y), 0)) / Math.max(1, room - want)
  }
  // Toute la rangée prend la nouvelle hauteur : c'est la plus haute part de ses fenêtres qui compte.
  const sizes = { ...(layout.sizes ?? {}) }
  for (const one of row) {
    const size = { w: one.id === id ? clampPart(w) : part(one.id, 'w'), h: clampPart(h) }
    if (size.w === 1 && size.h === 1) delete sizes[one.id]
    else sizes[one.id] = size
  }
  const { sizes: _drop, ...base } = layout

  return Object.keys(sizes).length > 0 ? { ...base, sizes } : base
}
