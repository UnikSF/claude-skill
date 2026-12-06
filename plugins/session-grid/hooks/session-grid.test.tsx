import type { JsonValue, On, SessionMessage } from 'claude-code'
import { BOSS_H, BOSS_W, PHRASES, buddySpot, isMouthOpen, newBoss, spotFor, stepBoss, whipPose, whippedOf } from './boss'
import { buddySvg, chefSvg } from './whip-sprites'
import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { repoOf } from './side'
import {
  NO_FILTERS,
  bodyLines,
  isFence,
  mdLine,
  cells,
  stretch,
  clean,
  cleanBlock,
  cut,
  gridColumns,
  headerRows,
  isFiltering,
  matchesFilters,
  parseFilters,
  projectOptions,
  hide,
  move,
  persistable,
  reconcile,
  show,
  toggleMaximized,
  toggleMinimized,
  truncate,
  visibleIds,
  windowAt,
  wrapLine,
} from './layout'

// ---------------------------------------------------------------------------
// The pure logic.
// ---------------------------------------------------------------------------

describe('layout', () => {
  const base = { order: ['a', 'b', 'c'], minimized: [], hidden: [] }

  test('reconcile drops dead ids, appends new ones and survives bad shapes', () => {
    expect(
      reconcile({ order: ['c', 'x', 'a'], minimized: ['a', 'x'], hidden: ['c'] }, ['a', 'b', 'c']),
    ).toEqual({ order: ['c', 'a', 'b'], minimized: ['a'], hidden: ['c'] })
    const fallback = { order: ['a', 'b'], minimized: [], hidden: [] }
    for (const bad of [undefined, null, 42, 'text', [], {}, { order: 'a', minimized: [], hidden: [] }]) {
      expect(reconcile(bad, ['a', 'b'])).toEqual(fallback)
    }
    expect(reconcile({ order: ['a', 1, null], minimized: [], hidden: [] }, ['a', 'b']).order).toEqual(['a', 'b'])
    expect(reconcile(fallback, ['a', 'a', 'b']).order).toEqual(['a', 'b'])
  })

  test('move puts a window at an index and clamps', () => {
    expect(move(base, 'a', 2).order).toEqual(['b', 'c', 'a'])
    expect(move(base, 'c', 0).order).toEqual(['c', 'a', 'b'])
    expect(move(base, 'a', 99).order).toEqual(['b', 'c', 'a'])
    expect(move(base, 'b', -4).order).toEqual(['b', 'a', 'c'])
    expect(move(base, 'b', 1)).toBe(base)
    expect(move(base, 'zz', 0)).toBe(base)
    expect(move(base, 'a', Number.NaN)).toBe(base)
  })

  test('minimize, maximize, hide and show', () => {
    const minimized = toggleMinimized(base, 'b')
    expect(minimized.minimized).toEqual(['b'])
    expect(toggleMinimized(minimized, 'b').minimized).toEqual([])
    expect(toggleMinimized(base, 'zz')).toBe(base)

    const maximized = toggleMaximized(minimized, 'b')
    expect(maximized.maximized).toBe('b')
    expect(maximized.minimized).toEqual([])
    expect(toggleMaximized(maximized, 'b').maximized).toBeUndefined()

    const hidden = hide(maximized, 'b')
    expect(hidden.hidden).toEqual(['b'])
    expect(hidden.maximized).toBeUndefined()
    expect(toggleMaximized(hidden, 'b')).toBe(hidden)
    expect(visibleIds(hidden)).toEqual(['a', 'c'])
    expect(show(hidden, 'b').hidden).toEqual([])
    expect(hide(hidden, 'b').hidden).toEqual(['b'])
    expect(persistable(maximized)).toEqual({ order: ['a', 'b', 'c'], minimized: [], hidden: [] })
  })

  test('truncate and clean', () => {
    expect(truncate('abcdef', 6)).toBe('abcdef')
    expect(truncate('abcdef', 4)).toBe('abc…')
    expect(truncate('abcdef', 1)).toBe('…')
    expect(truncate('abcdef', 0)).toBe('')
    expect(truncate('ab😀cd', 4)).toBe('ab…')
    expect(clean('  one\n\ttwo \u0007 three  ')).toBe('one two three')
  })

  test('the grid has 1, 2 or 3 columns, fewer when narrow', () => {
    expect([1, 2, 4, 5, 9].map(n => gridColumns(n, 200))).toEqual([1, 2, 2, 3, 3])
    expect(gridColumns(9, 70)).toBe(2)
    expect(gridColumns(9, 40)).toBe(1)
  })

  test('cells tile the region, minimized rows shrink, maximized fills', () => {
    const laid = cells(['a', 'b', 'c'], 100, 30)
    expect(laid).toEqual([
      { id: 'a', x: 0, y: 0, w: 50, h: 15 },
      { id: 'b', x: 50, y: 0, w: 50, h: 15 },
      { id: 'c', x: 0, y: 15, w: 100, h: 15 },
    ])
    const small = cells(['a', 'b', 'c'], 100, 30, ['a', 'b'])
    expect(small.map(c => c.h)).toEqual([3, 3, 27])
    expect(cells(['a', 'b', 'c'], 100, 30, [], 'b')).toEqual([{ id: 'b', x: 0, y: 0, w: 100, h: 30 }])
    // Redimensionnées : la fenêtre élargie prend plus de sa rangée, la rangée agrandie plus de hauteur.
    const sized = cells(['a', 'b', 'c'], 100, 30, [], undefined, { a: { w: 2, h: 2 } })
    expect(stretch({ order: ['a', 'b', 'c'], minimized: [], hidden: [] }, laid, 'a', 70, 20, 100, 30).sizes?.a?.w).toBe(2.33)
    expect(sized.find(one => one.id === 'a')!.w).toBeGreaterThan(sized.find(one => one.id === 'b')!.w)
    expect(sized.find(one => one.id === 'a')!.h).toBeGreaterThan(sized.find(one => one.id === 'c')!.h)
    expect(sized.reduce((most, one) => Math.max(most, one.x + one.w), 0)).toBe(100)
    expect(cells([], 100, 30)).toEqual([])
    expect(cells(['a'], 0, 30)).toEqual([])
    expect(windowAt(laid, 60, 3)).toBe('b')
    expect(windowAt(laid, 5, 20)).toBe('c')
    expect(windowAt(laid, 100, 3)).toBeUndefined()
    expect(windowAt(laid, -1, 3)).toBeUndefined()
  })
})

// ---------------------------------------------------------------------------
// The mod, against a world made of memory.
// ---------------------------------------------------------------------------

const HOME = 'C:/home'
const HOST = 'host-session'
const PANE = {
  plugin: 'session-grid',
  component: 'Pane',
  requestId: 'session-grid',
  props: {
    title: 'Sessions',
    isFocused: false,
    bodyColumns: 100,
    placement: 'full',
    scroll: { offset: 0, bodyRows: 34 },
    view: {},
  },
} as const

type Reg = { id: string; name?: string; cwd?: string; status?: string; updatedAt?: number; bridge?: string; app?: string }

/** One row of the engine's ListAgents, as the tool gives it. */
type Agent = { name?: unknown; ref?: unknown; id?: unknown; type?: unknown; status?: unknown }

type Cloud = { ok: boolean; text: string }

type World = {
  files: Map<string, string>
  store: Map<string, unknown>
  /** Transcript rows of a session as the tail of its file is read. */
  transcript: (id: string, rows: [role: 'user' | 'assistant', text: string][]) => void
  sent: { to: unknown; text: string }[]
  opened: unknown[]
  registered: unknown[]
  listed: { sessions: number }
  reply: { current: { isDelivered: true } | { isDelivered: false; reason: string } | 'reject' }
  open: boolean
  /** False: the registry folder does not exist, as before any session ran. */
  hasRegistryDir: boolean
  /** While set, a transcript read waits for it. */
  gate: Promise<void> | undefined
  /** How many times a transcript file was read. */
  transcriptReads: number
  /** True: the engine cannot say which session this is. */
  hostFails: boolean
  /** ListAgents: the rows it gives (or only this text), whether it fails, how often it was asked. */
  agents: { rows: Agent[]; text: string | undefined; fails: boolean; calls: number }
  /** ReadCloudSession: what it answers per session id, the ids it was asked for. */
  cloud: { replies: Map<string, Cloud | 'fail'>; reads: string[] }
  /** The tool calls the engine's own history of this session holds. */
  hostTools: { tool: string; input: Record<string, unknown> }[]
  /** How many wheel moves reached the engine's own handler: the plugin passed them on with `next`. */
  scrollNext: number
  addSession: (reg: Reg) => void
  dropSession: (id: string) => void
  setStatus: (id: string, status: string) => void
}

/** The engine may spell a path with backslashes; the fake disk uses slashes. */
const slashed = (path: string) => path.split('\\').join('/')

const say = (role: 'user' | 'assistant', text: string): SessionMessage => ({ role, text, toolUses: [] })

/** Stands in for the disk, the store, the session API and the pane the engine owns. */
function world(on: On): World {
  const w: World = {
    files: new Map(),
    // ponytail: la scène du fouet est coupée dans les tests de la grille (son Client gênerait leurs recherches) ; un test la rallume.
    store: new Map<string, unknown>([['whip.off', true]]),
    sent: [],
    opened: [],
    registered: [],
    listed: { sessions: 0 },
    reply: { current: { isDelivered: true } },
    open: false,
    hasRegistryDir: true,
    gate: undefined,
    transcriptReads: 0,
    hostFails: false,
    agents: { rows: [], text: undefined, fails: false, calls: 0 },
    cloud: { replies: new Map(), reads: [] },
    hostTools: [],
    scrollNext: 0,
    addSession: reg => {
      w.files.set(
        `${HOME}/.claude/sessions/${w.files.size + 100}.json`,
        JSON.stringify({
          sessionId: reg.id,
          name: reg.name,
          cwd: reg.cwd ?? `C:/work/${reg.id}`,
          status: reg.status,
          startedAt: w.files.size,
          updatedAt: reg.updatedAt ?? 1,
          bridgeSessionId: reg.bridge,
          hostSessionId: reg.app,
        }),
      )
    },
    transcript: (id, rows) => {
      w.files.set(
        `${HOME}/.claude/projects/C--work-${id}/${id}.jsonl`,
        rows.map(([role, text]) => `${JSON.stringify({ type: role, message: { role, content: text } })}\n`).join(''),
      )
    },
    dropSession: id => {
      for (const [path, text] of w.files) if (text.includes(`"sessionId":"${id}"`)) w.files.delete(path)
    },
    setStatus: (id, status) => {
      for (const [path, text] of w.files) {
        if (!text.includes(`"sessionId":"${id}"`)) continue
        const row = JSON.parse(text) as Record<string, unknown>
        w.files.set(path, JSON.stringify({ ...row, status, updatedAt: Number(row.updatedAt) + 1 }))
      }
    },
  }
  mock.env(on, { USERPROFILE: HOME })
  on('command.register', (_, e) => {
    w.registered.push(e)

    return { value: { command: 'sessions' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => {
    if (w.hostFails) throw new Error('no id')

    return { value: HOST }
  })
  on('ui.open', (_, e) => {
    w.opened.push(e)
    w.open = true

    return { value: { isPlaced: true } }
  })
  on('ui.panes', () => ({
    value: w.open ? [{ id: 'session-grid', title: 'Sessions', isShown: true, isFocused: true, isPlaced: true }] : [],
  }))
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => {
    w.store.set(e.key, e.value)

    return { value: undefined }
  })
  on('fs.list', (_, e) => {
    const dir = slashed(e.path)
    if (dir.endsWith('/.claude/sessions')) w.listed.sessions += 1
    const names = new Map<string, 'file' | 'dir'>()
    for (const path of w.files.keys()) {
      if (!path.startsWith(`${dir}/`)) continue
      const rest = path.slice(dir.length + 1)
      names.set(rest.split('/')[0] ?? rest, rest.includes('/') ? 'dir' : 'file')
    }
    if (names.size === 0 && !(dir.endsWith('/.claude/sessions') && w.hasRegistryDir)) return { deny: 'ENOENT' }

    return { value: [...names].map(([name, kind]) => ({ name, kind, size: 1, mtimeMs: 0, isLink: false })) }
  })
  on('fs.read', async (_, e) => {
    if (slashed(e.path).endsWith('.jsonl')) {
      w.transcriptReads += 1
      await w.gate
    }
    const text = w.files.get(slashed(e.path))
    if (text === undefined) return { deny: 'ENOENT' }
    const from = e.offset ?? 0

    return { value: e.length === undefined ? text.slice(from) : text.slice(from, from + e.length) }
  })
  on('fs.exists', (_, e) => ({ value: w.files.has(slashed(e.path)) }))
  on('fs.stat', (_, e) => {
    const text = w.files.get(slashed(e.path))
    if (text === undefined) return { deny: 'ENOENT' }

    return { value: { kind: 'file', size: text.length, mtimeMs: 0, isLink: false, version: 1 } }
  })
  // The engine's own history, the one of this session.
  // Another session's (`id`) is read from its own file; one with none is refused, as the
  // engine refuses an id it cannot read.
  on('session.messages', (_, e) =>
    'id' in e && e.id !== undefined
      ? { value: { deny: 'no transcript for that session' } }
      : {
          value: [
            say('user', 'host question'),
            {
              ...say('assistant', 'host answer'),
              toolUses: w.hostTools.map((use, at) => ({ tool_use_id: `use${at}`, ...use })),
            },
          ],
        },
  )
  // What the engine does with a window's move when the plugin leaves it to it.
  on('ui.scroll', () => {
    w.scrollNext += 1

    return {}
  })
  on('tool.call', { tool: 'ListAgents' }, () => {
    w.agents.calls += 1
    if (w.agents.fails) return { deny: 'the service is down' }
    if (w.agents.text !== undefined) return { result: { listing: w.agents.text } }

    return { result: { listing: 'Peer sessions:', sections: [{ kind: 'peers', total: w.agents.rows.length, rows: w.agents.rows }] } }
  })
  on('tool.call', { tool: 'ReadCloudSession' }, (_, e) => {
    w.cloud.reads.push(e.session_id)
    const reply = w.cloud.replies.get(e.session_id)
    if (reply === 'fail') return { deny: 'cannot read' }

    return { result: reply ?? { ok: false, text: '' } }
  })
  on('session.send', (_, e) => {
    w.sent.push({ to: e.to, text: e.text })
    if (w.reply.current === 'reject') throw new Error('socket closed')

    return w.reply.current
  })

  return w
}

const CLOCK = { now: 1_000_000 }
const RUN = {
  command: 'sessions',
  args: 'plein',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 100 },
} as const

const ids = (...list: string[]) => list.map(id => ({ id, name: `Win ${id}` }))

/** A started session whose pane is opened by `/sessions`, drawn on a surface. */
async function openGrid(
  $: Engine,
  surface: 'terminal' | 'desktop' = 'desktop',
  size: { columns: number; rows: number } | null = { columns: 100, rows: 30 },
) {
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  await $.command.run(RUN)
  const ui = await $.ui.mount({ ...PANE, surface })
  if (size !== null) await ui.resize({ ...size, in: 'grid' })

  return ui
}

const texts = async (ui: Awaited<ReturnType<typeof openGrid>>) =>
  (await ui.findAll({ type: 'Text', in: 'grid' })).map(one => one.text)

test('/sessions is registered and opens a full-window pane (CA3)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'one', name: 'One' })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.command.run(RUN)
  await ui.resize({ columns: 100, rows: 30, in: 'grid' })

  expect(w.registered).toMatchObject([{ name: 'sessions' }, { name: 'whip' }])
  // `placement: "full"` (register.tsx) is not observable here: PaneOpenArgs says "A pane is full
  // on a surface while the person asked on that surface (their command, prompt or press there)"
  // and "An unasked open keeps a standing \"full\" but never earns one", so the engine drops it
  // from a test's open, which no person made. The pane, its title and Escape are checked instead.
  // The session's start opens no pane (the grid is in the chat); /sessions plein opens one.
  expect(w.opened).toMatchObject([{ id: 'session-grid', title: 'Sessions', closeOnEscape: true }])
  expect(await ui.find({ type: 'Client', key: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:one', in: 'grid' })).toBeDefined()
  await ui.unmount()
})

test('one window per registry file, with name, folder and status (CA4, CA6)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'alpha', name: 'Alpha', cwd: 'C:/work/alpha', status: 'busy' })
  w.addSession({ id: 'beta', name: 'Beta', cwd: 'C:/work/beta', status: 'idle' })
  w.addSession({ id: 'gamma', cwd: 'C:/work/gamma-dir' })
  // A key file, a file that is no JSON and one with no session id: all left alone.
  w.files.set(`${HOME}/.claude/sessions/1.abc.key`, 'secret')
  w.files.set(`${HOME}/.claude/sessions/2.json`, '{ not json')
  w.files.set(`${HOME}/.claude/sessions/3.json`, JSON.stringify({ cwd: '/x' }))
  w.files.set(`${HOME}/.claude/sessions/4.json`, JSON.stringify({ sessionId: '../evil', cwd: '/x' }))
  w.transcript('alpha', [
    ['user', 'first question'],
    ['assistant', 'the answer'],
    ['user', ''],
    ['user', '<system-reminder>noise</system-reminder>'],
  ])
  w.transcript('beta', [])
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await openGrid($, surface)

    for (const id of ['alpha', 'beta', 'gamma']) expect(await ui.find({ key: `win:${id}`, in: 'grid' })).toBeDefined()
    expect(await ui.findAll({ type: 'Input', in: 'grid' })).toHaveLength(3)
    const all = (await texts(ui)).join('\n')
    expect(all).toContain('Alpha')
    expect(all).toContain('C:/work/al')
    expect(all).toContain('occupé')
    expect(all).toContain('inactif')
    expect(all).toContain('gamma-dir')
    expect(all).toContain('inconnu')
    // The user's lines and the assistant's are told apart; noise and empty rows are not shown.
    expect(all).toContain('first question')
    expect(all).toContain('the answer')
    expect(all).not.toContain('system-reminder')
    expect(all).toContain('Aucun message pour l’instant')
    expect((await ui.find({ type: 'Text', text: /3 sessions/ }))?.text).toContain('0 masquée')
    expect((await ui.find({ key: 'input:alpha', in: 'grid' }))?.props.placeholder).toBeDefined()
    await ui.unmount()
  }
})

test('the registry is read again every two seconds (CA5)', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'one', name: 'One', status: 'idle' })
  w.addSession({ id: 'two', name: 'Two', status: 'idle' })
  const ui = await openGrid($)
  expect(await ui.find({ key: 'win:three', in: 'grid' })).toBeUndefined()

  w.addSession({ id: 'three', name: 'Three', status: 'busy' })
  w.setStatus('one', 'busy')
  w.dropSession('two')
  await clock.advance(2000)

  expect(await ui.find({ key: 'win:three', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:two', in: 'grid' })).toBeUndefined()
  expect(await ui.find({ key: 'win:one', in: 'grid' })).toBeDefined()
  expect((await texts(ui)).filter(t => t === '  occupé')).toHaveLength(2)
  await ui.unmount()
})

test('a closed pane stops the timer when the grid is off in the chat (CA5)', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'one', name: 'One' })
  w.store.set('band', false)
  const ui = await openGrid($)
  const before = w.listed.sessions
  await clock.advance(4000)
  expect(w.listed.sessions).toBeGreaterThan(before)

  // The person closes the pane: the next tick finds it gone and ends the timer.
  w.open = false
  await clock.advance(2000)
  const after = w.listed.sessions
  await clock.advance(10000)
  expect(w.listed.sessions).toBe(after)
  await ui.unmount()
})

test('minimize leaves the title bar; a second press restores (CA7)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  w.transcript('a', [['user', 'hello there']])
  const ui = await openGrid($)
  expect(await ui.find({ key: 'input:a', in: 'grid' })).toBeDefined()

  await ui.press({ key: 'min:a' })
  expect(await ui.find({ key: 'input:a', in: 'grid' })).toBeUndefined()
  expect((await texts(ui)).join('\n')).not.toContain('hello there')
  expect((await ui.find({ key: 'win:a', in: 'grid' }))?.props.height).toBe(3)
  expect(await ui.find({ key: 'min:a', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'input:b', in: 'grid' })).toBeDefined()

  await ui.press({ key: 'min:a' })
  expect(await ui.find({ key: 'input:a', in: 'grid' })).toBeDefined()
  expect((await texts(ui)).join('\n')).toContain('hello there')
  await ui.unmount()
})

test('la poignée étire une fenêtre jusqu’au pointeur, « = » la remet, et la taille est gardée', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  const ui = await openGrid($, 'desktop', { columns: 120, rows: 40 })
  const width = async (id: string) => (await ui.find({ key: `win:${id}`, in: 'grid' }))?.props.width as number
  expect(await width('a')).toBe(await width('b'))
  // Un clic sur la poignée : le coin bas-droit suit le pointeur.
  await ui.press({ key: 'grip-btn:a' })
  await ui.pointer({ type: 'move', x: 89, y: 10 })
  expect(await width('a')).toBe(90)
  expect(await width('b')).toBe(30)
  // Un clic la pose : le pointeur ne la bouge plus.
  await ui.pointer({ type: 'down', x: 89, y: 10, button: 'left' })
  await ui.pointer({ type: 'up', x: 89, y: 10, button: 'left' })
  await ui.pointer({ type: 'move', x: 50, y: 10 })
  expect(await width('a')).toBe(90)
  expect((w.store.get('layout') as { sizes?: Record<string, { w: number }> }).sizes?.a?.w).toBeGreaterThan(1)
  await ui.press({ key: 'size:reset:a' })
  expect(await width('a')).toBe(await width('b'))
  expect(await ui.find({ key: 'size:reset:a', in: 'grid' })).toBeUndefined()
  await ui.unmount()
})

test('✥ prend une fenêtre, « Déposer ici » la pose à la place d’une autre, comme sous Windows', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  const ui = await openGrid($, 'desktop', { columns: 120, rows: 40 })
  await ui.press({ key: 'grab:a' })
  expect(await ui.find({ key: 'drop-btn:c', in: 'grid' })).toBeDefined()
  await ui.press({ key: 'drop-btn:c' })
  expect((w.store.get('layout') as { order: string[] }).order).toEqual(['b', 'c', 'a'])
  expect(await ui.find({ key: 'drop-btn:c', in: 'grid' })).toBeUndefined()
  // Annuler ne bouge rien.
  await ui.press({ key: 'grab:b' })
  await ui.press({ key: 'drop-btn:b' })
  expect((w.store.get('layout') as { order: string[] }).order).toEqual(['b', 'c', 'a'])
  await ui.unmount()
})

test('la disposition : en lignes, en colonnes ou N par rangée, gardée', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  const ui = await openGrid($, 'desktop', { columns: 120, rows: 60 })
  const top = async (id: string) => (await ui.find({ key: `win:${id}`, in: 'grid' }))?.props.top as number
  await ui.press({ key: 'arrange:1' })
  expect(new Set([await top('a'), await top('b'), await top('c')]).size).toBe(3)
  await ui.press({ key: 'arrange:12' })
  expect(new Set([await top('a'), await top('b'), await top('c')]).size).toBe(1)
  expect((w.store.get('layout') as { perLine?: number }).perLine).toBe(12)
  await ui.press({ key: 'arrange:0' })
  expect((w.store.get('layout') as { perLine?: number }).perLine).toBeUndefined()
  await ui.unmount()
})

test('maximize fills the grid and restore puts the window back (CA8)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  const ui = await openGrid($)
  const beforeB = (await ui.find({ key: 'win:b', in: 'grid' }))?.props
  expect(beforeB).toMatchObject({ left: 50, top: 0, width: 50 })

  await ui.press({ key: 'max:b' })
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeUndefined()
  expect((await ui.find({ key: 'win:b', in: 'grid' }))?.props).toMatchObject({ left: 0, top: 0, width: 100, height: 30 })

  await ui.press({ key: 'max:b' })
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
  expect((await ui.find({ key: 'win:b', in: 'grid' }))?.props).toMatchObject({ left: 50, top: 0, width: 50 })
  await ui.unmount()
})

test('a window dragged by its title bar onto another takes its place (CA9)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  const ui = await openGrid($)
  const order = async () =>
    (await Promise.all(['a', 'b', 'c'].map(async id => [id, (await ui.find({ key: `win:${id}`, in: 'grid' }))?.props] as const)))
      .sort(([, p], [, q]) => Number(p?.top) - Number(q?.top) || Number(p?.left) - Number(q?.left))
      .map(([id]) => id)
  expect(await order()).toEqual(['a', 'b', 'c'])

  // Down on a's title bar (row 1), over b, up there: a takes b's place.
  await ui.pointer({ type: 'down', x: 5, y: 1, button: 'left' })
  await ui.pointer({ type: 'move', x: 60, y: 4, button: 'left' })
  expect((await ui.find({ key: 'win:b', in: 'grid' }))?.props.borderColor).toBe('#d97757')
  await ui.pointer({ type: 'up', x: 60, y: 4, button: 'left' })
  expect(await order()).toEqual(['b', 'a', 'c'])
  expect((w.store.get('layout') as { order: string[] }).order).toEqual(['b', 'a', 'c'])

  // Released outside the grid, on the same window, or pressed off a title bar: nothing moves.
  await ui.pointer({ type: 'down', x: 5, y: 1, button: 'left' })
  await ui.pointer({ type: 'up', x: 400, y: 4, button: 'left' })
  await ui.pointer({ type: 'down', x: 5, y: 1, button: 'left' })
  await ui.pointer({ type: 'up', x: 6, y: 2, button: 'left' })
  await ui.pointer({ type: 'down', x: 5, y: 8, button: 'left' })
  await ui.pointer({ type: 'up', x: 60, y: 4, button: 'left' })
  await ui.pointer({ type: 'up', x: 60, y: 4, button: 'left' })
  expect(await order()).toEqual(['b', 'a', 'c'])

  // The buttons do the same without a pointer.
  await ui.press({ key: 'left:a' })
  expect(await order()).toEqual(['a', 'b', 'c'])
  await ui.press({ key: 'right:a' })
  expect(await order()).toEqual(['b', 'a', 'c'])
  await ui.unmount()
})

test('hiding takes a window off the grid without touching its session; it can be shown again (CA10, CA11)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  const ui = await openGrid($)

  await ui.press({ key: 'hide:b' })
  expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeUndefined()
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
  expect(w.sent).toEqual([])
  expect(w.files.size).toBe(3)
  expect((await ui.find({ type: 'Text', text: /3 sessions/ }))?.text).toBe('3 sessions · 1 masquée')
  const button = await ui.find({ type: 'Button', key: 'show:b' })
  expect(button?.text).toContain('Win b')

  await ui.press({ key: 'show:b' })
  expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'show:b' })).toBeUndefined()
  // b comes back where it was: the grid order is the saved one.
  expect((await ui.find({ key: 'win:b', in: 'grid' }))?.props).toMatchObject({ left: 50, top: 0 })

  await ui.press({ key: 'hide:a' })
  await ui.press({ key: 'hide:b' })
  await ui.press({ key: 'hide:c' })
  expect(await ui.find({ type: 'Client' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /masquées/ }))?.text).toBeDefined()
  // The three buttons that show a window again (the pane has the filters' buttons too).
  const shows = (await ui.findAll({ type: 'Button' })).filter(b => String(b.props.key).startsWith('show:'))
  expect(shows).toHaveLength(3)
  await ui.unmount()
})

test('a message goes to that session only, and the field is cleared (CA12)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('alpha-id', 'beta-id')) w.addSession(reg)
  const ui = await openGrid($)

  await ui.input({ key: 'input:alpha-id', text: 'hello', kind: 'change' })
  expect((await ui.find({ key: 'input:alpha-id', in: 'grid' }))?.props.value).toBe('hello')
  await ui.input({ key: 'input:alpha-id', text: '  hello  ' })

  expect(w.sent).toEqual([{ to: expect.anything(), text: 'hello' }])
  expect(JSON.stringify(w.sent[0]?.to)).toContain('alpha-id')
  expect(JSON.stringify(w.sent[0]?.to)).not.toContain('beta-id')
  expect((await ui.find({ key: 'input:alpha-id', in: 'grid' }))?.props.value).toBe('')
  expect((await texts(ui)).join('\n')).toContain('✓ envoyé')
  expect((await texts(ui)).join('\n').match(/✓ envoyé/g)).toHaveLength(1)

  // Nothing is sent for an empty entry, or one of blanks.
  await ui.input({ key: 'input:alpha-id', text: '' })
  await ui.input({ key: 'input:beta-id', text: '   \n ' })
  expect(w.sent).toHaveLength(1)
  await ui.unmount()
})

test('the delivery notice fades away', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  const ui = await openGrid($)
  await ui.input({ key: 'input:a', text: 'hi' })
  expect((await texts(ui)).join('\n')).toContain('✓ envoyé')

  await clock.advance(6000)
  expect((await texts(ui)).join('\n')).not.toContain('✓ envoyé')
  await ui.unmount()
})

test('a refused or failed send says why and keeps the text (CA13)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  const ui = await openGrid($)

  w.reply.current = { isDelivered: false, reason: 'the recipient is gone' }
  await ui.input({ key: 'input:a', text: 'keep me', kind: 'change' })
  await ui.input({ key: 'input:a', text: 'keep me' })
  expect((await texts(ui)).join('\n')).toContain('⚠ the recipient is gone')
  expect((await ui.find({ key: 'input:a', in: 'grid' }))?.props.value).toBe('keep me')

  w.reply.current = 'reject'
  await ui.input({ key: 'input:a', text: 'keep me' })
  expect((await texts(ui)).join('\n')).toContain('⚠ ')
  expect((await texts(ui)).join('\n')).not.toContain('✓ envoyé')
  expect((await ui.find({ key: 'input:a', in: 'grid' }))?.props.value).toBe('keep me')

  w.reply.current = { isDelivered: true }
  await ui.input({ key: 'input:a', text: 'keep me' })
  expect((await ui.find({ key: 'input:a', in: 'grid' }))?.props.value).toBe('')
  expect(w.sent).toHaveLength(3)
  await ui.unmount()
})

test('the arrangement is kept in the store and found again, new sessions last (CA14)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  let ui = await openGrid($)
  await ui.press({ key: 'max:a' })
  await ui.press({ key: 'max:a' })
  await ui.press({ key: 'right:a' })
  await ui.press({ key: 'min:c' })
  await ui.press({ key: 'hide:b' })
  expect(w.store.get('layout')).toEqual({ order: ['b', 'a', 'c'], minimized: ['c'], hidden: ['b'] })
  w.open = false
  await ui.unmount()

  // A later reopening: `a` stays, `c` is gone, `d` is new.
  w.dropSession('c')
  w.addSession({ id: 'd', name: 'Win d' })
  ui = await openGrid($)
  expect(w.store.get('layout')).toEqual({ order: ['b', 'a', 'd'], minimized: [], hidden: ['b'] })
  expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeUndefined()
  const left = async (id: string) => (await ui.find({ key: `win:${id}`, in: 'grid' }))?.props.left
  expect([await left('a'), await left('d')]).toEqual([0, 50])
  expect(await ui.find({ key: 'show:b' })).toBeDefined()
  await ui.unmount()
})

test('a saved arrangement of the wrong shape gives the default one (CA14)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  for (const bad of ['text', 12, null, [1, 2], { order: 'a' }, { order: [], minimized: 'x', hidden: [] }]) {
    w.store.set('layout', bad)
    const ui = await openGrid($)

    expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
    expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeDefined()
    expect(w.store.get('layout')).toEqual({ order: ['a', 'b'], minimized: [], hidden: [] })
    await ui.unmount()
    w.open = false
  }
})

test('no registry, or an empty one, says so (CA15)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.hasRegistryDir = false
  w.store.set('layout', { order: ['gone'], minimized: [], hidden: [] })
  const ui = await openGrid($, 'desktop', null)

  expect((await ui.find({ type: 'Text', text: /Aucune session en cours/ }))?.text).toBeDefined()
  expect(await ui.find({ type: 'Client' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /0 session/ }))?.text).toContain('0 masquée')
  // An unreadable registry does not wipe what was saved.
  expect(w.store.get('layout')).toEqual({ order: ['gone'], minimized: [], hidden: [] })
  await ui.unmount()
})

test('an empty registry folder says so too (CA15)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  const ui = await openGrid($, 'desktop', null)

  expect((await ui.find({ type: 'Text', text: /Aucune session en cours/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('a session that leaves takes its window with it and no other (CA16)', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  w.transcript('c', [['assistant', 'still here']])
  const ui = await openGrid($)

  w.dropSession('b')
  await clock.advance(2000)
  expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeUndefined()
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
  expect((await texts(ui)).join('\n')).toContain('still here')

  w.dropSession('a')
  w.dropSession('c')
  await clock.advance(2000)
  expect((await ui.find({ type: 'Text', text: /Aucune session/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('no history gives a notice, the other windows are fine (CA17)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c', 'd')) w.addSession(reg)
  // a and b have no transcript at all; d's file is long and its first line is cut short.
  w.transcript('c', [['user', 'only c']])
  const rows = [
    '{"type":"user","message":{"role":"user","content":"cut at the e',
    JSON.stringify({ type: 'user', message: { role: 'user', content: 'from the file' } }),
    'not json at all',
    JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'x' }, { type: 'text', text: 'file answer' }] } }),
    JSON.stringify({ type: 'assistant', isSidechain: true, message: { role: 'assistant', content: 'side' } }),
    JSON.stringify({ type: 'user', isMeta: true, message: { role: 'user', content: 'meta' } }),
    JSON.stringify({ type: 'attachment', message: { role: 'user', content: 'attached' } }),
    // ce que la grille envoie : en tête de tour (ligne méta) et pendant un tour (pièce jointe)
    JSON.stringify({ type: 'user', isMeta: true, message: { role: 'user', content: 'Another session sent:\n<cross-session-message from="x">\nsent from the grid\n</cross-session-message>' } }),
    JSON.stringify({ type: 'attachment', attachment: { type: 'queued_command', prompt: '<cross-session-message from="x">\nsent mid-turn\n</cross-session-message>' } }),
  ]
  w.files.set(`${HOME}/.claude/projects/C--work-d/d.jsonl`, `${'x'.repeat(70000)}\n${rows.join('\n')}\n`)
  const ui = await openGrid($)
  const all = (await texts(ui)).join('\n')

  expect(all.match(/Historique indisponible/g)).toHaveLength(2)
  expect(all).toContain('only c')
  expect(all).toContain('from the file')
  expect(all).toContain('file answer')
  expect(all).toContain('sent from the grid')
  expect(all).toContain('sent mid-turn')
  for (const nope of ['cut at the e', 'side', 'meta', 'attached', 'xxxx']) expect(all).not.toContain(nope)
  for (const id of ['a', 'b', 'c', 'd']) expect(await ui.find({ key: `win:${id}`, in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'input:a', in: 'grid' })).toBeDefined()
  await ui.unmount()
})

test('long names and folders are cut with an ellipsis and the buttons stay (CA18)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'N'.repeat(120), cwd: `C:/${'dir/'.repeat(60)}` })
  w.addSession({ id: 'b', name: 'short', cwd: 'C:/short' })
  for (const columns of [100, 60, 36]) {
    const ui = await openGrid($, 'desktop', { columns, rows: 20 })
    const bar = (await texts(ui)).filter(t => t.includes('…'))

    expect(bar.length).toBeGreaterThan(0)
    for (const t of bar) expect(t.length).toBeLessThan(columns)
    for (const key of ['left', 'right', 'min', 'max', 'hide']) {
      expect(await ui.find({ key: `${key}:a`, in: 'grid' })).toBeDefined()
    }
    await ui.unmount()
    w.open = false
  }
})

test('this session is in the grid, marked, with no field to write to itself', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: HOST, name: 'Host' })
  w.addSession({ id: 'other', name: 'Other' })
  const ui = await openGrid($)

  expect(await ui.find({ key: `win:${HOST}`, in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: `input:${HOST}`, in: 'grid' })).toBeUndefined()
  expect(await ui.find({ key: 'input:other', in: 'grid' })).toBeDefined()
  expect((await texts(ui)).join('\n')).toContain('cette session')
  expect((await texts(ui)).join('\n')).toContain('host answer')
  // A forged message cannot make it write to itself.
  await ui.post({ type: 'send', id: HOST, text: 'me' })
  expect(w.sent).toEqual([])
  // The help line says what the receiver gets.
  expect((await ui.find({ type: 'Text', text: /message d’une session pair/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('what the grid posts is not trusted', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  const ui = await openGrid($)

  const forged: JsonValue[] = [
    null,
    'hide',
    42,
    [],
    {},
    { type: 'hide' },
    { type: 'hide', id: 7 },
    { type: 'hide', id: 'nobody' },
    { type: 'explode', id: 'a' },
    { type: 'move', id: 'a' },
    { type: 'move', id: 'a', toId: 'nobody' },
    { type: 'move', id: 'a', toId: 'a' },
    { type: 'send', id: 'a' },
    { type: 'send', id: 'a', text: 5 },
    { type: 'send', id: 'a', text: '  ' },
  ]
  for (const bad of forged) await ui.post(bad)
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeDefined()
  expect(w.sent).toEqual([])
  expect(w.store.get('layout')).toEqual({ order: ['a', 'b'], minimized: [], hidden: [] })

  await ui.post({ type: 'send', id: 'a', text: 'x'.repeat(30000) })
  expect(w.sent).toEqual([])
  expect((await texts(ui)).join('\n')).toContain('⚠ Message trop long.')
  await ui.unmount()
})

test('a pane too small for a grid shows a count (widget)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(RUN)
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, placement: 'widget' }, surface: 'desktop' })

  expect((await ui.find({ type: 'Text' }))?.text).toBe('2 sessions · 0 masquée')
  expect(await ui.find({ type: 'Client' })).toBeUndefined()
  await ui.unmount()
})

test('a surface with no Client lists the sessions', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'Alpha', status: 'busy' })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run(RUN)
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect((await ui.find({ type: 'Text', text: /Alpha \(busy\)/ }))?.text).toBeDefined()
  await ui.unmount()
})

/** Opens the grid with a transcript read that waits for `release`, then runs `during` meanwhile. */
async function withSlowRefresh(
  $: Engine,
  w: World,
  clock: ReturnType<typeof mock.clock>,
  ui: Awaited<ReturnType<typeof openGrid>>,
  during: () => Promise<void>,
) {
  let release = () => {}
  w.gate = new Promise<void>(resolve => {
    release = resolve
  })
  w.setStatus('a', 'busy')
  const tick = clock.advance(2000)
  await clock.settle()
  await during()
  w.gate = undefined
  release()
  await tick
  await ui.find({ key: 'win:a', in: 'grid' })
}

test('a click made while the history is read is not undone by that refresh', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  w.transcript('a', [['user', 'one']])
  w.transcript('b', [['user', 'two']])
  const ui = await openGrid($)

  await withSlowRefresh($, w, clock, ui, async () => {
    await ui.press({ key: 'min:a' })
    await ui.press({ key: 'hide:b' })
  })

  expect((await ui.find({ key: 'win:a', in: 'grid' }))?.props.height).toBe(3)
  expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeUndefined()
  expect(w.store.get('layout')).toEqual({ order: ['a', 'b'], minimized: ['a'], hidden: ['b'] })
  await clock.advance(2000)
  expect((await ui.find({ key: 'win:a', in: 'grid' }))?.props.height).toBe(3)
  await ui.unmount()
})

test('a send answered while the history is read keeps its notice', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  w.transcript('a', [['user', 'one']])
  const ui = await openGrid($)

  await withSlowRefresh($, w, clock, ui, async () => {
    await ui.input({ key: 'input:a', text: 'hi' })
  })

  expect((await texts(ui)).join('\n')).toContain('✓ envoyé')
  expect((await ui.find({ key: 'input:a', in: 'grid' }))?.props.value).toBe('')
  await ui.unmount()
})

test('a session missing from one reading keeps its place for a while', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  const ui = await openGrid($)
  await ui.press({ key: 'hide:b' })
  await ui.press({ key: 'min:a' })

  w.dropSession('b')
  await clock.advance(2000)
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'show:b' })).toBeUndefined()
  expect(w.store.get('layout')).toEqual({ order: ['a', 'b'], minimized: ['a'], hidden: ['b'] })

  w.addSession({ id: 'b', name: 'Win b' })
  await clock.advance(2000)
  expect(await ui.find({ key: 'show:b' })).toBeDefined()

  w.dropSession('b')
  await clock.advance(12000)
  expect(w.store.get('layout')).toEqual({ order: ['a'], minimized: ['a'], hidden: [] })
  await ui.unmount()
})

test('a registry that cannot be read this time changes nothing', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  const ui = await openGrid($)
  await ui.press({ key: 'hide:b' })
  const saved = w.store.get('layout')

  const files = new Map(w.files)
  w.files.clear()
  w.hasRegistryDir = false
  await clock.advance(20000)
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'show:b' })).toBeDefined()
  expect(w.store.get('layout')).toEqual(saved)

  for (const [path, text] of files) w.files.set(path, text)
  w.hasRegistryDir = true
  await clock.advance(2000)
  expect(await ui.find({ key: 'win:a', in: 'grid' })).toBeDefined()
  await ui.unmount()
})

test('a transcript is read from its file once in a while, not at every tick', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A', status: 'busy' })
  w.transcript('a', [['user', 'one']])
  const ui = await openGrid($)
  expect(w.transcriptReads).toBe(1)

  // The registry file is touched at every tick, as a busy session does.
  for (const at of [1, 2, 3, 4]) {
    w.setStatus('a', 'busy')
    await clock.advance(1000)
    expect(w.transcriptReads).toBe(at < 4 ? 1 : 2)
  }
  await ui.unmount()
})

test('with no way to tell which session this is, nothing is sent', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.hostFails = true
  w.addSession({ id: 'a', name: 'A' })
  const ui = await openGrid($)
  await ui.input({ key: 'input:a', text: 'hi' })

  expect(w.sent).toEqual([])
  expect((await texts(ui)).join('\n')).toContain('envoi désactivé')
  await ui.unmount()
})

const BAND = {
  plugin: 'session-grid',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 24, bodyColumns: 100, scroll: { offset: 0, bodyRows: 23 }, view: {} },
} as const

test('/sessions opens the grid over the whole window, the chef and buddies on it, and nothing above the prompt', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'one', name: 'One' })
  w.store.delete('whip.off')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(w.opened).toHaveLength(0)
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await band.find({ type: 'Client', key: 'grid' })).toBeUndefined()
  expect(await band.find({ type: 'Svg' })).toBeUndefined()
  await band.unmount()

  const res = await $.command.run({ ...RUN, args: '' })
  expect(res).toMatchObject({ text: expect.stringContaining('plein écran') })
  expect(w.opened).toMatchObject([{ placement: 'full' }])
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.resize({ columns: 100, rows: 30, in: 'grid' })
  expect(await ui.find({ key: 'whip-hitbox' })).toBeUndefined()
  expect(await ui.find({ type: 'Client', key: 'grid' })).toBeDefined()
  // un buddy par fenêtre, et le chef après son premier pas
  expect(await ui.find({ key: 'buddy:one' })).toBeDefined()
  await clock.advance(300)
  expect(await ui.find({ key: 'chef' })).toBeDefined()
  await ui.unmount()
})

// ---------------------------------------------------------------------------
// Remote Control and cloud sessions, listed by the engine's ListAgents.
// ---------------------------------------------------------------------------

const ROBLOX = { name: 'Roblox analysis', ref: '251ff8', id: 'session_roblox1', type: 'Remote Control', status: 'running' }
const SKILL = { name: 'Skill dev', ref: 'b3b15b', type: 'cloud', status: 'idle' }
const OFFLINE = { name: 'Instagram', ref: '3d8ad6', type: 'Remote Control', status: 'offline' }

test('remote and cloud sessions get a window with a badge; offline ones are counted, not shown', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'one', name: 'One' })
  w.addSession({ id: 'bridged', name: 'Bridged local', bridge: 'session_bridge9' })
  w.agents.rows = [
    ROBLOX,
    SKILL,
    OFFLINE,
    { ...OFFLINE, name: 'Gone', ref: 'aaaaaa' },
    // A local session is listed too, as `interactive`: not drawn twice.
    { name: 'Local listed', ref: 'f57f53', type: 'interactive', status: 'busy' },
    // The same session as a local one, by name and by its Remote Control id.
    { name: 'One', ref: '111111', id: 'session_other', type: 'Remote Control', status: 'idle' },
    { name: 'Not the same name', ref: '222222', id: 'session_bridge9', type: 'Remote Control', status: 'idle' },
    // Rows that make no sense are skipped, nothing more.
    { name: 5, type: 'cloud' },
    { name: 'No type' },
    null as unknown as Agent,
  ]
  for (const surface of ['terminal', 'desktop'] as const) {
    // Wide enough for a title bar to hold the badge, the status and the place.
    const ui = await openGrid($, surface, { columns: 160, rows: 30 })
    const all = (await texts(ui)).map(t => t.trim())

    expect(await ui.find({ key: 'win:remote:session_roblox1', in: 'grid' })).toBeDefined()
    expect(await ui.find({ key: 'win:remote:b3b15b', in: 'grid' })).toBeDefined()
    for (const key of ['3d8ad6', 'aaaaaa', 'f57f53', '111111', '222222', 'session_other', 'session_bridge9']) {
      expect(await ui.find({ key: `win:remote:${key}`, in: 'grid' })).toBeUndefined()
    }
    // Both local sessions, and both remote ones: a name is enough to write to.
    expect(await ui.findAll({ type: 'Input', in: 'grid' })).toHaveLength(4)
    expect(all).toContain('Remote')
    expect(all).toContain('Cloud')
    expect(all.filter(t => t === 'session distante')).toHaveLength(2)
    expect((await ui.find({ type: 'Text', text: /hors ligne/ }))?.text).toBe('4 sessions · 0 masquée · 2 hors ligne')
    // The badge has a color of its own, apart from the status dot's.
    const badge = await ui.find({ type: 'Text', text: '  Remote', in: 'grid' })
    const cloud = await ui.find({ type: 'Text', text: '  Cloud', in: 'grid' })
    expect(badge?.props.color).toBeDefined()
    expect(cloud?.props.color).not.toBe(badge?.props.color)
    await ui.unmount()
    w.open = false
  }
})

test('the sessions that ListAgents gives as text only are read line by line', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.agents.text = [
    'Peer sessions (6):',
    '  REA installation [f57f53]  ·  interactive  ·  busy  ·  Claude Desktop session  ·  started 20h ago',
    '  Roblox Studio project analysis [251ff8]  ·  Remote Control  ·  running',
    '  Skill /dev avec Opus et Sonnet [b3b15b]  ·  cloud  ·  idle  ·  session_cloud42',
    '  Instagram [3d8ad6]  ·  Remote Control  ·  offline',
    '  No short ref  ·  Remote Control  ·  busy',
    'a line that is nothing  ·',
    `  ${'long '.repeat(500)} [zz]  ·  cloud  ·  idle`,
    '',
  ].join('\n')
  const ui = await openGrid($)

  expect(await ui.find({ key: 'win:remote:251ff8', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:remote:session_cloud42', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:remote:No-short-ref', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:remote:zz', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:remote:f57f53', in: 'grid' })).toBeUndefined()
  expect(await ui.find({ key: 'win:remote:3d8ad6', in: 'grid' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /hors ligne/ }))?.text).toContain('1 hors ligne')
  expect((await texts(ui)).every(t => t.length < 400)).toBe(true)
  await ui.unmount()
})

test('a message goes to the id, else to "Name [ref]", else to the name; with neither there is no field', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'local', name: 'Local' })
  w.agents.rows = [
    ROBLOX,
    SKILL,
    { name: 'Plain name', type: 'cloud', status: 'idle' },
    { ref: 'dead01', type: 'cloud', status: 'idle' },
  ]
  const ui = await openGrid($, 'desktop', { columns: 160, rows: 40 })
  const last = () => w.sent[w.sent.length - 1]

  // With an id: the session id, as before.
  await ui.input({ key: 'input:remote:session_roblox1', text: ' hello remote ' })
  expect(w.sent).toHaveLength(1)
  expect(last()?.text).toBe('hello remote')
  expect(JSON.stringify(last()?.to)).toContain('session_roblox1')
  expect(JSON.stringify(last()?.to)).not.toContain('remote:')
  expect((await ui.find({ key: 'input:remote:session_roblox1', in: 'grid' }))?.props.value).toBe('')

  // With no id: the name the listing shows, with its ref.
  await ui.input({ key: 'input:remote:b3b15b', text: 'to the cloud' })
  expect(w.sent).toHaveLength(2)
  expect(last()?.to).toBe('Skill dev [b3b15b]')
  expect(last()?.text).toBe('to the cloud')

  // With a name alone: the name.
  await ui.input({ key: 'input:remote:Plain-name', text: 'by name' })
  expect(w.sent).toHaveLength(3)
  expect(last()?.to).toBe('Plain name')

  // With neither a name nor an id: a note says why, and a forged post sends nothing.
  expect(await ui.find({ key: 'input:remote:dead01', in: 'grid' })).toBeUndefined()
  expect((await texts(ui)).join('\n')).toContain('Ni nom ni identifiant utilisable')
  await ui.post({ type: 'send', id: 'remote:dead01', text: 'hi' })
  await ui.post({ type: 'send', id: 'remote:session_nobody', text: 'hi' })
  expect(w.sent).toHaveLength(3)

  // A refusal says why, as for a local session.
  w.reply.current = { isDelivered: false, reason: 'session not running' }
  await ui.input({ key: 'input:remote:session_roblox1', text: 'again' })
  expect((await texts(ui)).join('\n')).toContain('⚠ session not running')
  await ui.unmount()
})

test('ListAgents is asked every 15 seconds at most, and a failure keeps the last list', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.agents.rows = [ROBLOX]
  const ui = await openGrid($)
  const first = w.agents.calls
  expect(first).toBeGreaterThan(0)

  // The registry is read every 2 seconds; the list of remote sessions is not.
  w.agents.rows = [ROBLOX, SKILL]
  await clock.advance(12000)
  expect(w.agents.calls).toBe(first)
  expect(await ui.find({ key: 'win:remote:b3b15b', in: 'grid' })).toBeUndefined()
  await clock.advance(4000)
  expect(w.agents.calls).toBe(first + 1)
  expect(await ui.find({ key: 'win:remote:b3b15b', in: 'grid' })).toBeDefined()

  // The service fails, then answers nonsense, then an exception: the windows stay.
  w.agents.fails = true
  await clock.advance(16000)
  expect(w.agents.calls).toBe(first + 2)
  expect(await ui.find({ key: 'win:remote:b3b15b', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'win:remote:session_roblox1', in: 'grid' })).toBeDefined()
  await clock.advance(16000)
  expect(w.agents.calls).toBe(first + 3)
  expect(await ui.find({ key: 'win:remote:session_roblox1', in: 'grid' })).toBeDefined()

  // It answers again: the list is the new one.
  w.agents.fails = false
  w.agents.rows = [SKILL]
  await clock.advance(16000)
  expect(await ui.find({ key: 'win:remote:session_roblox1', in: 'grid' })).toBeUndefined()
  expect(await ui.find({ key: 'win:remote:b3b15b', in: 'grid' })).toBeDefined()
  await ui.unmount()
})

test('the history of a remote session is read through ReadCloudSession, every 20 seconds at most', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.agents.rows = [ROBLOX, SKILL, { name: 'Third', ref: 'c0ffee', id: 'session_third', type: 'cloud', status: 'idle' }]
  w.cloud.replies.set('session_roblox1', {
    ok: true,
    text: 'User: first question\nAssistant: first answer\nand it goes on\n\nUser: <system-reminder>noise</system-reminder>',
  })
  w.cloud.replies.set('Skill dev', { ok: false, text: 'no such session' })
  w.cloud.replies.set('session_third', 'fail')
  const ui = await openGrid($)
  const all = (await texts(ui)).join('\n')

  // A session with an id is read by it, one without by its name.
  expect([...w.cloud.reads].sort()).toEqual(['Skill dev', 'session_roblox1', 'session_third'])
  expect(all).toContain('first question')
  // The message keeps its lines, wrapped under their mark.
  expect(all).toMatch(/first answer[\s▖▘▐◣]*\n[\s▖▘▐◣]*and it goes on/)
  expect(all).not.toContain('system-reminder')
  expect(all.match(/Historique indisponible/g)).toHaveLength(2)

  await clock.advance(18000)
  expect(w.cloud.reads).toHaveLength(3)
  await clock.advance(2000)
  expect(w.cloud.reads).toHaveLength(6)

  // A window that is minimized or hidden is not read.
  await ui.press({ key: 'min:remote:session_roblox1' })
  await ui.press({ key: 'hide:remote:b3b15b' })
  await clock.advance(20000)
  expect(w.cloud.reads.slice(6).sort()).toEqual(['session_third'])
  await ui.unmount()
})

test('remote windows are moved, minimized, maximized, hidden and kept like the others', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'local', name: 'Local' })
  w.agents.rows = [ROBLOX, SKILL]
  const a = 'remote:session_roblox1'
  const b = 'remote:b3b15b'
  let ui = await openGrid($)
  const layout = () => w.store.get('layout') as { order: string[]; minimized: string[]; hidden: string[] }
  expect(layout().order).toEqual(['local', a, b])

  await ui.press({ key: `right:${a}` })
  await ui.press({ key: `min:${a}` })
  await ui.press({ key: `hide:${b}` })
  expect(layout()).toEqual({ order: ['local', b, a], minimized: [a], hidden: [b] })
  expect((await ui.find({ key: `win:${a}`, in: 'grid' }))?.props.height).toBe(3)
  expect((await ui.find({ type: 'Button', key: `show:${b}` }))?.text).toContain('Skill dev')
  await ui.press({ key: `show:${b}` })
  await ui.press({ key: `max:${b}` })
  expect((await ui.find({ key: `win:${b}`, in: 'grid' }))?.props).toMatchObject({ left: 0, top: 0, width: 100, height: 30 })
  await ui.press({ key: `max:${b}` })
  // A forged move to or from a window that is not there changes nothing.
  await ui.post({ type: 'move', id: a, toId: 'remote:nobody' })
  await ui.post({ type: 'hide', id: 'remote:nobody' })
  expect(layout()).toEqual({ order: ['local', b, a], minimized: [a], hidden: [] })

  // It is found again at the next opening, in the same place.
  w.open = false
  await ui.unmount()
  ui = await openGrid($)
  expect(layout()).toEqual({ order: ['local', b, a], minimized: [a], hidden: [] })

  // A session that leaves the list keeps its place for the grace, then goes.
  w.agents.rows = [SKILL]
  await clock.advance(16000)
  expect(layout().order).toEqual(['local', b, a])
  expect(await ui.find({ key: `win:${a}`, in: 'grid' })).toBeUndefined()
  await clock.advance(12000)
  expect(layout().order).toEqual(['local', b])
  await ui.unmount()
})

test('a saved remote arrangement survives a ListAgents that fails when the grid opens', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'local', name: 'Local' })
  const saved = { order: ['remote:b3b15b', 'local', 'remote:session_roblox1'], minimized: ['remote:b3b15b'], hidden: [] }
  w.store.set('layout', saved)
  w.agents.fails = true
  const ui = await openGrid($)

  expect(w.store.get('layout')).toEqual(saved)
  expect(await ui.find({ key: 'win:local', in: 'grid' })).toBeDefined()
  await clock.advance(30000)
  expect(w.store.get('layout')).toEqual(saved)

  w.agents.fails = false
  w.agents.rows = [ROBLOX, SKILL]
  await clock.advance(16000)
  expect(w.store.get('layout')).toEqual(saved)
  expect((await ui.find({ key: 'win:remote:b3b15b', in: 'grid' }))?.props).toMatchObject({ left: 0, top: 0, height: 3 })
  expect((await ui.find({ key: 'win:local', in: 'grid' }))?.props).toMatchObject({ left: 50, top: 0 })
  await ui.unmount()
})

// ---------------------------------------------------------------------------
// Whole messages, wrapped and scrolled as in a terminal.
// ---------------------------------------------------------------------------

describe('wrapping', () => {
  test('wrapLine cuts at blanks, and a word longer than a line where it must', () => {
    expect(wrapLine('one two three four', 9)).toEqual(['one two', 'three', 'four'])
    expect(wrapLine('short', 20)).toEqual(['short'])
    expect(wrapLine('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij'])
    expect(wrapLine('aa bbbbbbbb', 4)).toEqual(['aa', 'bbbb', 'bbbb'])
    expect(wrapLine('x'.repeat(10), 0).every(line => line.length === 1)).toBe(true)
    expect(wrapLine('ab😀cd', 3).join('')).toBe('ab😀cd')
  })

  test('cut and cleanBlock', () => {
    expect(cut('abc', 5)).toBe('abc')
    expect(cut('abcdef', 3)).toBe('abc … [tronqué]')
    expect(cleanBlock('  one \u0007 two\r\n\r\n\r\n\r\nthree\tx  ')).toBe('one   two\n\nthree  x')
    expect(bodyLines([{ role: 'tool', text: 'Bash(ls)' }], 20)).toEqual([{ role: 'tool', text: '⏺ Bash(ls)' }])
    expect(bodyLines([{ role: 'user', text: 'one two three\n\nfour' }], 10).map(l => l.text)).toEqual([
      '> one two',
      '  three',
      '  ',
      '  four',
    ])
  })
})

/** `count` one-line messages `<prefix>1` … `<prefix><count>` of a session. */
const numbered = (prefix: string, count: number): ['user', string][] =>
  Array.from({ length: count }, (_, at) => ['user', `${prefix}${at + 1}`])

/** The pane is 34 rows tall: what the title bar, the filters and the help line leave is the grid's. */
const GRID = { columns: 100, rows: 34 - headerRows(100, false) } as const

/** The wheel over the grid, as the engine raises it: `at` is the cell of the grid region. */
const wheel = ($: Engine, by: number, at?: { column: number; row: number }, hasHidden = false) =>
  $.ui.scroll({
    component: 'Pane',
    requestId: 'session-grid',
    offset: 0,
    by,
    bodyRows: 34,
    contentRows: 34,
    origin: { kind: 'person' },
    ...(at === undefined ? {} : { pointer: { column: at.column, row: at.row + headerRows(100, hasHidden) } }),
  })

/** What a window shows of its messages, as the numbers of `<prefix><n>`. */
const shownOf = async (ui: Awaited<ReturnType<typeof openGrid>>, prefix: string) =>
  (await texts(ui)).flatMap(t => (t.startsWith(prefix) && /^\d+$/.test(t.slice(prefix.length)) ? [Number(t.slice(prefix.length))] : []))

test('a long message is shown whole, wrapped to the window, with no ellipsis (Herdr)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  const long = Array.from({ length: 300 }, () => 'zebra').join(' ')
  w.transcript('a', [
    ['user', 'first'],
    ['assistant', long],
    ['assistant', `${'x'.repeat(13000)}`],
  ])
  // Tall enough to show it all.
  const ui = await openGrid($, 'desktop', { columns: 100, rows: 400 })
  await ui.press({ key: 'max:a' })
  const lines = await texts(ui)

  // The 1,500 characters are all there, on several lines, none cut with an ellipsis.
  expect(lines.join(' ').match(/zebra/g)).toHaveLength(300)
  expect(lines.filter(t => t.includes('zebra')).length).toBeGreaterThan(10)
  for (const t of lines.filter(t => t.includes('zebra'))) expect(t.length).toBeLessThanOrEqual(96)
  expect(lines.filter(t => t.includes('zebra') && t.endsWith('…'))).toHaveLength(0)
  // Past 12,000 characters a message says it is cut.
  const rest = lines.filter(t => /^(● )? *x+/.test(t) || t.includes('[tronqué]'))
  expect(rest.join('').replace(/[^x]/g, '')).toHaveLength(12000)
  expect(lines.join('\n')).toContain('… [tronqué]')
  await ui.unmount()
})

test('a tool call is a ⏺ line that unfolds to its input and result, as in a session (Herdr)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  w.addSession({ id: HOST, name: 'Host' })
  const row = (type: string, content: unknown) => JSON.stringify({ type, message: { role: type, content } })
  w.files.set(
    `${HOME}/.claude/projects/C--work-a/a.jsonl`,
    [
      row('user', 'please test'),
      row('assistant', [
        { type: 'text', text: 'running it' },
        { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'npm test', description: 'run' } },
        { type: 'tool_use', id: 't2', name: 'Read', input: { file_path: 'src/a.ts' } },
        { type: 'tool_use', id: 't3', name: 'Odd', input: { n: 4, label: `${'l'.repeat(300)}` } },
        { type: 'tool_use', id: 't4', name: 'mcp__x__y' },
        { type: 'tool_use', id: 't5', input: {} },
      ]),
      row('user', [{ type: 'tool_result', tool_use_id: 't1', content: 'SECRETOUTPUT' }]),
      row('assistant', 'all green'),
    ].join('\n') + '\n',
  )
  w.hostTools = [{ tool: 'Grep', input: { pattern: 'todo', path: 'src' } }]
  const ui = await openGrid($)
  // A call with an id is a button that unfolds it; its label carries ▸ / ▾.
  const calls = async () => (await ui.findAll({ type: 'Button', in: 'grid' })).filter(b => /^[▸▾] /.test(b.text))
  const all = [...(await texts(ui)), ...(await calls()).map(b => b.text.slice(2))]

  expect(all).toContain('⏺ Bash(npm test)')
  expect(all).toContain('⏺ Read(src/a.ts)')
  expect(all).toContain('⏺ mcp__x__y')
  expect(all.find(t => t.startsWith('⏺ Odd('))?.length).toBeLessThan(100)
  expect(all).toContain('running it')
  expect(all).toContain('all green')
  expect(all.join('\n')).not.toContain('SECRETOUTPUT')
  expect(all.filter(t => t.startsWith('⏺'))).toHaveLength(5)
  // The calls of this session, as the engine gives them.
  expect(all).toContain('⏺ Grep(todo)')
  // Unfolded: the whole input and the result, under the call.
  const bash = (await calls()).find(b => b.text.includes('Bash(npm test)'))
  expect(bash).toBeDefined()
  await ui.press({ key: String(bash?.props.key) })
  const open = (await texts(ui)).join('\n')
  expect(open).toContain('command: npm test')
  expect(open).toContain('SECRETOUTPUT')
  expect((await calls()).find(b => b.text.includes('Bash(npm test)'))?.text.startsWith('▾')).toBe(true)
  await ui.unmount()
})

test('the wheel scrolls the window under the pointer and no other (Herdr)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  for (const id of ['a', 'b', 'c']) w.transcript(id, numbered(`${id}`, 40))
  const ui = await openGrid($, 'desktop', GRID)
  // Windows follow their end: the last message is there, the first is not.
  for (const id of ['a', 'b', 'c']) {
    expect(await shownOf(ui, id)).toContain(40)
    expect(await shownOf(ui, id)).not.toContain(1)
    expect(await ui.find({ key: `end:${id}`, in: 'grid' })).toBeUndefined()
  }
  const before = await shownOf(ui, 'b')

  // b is the top right window (cells: a 0-49, b 50-99, c below).
  expect(await wheel($, -1, { column: 60, row: 5 })).toEqual({})
  expect(w.scrollNext).toBe(0)
  const after = await shownOf(ui, 'b')
  expect(after).not.toContain(40)
  expect(Math.max(...after)).toBe(Math.max(...before) - 3 - 1)
  expect(after[0]).toBe((before[0] ?? 0) - 3)
  expect(await ui.find({ key: 'end:b', in: 'grid' })).toBeDefined()
  expect(await shownOf(ui, 'a')).toContain(40)
  expect(await shownOf(ui, 'c')).toContain(40)
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()

  // The wheel the other way, further than the end: it follows the end again.
  await wheel($, 5, { column: 60, row: 5 })
  expect(await shownOf(ui, 'b')).toContain(40)
  expect(await ui.find({ key: 'end:b', in: 'grid' })).toBeUndefined()
  // And past the start it stops at the first line.
  for (let n = 0; n < 30; n += 1) await wheel($, -1, { column: 10, row: 5 })
  expect((await shownOf(ui, 'a'))[0]).toBe(1)
  expect(w.scrollNext).toBe(0)
  await ui.unmount()
})

test('a wheel over no window, or the keys, never move the pane itself (it has one spare row to get the wheel)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  w.transcript('a', numbered('a', 40))
  const ui = await openGrid($, 'desktop', GRID)
  const before = await shownOf(ui, 'a')

  // Over the pane's own rows above the grid, beyond the region, and with the keys.
  await $.ui.scroll({
    component: 'Pane', requestId: 'session-grid', offset: 0, by: -1, bodyRows: 34, contentRows: 34,
    origin: { kind: 'person' }, pointer: { column: 10, row: 0 },
  })
  await wheel($, -1, { column: 400, row: 5 })
  await wheel($, 1)
  expect(w.scrollNext).toBe(0)
  expect(await shownOf(ui, 'a')).toEqual(before)
  // Another pane is none of its business.
  await $.ui.scroll({
    component: 'Pane', requestId: 'other', offset: 0, by: -1, bodyRows: 34, contentRows: 34,
    origin: { kind: 'person' }, pointer: { column: 10, row: 5 },
  })
  expect(w.scrollNext).toBe(1)
  await ui.unmount()
})

test('a minimized window is not scrolled; a hidden one takes no wheel', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  w.transcript('b', numbered('b', 40))
  const ui = await openGrid($, 'desktop', GRID)
  await ui.press({ key: 'min:b' })
  // b's title bar is the whole window now: the wheel there moves nothing.
  await wheel($, -1, { column: 60, row: 1 })
  await ui.press({ key: 'min:b' })
  expect(await ui.find({ key: 'end:b', in: 'grid' })).toBeUndefined()
  expect(await shownOf(ui, 'b')).toContain(40)
  await ui.unmount()
})

test('the arrow, page and end keys scroll the window last clicked (Herdr)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b', 'c')) w.addSession(reg)
  for (const id of ['a', 'b', 'c']) w.transcript(id, numbered(`${id}`, 40))
  const ui = await openGrid($, 'desktop', GRID)
  const last = async (id: string) => Math.max(...(await shownOf(ui, id)))

  // Before any click the first window answers.
  await ui.key({ key: 'up', in: 'grid' })
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeDefined()
  expect(await last('a')).toBe(40 - 1 - 1)
  await ui.key({ key: 'pageup', in: 'grid' })
  expect(await last('a')).toBeLessThan(40 - 7) // une page : les lignes de messages, moins la place du champ (INPUT_ROWS)
  await ui.key({ key: 'home', in: 'grid' })
  expect((await shownOf(ui, 'a'))[0]).toBe(1)
  await ui.key({ key: 'pagedown', in: 'grid' })
  expect((await shownOf(ui, 'a'))[0]).toBeGreaterThan(1)
  await ui.key({ key: 'end', in: 'grid' })
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  expect(await last('a')).toBe(40)

  // A click in c (below, full width) picks it; the keys move it and not a.
  await ui.pointer({ type: 'down', x: 5, y: 25, button: 'left' })
  await ui.pointer({ type: 'up', x: 5, y: 25, button: 'left' })
  await ui.key({ key: 'up', in: 'grid' })
  await ui.key({ key: 'down', in: 'grid' })
  await ui.key({ key: 'up', in: 'grid' })
  await ui.key({ key: 'up', in: 'grid' })
  expect(await ui.find({ key: 'end:c', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  expect(await last('a')).toBe(40)
  // Other keys, and keys with a modifier, do nothing.
  await ui.key({ key: 'x', in: 'grid' })
  await ui.key({ key: 'up', ctrl: true, in: 'grid' })
  await ui.key({ key: 'end', in: 'grid' })
  expect(await ui.find({ key: 'end:c', in: 'grid' })).toBeUndefined()
  await ui.unmount()
})

test('the ↓ indicator tells how many lines are below and takes the window back down (Herdr)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  w.transcript('a', numbered('a', 40))
  const ui = await openGrid($, 'desktop', GRID)
  await ui.press({ key: 'max:a' })
  expect(await shownOf(ui, 'a')).toContain(40)

  await wheel($, -2, { column: 10, row: 5 })
  const button = await ui.find({ key: 'end:a', in: 'grid' })
  expect(button?.props.label).toBe(`↓ ${40 - Math.max(...(await shownOf(ui, 'a')))} lignes`)
  expect(button?.props.label).toMatch(/^↓ \d+ lignes$/)
  await ui.press({ key: 'end:a' })
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  expect(await shownOf(ui, 'a')).toContain(40)
  await ui.unmount()
})

test('a message arriving does not move a window scrolled up; one that follows the end follows it', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  w.transcript('a', numbered('a', 40))
  w.transcript('b', numbered('b', 40))
  const ui = await openGrid($, 'desktop', GRID)
  await wheel($, -2, { column: 10, row: 5 })
  const shown = await shownOf(ui, 'a')
  const label = (await ui.find({ key: 'end:a', in: 'grid' }))?.props.label

  w.transcript('a', numbered('a', 41))
  w.transcript('b', numbered('b', 41))
  await clock.advance(22000)
  expect(await shownOf(ui, 'a')).toEqual(shown)
  expect((await ui.find({ key: 'end:a', in: 'grid' }))?.props.label).not.toBe(label)
  expect(await shownOf(ui, 'b')).toContain(41)
  await ui.unmount()
})

test('what the grid posts to scroll is not trusted', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  w.transcript('a', numbered('a', 40))
  const ui = await openGrid($, 'desktop', GRID)
  const before = await shownOf(ui, 'a')

  const forged: JsonValue[] = [
    { type: 'scroll', id: 'a' },
    { type: 'scroll', id: 'a', by: 'up' },
    { type: 'scroll', id: 'a', by: null },
    { type: 'scroll', id: 'a', to: 'top' },
    { type: 'scroll', id: 'nobody', by: -3 },
    { type: 'scroll', id: 'nobody', to: 'end' },
    { type: 'scroll', by: -3 },
    { type: 'scroll', id: 7, by: -3 },
    { type: 'scroll', id: 'a', by: 0 },
  ]
  for (const bad of forged) await ui.post(bad)
  expect(await shownOf(ui, 'a')).toEqual(before)
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()

  // A huge step lands on the first line, not beyond.
  await ui.post({ type: 'scroll', id: 'a', by: -1e12 })
  expect((await shownOf(ui, 'a'))[0]).toBe(1)
  await ui.post({ type: 'scroll', id: 'a', by: 1e12 })
  expect(await shownOf(ui, 'a')).toContain(40)
  await ui.unmount()
})

test('the props of the grid stay within their budget, the oldest messages falling first (Herdr)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  const size = async (ui: Awaited<ReturnType<typeof openGrid>>) =>
    JSON.stringify((await ui.find({ type: 'Client' }))?.props.props).length
  const big = (id: string, count: number): ['assistant', string][] =>
    Array.from({ length: count }, (_, at) => ['assistant', `${id}-${at + 1} ${'lorem ipsum '.repeat(400)}`])

  // One window: its 60 messages of 3,000 characters or so do not all go.
  w.addSession({ id: 'solo', name: 'Solo' })
  w.transcript('solo', big('solo', 70))
  let ui = await openGrid($, 'desktop', GRID)
  const props = (await ui.find({ type: 'Client' }))?.props.props as { sessions: { messages: { text: string }[] }[] }
  const kept = props.sessions[0]?.messages ?? []
  expect(await size(ui)).toBeLessThan(95000)
  expect(kept.length).toBeGreaterThan(5)
  expect(kept.length).toBeLessThan(60)
  expect(kept[kept.length - 1]?.text).toContain('solo-70 ')
  expect(kept[0]?.text).not.toContain('solo-1 ')
  w.open = false
  await ui.unmount()

  // Many windows share it.
  for (const n of Array.from({ length: 11 }, (_, at) => `w${at}`)) {
    w.addSession({ id: n, name: n })
    w.transcript(n, big(n, 50))
  }
  ui = await openGrid($, 'desktop', GRID)
  const many = (await ui.find({ type: 'Client' }))?.props.props as { sessions: { messages: unknown[] }[] }
  expect(many.sessions).toHaveLength(12)
  expect(await size(ui)).toBeLessThan(95000)
  for (const one of many.sessions) expect(one.messages.length).toBeGreaterThan(0)
  await ui.unmount()
})

// ---------------------------------------------------------------------------
// Filters: status, origin, folder and a search, above the grid.
// ---------------------------------------------------------------------------

describe('filters', () => {
  const all = (query = '', over: Partial<Parameters<typeof matchesFilters>[0]> = {}) => ({ ...NO_FILTERS, query, ...over })
  const one = { name: 'Béta Café', cwd: 'C:/work/Web', status: 'idle', origin: 'local' }

  test('parseFilters keeps what is valid and defaults the rest', () => {
    expect(parseFilters(undefined)).toEqual(NO_FILTERS)
    for (const bad of [null, 4, 'busy', [], [1]]) expect(parseFilters(bad)).toEqual(NO_FILTERS)
    expect(parseFilters({ status: 'busy', origin: 'cloud', cwd: 'C:/x', query: 'ab c' })).toEqual({
      status: 'busy',
      origin: 'cloud',
      cwd: 'C:/x',
      query: 'ab c',
    })
    expect(parseFilters({ status: 'offline', origin: 7, cwd: {}, query: 5 })).toEqual(NO_FILTERS)
    expect(parseFilters({ status: 'idle', origin: 'nope' })).toEqual({ ...NO_FILTERS, status: 'idle' })
    // A blank typed at the end of a search stays; control characters do not; the length is held.
    expect(parseFilters({ query: 'foo ' }).query).toBe('foo ')
    expect(parseFilters({ query: 'a\nb\u0007c' }).query).toBe('a b c')
    expect(parseFilters({ query: 'x'.repeat(500) }).query).toHaveLength(100)
  })

  test('matchesFilters combines the filters, folds case and accents, and finds the folder too', () => {
    expect(matchesFilters(NO_FILTERS, one)).toBe(true)
    expect(isFiltering(NO_FILTERS)).toBe(false)
    expect(isFiltering(all('  '))).toBe(false)
    expect(matchesFilters(all('CAFE'), one)).toBe(true)
    expect(matchesFilters(all('beta cafe'), one)).toBe(true)
    expect(matchesFilters(all('web'), one)).toBe(true)
    expect(matchesFilters(all('nothing'), one)).toBe(false)
    expect(matchesFilters(all('', { status: 'busy' }), one)).toBe(false)
    expect(matchesFilters(all('', { status: 'idle', origin: 'local' }), one)).toBe(true)
    expect(matchesFilters(all('', { origin: 'remote' }), one)).toBe(false)
    expect(matchesFilters(all('', { cwd: 'C:/work/Web' }), one)).toBe(true)
    expect(matchesFilters(all('', { cwd: 'C:/work/web' }), one)).toBe(false)
    // A session with no folder is in only when none is picked.
    const remote = { name: 'Roblox', cwd: '', status: 'busy', origin: 'remote' }
    expect(matchesFilters(NO_FILTERS, remote)).toBe(true)
    expect(matchesFilters(all('', { cwd: 'C:/work/Web' }), remote)).toBe(false)
    expect(matchesFilters(all('rob'), remote)).toBe(true)
  })

  test('projectOptions lists the folders of the local sessions by short name', () => {
    const list = [
      { name: 'a', cwd: 'C:/work/web', status: 'idle', origin: 'local' },
      { name: 'b', cwd: 'C:/work/web', status: 'idle', origin: 'local' },
      { name: 'c', cwd: 'C:/work/api', status: 'idle', origin: 'local' },
      { name: 'd', cwd: 'D:/old/api', status: 'idle', origin: 'local' },
      { name: 'e', cwd: '', status: 'idle', origin: 'cloud' },
      { name: 'f', cwd: '', status: 'idle', origin: 'local' },
    ]
    expect(projectOptions(list, '')).toEqual([
      { value: 'D:/old/api', label: 'old/api' },
      { value: 'C:/work/web', label: 'web' },
      { value: 'C:/work/api', label: 'work/api' },
    ])
    // The one picked stays in the list when its sessions are gone.
    expect(projectOptions([], 'C:/gone/x')).toEqual([{ value: 'C:/gone/x', label: 'x' }])
  })

  test('headerRows counts the rows above the grid, more when the pane is narrow', () => {
    expect(headerRows(100, false)).toBe(5)
    expect(headerRows(100, true)).toBe(6)
    expect(headerRows(50, false)).toBeGreaterThan(headerRows(100, false))
    expect(headerRows(0, false)).toBeGreaterThan(4)
  })
})

const FILTERED = ['alpha', 'beta', 'gamma', 'remote:session_roblox1', 'remote:b3b15b']

/** The sessions of the filters' tests: three local ones (two in one folder) and two remote ones. */
function filterWorld(on: On) {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'alpha', name: 'Alpha', cwd: 'C:/work/api', status: 'busy' })
  w.addSession({ id: 'beta', name: 'Béta Café', cwd: 'C:/work/web', status: 'idle' })
  w.addSession({ id: 'gamma', name: 'Gamma', cwd: 'C:/work/api', status: 'busy' })
  w.agents.rows = [ROBLOX, SKILL]

  return w
}

/** Which of the filters' test windows the grid draws. */
const drawn = async (ui: Awaited<ReturnType<typeof openGrid>>) =>
  // With no window to draw there is no grid at all.
  (await ui.find({ type: 'Client' })) === undefined
    ? []
    : (
        await Promise.all(
          FILTERED.map(async id => ((await ui.find({ key: `win:${id}`, in: 'grid' })) === undefined ? [] : [id])),
        )
      ).flat()

const counter = async (ui: Awaited<ReturnType<typeof openGrid>>) =>
  (await ui.find({ type: 'Text', text: /· \d+ masquée/ }))?.text

test('the status filter shows the busy or the idle windows, and the active choice is in the accent', async ($, on) => {
  const w = filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)
  expect(await drawn(ui)).toEqual(FILTERED)
  expect((await ui.find({ key: 'filter:status:all' }))?.props.variant).toBe('primary')
  expect((await ui.find({ key: 'filter:status:busy' }))?.props.variant).toBeUndefined()
  expect(await ui.find({ key: 'filter:clear' })).toBeUndefined()
  expect(await counter(ui)).toBe('5 sessions · 0 masquée')

  await ui.press({ key: 'filter:status:busy' })
  expect(await drawn(ui)).toEqual(['alpha', 'gamma', 'remote:session_roblox1'])
  expect((await ui.find({ key: 'filter:status:busy' }))?.props.variant).toBe('primary')
  expect((await ui.find({ key: 'filter:status:all' }))?.props.variant).toBeUndefined()
  expect(await counter(ui)).toBe('3 affichées / 5 sessions · 0 masquée')

  await ui.press({ key: 'filter:status:idle' })
  expect(await drawn(ui)).toEqual(['beta', 'remote:b3b15b'])
  expect(await counter(ui)).toBe('2 affichées / 5 sessions · 0 masquée')
  await ui.press({ key: 'filter:status:all' })
  expect(await drawn(ui)).toEqual(FILTERED)
  // The windows keep their order and their arrangement whatever the filter.
  expect(w.store.get('layout')).toEqual({ order: FILTERED, minimized: [], hidden: [] })
  await ui.unmount()
})

test('a window that leaves the filter stays drawn until the filters change', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A', status: 'busy' })
  w.addSession({ id: 'b', name: 'B', status: 'idle' })
  const ui = await openGrid($, 'desktop', GRID)
  const has = async (id: string) => (await ui.find({ key: `win:${id}`, in: 'grid' })) !== undefined
  await ui.press({ key: 'filter:status:busy' })
  expect([await has('a'), await has('b')]).toEqual([true, false])
  w.setStatus('a', 'idle')
  await clock.advance(2000)
  expect(await has('a')).toBe(true)
  await ui.press({ key: 'filter:status:idle' })
  await ui.press({ key: 'filter:status:busy' })
  expect(await ui.find({ type: 'Client' })).toBeUndefined()
  await ui.unmount()
})

test('an idle window shows a new message at the next tick', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A', status: 'idle' })
  w.transcript('a', [['user', 'one']])
  const ui = await openGrid($, 'desktop', GRID)
  w.transcript('a', [['user', 'one'], ['assistant', 'two']])
  await clock.advance(2000)
  expect(JSON.stringify(await ui.find({ key: 'win:a', in: 'grid' }))).toContain('two')
  await ui.unmount()
})

test('the origin filter shows the local, Remote or Cloud windows', async ($, on) => {
  filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)

  await ui.press({ key: 'filter:origin:local' })
  expect(await drawn(ui)).toEqual(['alpha', 'beta', 'gamma'])
  await ui.press({ key: 'filter:origin:remote' })
  expect(await drawn(ui)).toEqual(['remote:session_roblox1'])
  expect(await counter(ui)).toBe('1 affichée / 5 sessions · 0 masquée')
  await ui.press({ key: 'filter:origin:cloud' })
  expect(await drawn(ui)).toEqual(['remote:b3b15b'])
  await ui.press({ key: 'filter:origin:all' })
  expect(await drawn(ui)).toEqual(FILTERED)
  await ui.unmount()
})

test('the folder filter lists the local folders; remote sessions are in only with "Tous"', async ($, on) => {
  filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)
  const select = await ui.find({ key: 'filter:project' })

  expect(select?.props.options).toEqual([
    { value: '*', label: 'Tous' },
    { value: 'C:/work/api', label: 'api' },
    { value: 'C:/work/web', label: 'web' },
  ])
  expect(select?.props.value).toBe('*')
  await ui.select({ key: 'filter:project', value: 'C:/work/api' })
  expect(await drawn(ui)).toEqual(['alpha', 'gamma'])
  expect((await ui.find({ key: 'filter:project' }))?.props.value).toBe('C:/work/api')
  await ui.select({ key: 'filter:project', value: 'C:/work/web' })
  expect(await drawn(ui)).toEqual(['beta'])
  // A value that is not one of the choices is not a filter.
  await ui.select({ key: 'filter:project', value: 'C:/nowhere' })
  expect(await drawn(ui)).toEqual(['beta'])
  await ui.select({ key: 'filter:project', value: '*' })
  expect(await drawn(ui)).toEqual(FILTERED)
  await ui.unmount()
})

test('the search looks at names and folders, without case or accents, as it is typed', async ($, on) => {
  const w = filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)

  await ui.input({ key: 'filter:query', text: 'CAFE', kind: 'change' })
  expect(await drawn(ui)).toEqual(['beta'])
  expect((await ui.find({ key: 'filter:query' }))?.props.value).toBe('CAFE')
  await ui.input({ key: 'filter:query', text: 'béta c', kind: 'change' })
  expect(await drawn(ui)).toEqual(['beta'])
  // The folder: both sessions of it, and no remote session.
  await ui.input({ key: 'filter:query', text: 'WORK/API', kind: 'change' })
  expect(await drawn(ui)).toEqual(['alpha', 'gamma'])
  // The name of a remote session; Enter does as well.
  await ui.input({ key: 'filter:query', text: 'roblox' })
  expect(await drawn(ui)).toEqual(['remote:session_roblox1'])
  await ui.input({ key: 'filter:query', text: 'gam ', kind: 'change' })
  expect(await drawn(ui)).toEqual(['gamma'])
  expect(w.store.get('filters')).toMatchObject({ query: 'gam ' })
  await ui.input({ key: 'filter:query', text: '', kind: 'change' })
  expect(await drawn(ui)).toEqual(FILTERED)
  await ui.unmount()
})

test('the filters combine, and when nothing matches the grid says so', async ($, on) => {
  filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)

  await ui.press({ key: 'filter:status:busy' })
  await ui.press({ key: 'filter:origin:local' })
  await ui.select({ key: 'filter:project', value: 'C:/work/api' })
  expect(await drawn(ui)).toEqual(['alpha', 'gamma'])
  await ui.input({ key: 'filter:query', text: 'alp', kind: 'change' })
  expect(await drawn(ui)).toEqual(['alpha'])
  expect(await counter(ui)).toBe('1 affichée / 5 sessions · 0 masquée')

  await ui.input({ key: 'filter:query', text: 'beta', kind: 'change' })
  expect(await drawn(ui)).toEqual([])
  expect(await ui.find({ type: 'Client' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /Aucune session ne correspond aux filtres/ }))?.text).toBeDefined()
  expect(await counter(ui)).toBe('0 affichée / 5 sessions · 0 masquée')
  await ui.unmount()
})

test('"Effacer les filtres" is there only while a filter is, and clears them all', async ($, on) => {
  const w = filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)
  expect(await ui.find({ key: 'filter:clear' })).toBeUndefined()

  await ui.press({ key: 'filter:status:idle' })
  await ui.press({ key: 'filter:origin:remote' })
  await ui.input({ key: 'filter:query', text: 'zzz', kind: 'change' })
  expect(await ui.find({ key: 'filter:clear' })).toBeDefined()
  expect((await ui.find({ key: 'filter:clear' }))?.props.label).toBe('Effacer les filtres')
  expect(await drawn(ui)).toEqual([])

  await ui.press({ key: 'filter:clear' })
  // The grid is drawn afresh: the surface measures its region again.
  await ui.resize({ ...GRID, in: 'grid' })
  expect(await drawn(ui)).toEqual(FILTERED)
  expect(await ui.find({ key: 'filter:clear' })).toBeUndefined()
  expect(w.store.get('filters')).toEqual({ status: 'all', origin: 'all', cwd: '', query: '' })
  expect((await ui.find({ key: 'filter:query' }))?.props.value).toBe('')
  expect(await counter(ui)).toBe('5 sessions · 0 masquée')
  await ui.unmount()
})

test('the filters are kept in the store and found again; a saved value of the wrong shape is no filter', async ($, on) => {
  const w = filterWorld(on)
  let ui = await openGrid($, 'desktop', GRID)
  await ui.press({ key: 'filter:status:busy' })
  await ui.input({ key: 'filter:query', text: 'alp', kind: 'change' })
  expect(w.store.get('filters')).toEqual({ status: 'busy', origin: 'all', cwd: '', query: 'alp' })
  w.open = false
  await ui.unmount()

  ui = await openGrid($, 'desktop', GRID)
  expect(await drawn(ui)).toEqual(['alpha'])
  expect((await ui.find({ key: 'filter:query' }))?.props.value).toBe('alp')
  expect((await ui.find({ key: 'filter:status:busy' }))?.props.variant).toBe('primary')
  w.open = false
  await ui.unmount()

  for (const bad of ['busy', 12, null, [1, 2], { status: 'weird', origin: 4, cwd: [], query: {} }]) {
    w.store.set('filters', bad)
    ui = await openGrid($, 'desktop', GRID)
    expect(await drawn(ui)).toEqual(FILTERED)
    expect(await ui.find({ key: 'filter:clear' })).toBeUndefined()
    w.open = false
    await ui.unmount()
  }
  // Half of it is good: that half stands.
  w.store.set('filters', { status: 'idle', origin: 'wrong' })
  ui = await openGrid($, 'desktop', GRID)
  expect(await drawn(ui)).toEqual(['beta', 'remote:b3b15b'])
  await ui.unmount()
})

test('a maximized window the filters leave out gives way to the grid, and comes back with the filter gone', async ($, on) => {
  const w = filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)
  await ui.press({ key: 'max:alpha' })
  expect(await drawn(ui)).toEqual(['alpha'])
  expect((await ui.find({ key: 'win:alpha', in: 'grid' }))?.props.width).toBe(100)

  await ui.press({ key: 'filter:status:idle' })
  expect(await drawn(ui)).toEqual(['beta', 'remote:b3b15b'])
  expect((await ui.find({ key: 'win:beta', in: 'grid' }))?.props.width).toBe(50)
  // The arrangement itself is not touched.
  expect(w.store.get('layout')).toEqual({ order: FILTERED, minimized: [], hidden: [] })

  await ui.press({ key: 'filter:status:all' })
  expect(await drawn(ui)).toEqual(['alpha'])
  await ui.unmount()
})

test('hidden and minimized windows stay as they are under the filters', async ($, on) => {
  const w = filterWorld(on)
  const ui = await openGrid($, 'desktop', GRID)
  await ui.press({ key: 'hide:beta' })
  await ui.press({ key: 'min:gamma' })

  await ui.press({ key: 'filter:status:busy' })
  expect(await drawn(ui)).toEqual(['alpha', 'gamma', 'remote:session_roblox1'])
  expect((await ui.find({ key: 'win:gamma', in: 'grid' }))?.props.height).toBe(3)
  // beta is hidden whatever the filter: its button is there, filter or none.
  expect(await ui.find({ key: 'show:beta' })).toBeDefined()
  await ui.press({ key: 'filter:status:idle' })
  expect(await drawn(ui)).toEqual(['remote:b3b15b'])
  expect(await ui.find({ key: 'show:beta' })).toBeDefined()
  expect(w.store.get('layout')).toEqual({ order: FILTERED, minimized: ['gamma'], hidden: ['beta'] })
  expect(await counter(ui)).toBe('1 affichée / 5 sessions · 1 masquée')
  await ui.unmount()
})

test('the wheel and the drag find the right window under the filters, with a hidden-windows row too', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const [id, status] of [['a', 'idle'], ['b', 'idle'], ['c', 'busy'], ['d', 'idle']] as const) {
    w.addSession({ id, name: `Win ${id}`, status })
    w.transcript(id, numbered(id, 40))
  }
  // Four rows above the grid: the title, the two rows of filters and the help; with d hidden, a fifth.
  const header = headerRows(100, true)
  const ui = await openGrid($, 'desktop', { columns: 100, rows: 34 - header })
  await ui.press({ key: 'hide:d' })
  await ui.press({ key: 'filter:status:idle' })
  expect(await ui.find({ key: 'win:c', in: 'grid' })).toBeUndefined()
  // a and b side by side, each the whole height: row 20 of the grid, column 60, is b's (c's, with no filter).
  expect((await ui.find({ key: 'win:b', in: 'grid' }))?.props).toMatchObject({ left: 50, top: 0, height: 34 - header })

  expect(await wheel($, -1, { column: 60, row: 20 }, true)).toEqual({})
  expect(w.scrollNext).toBe(0)
  expect(await ui.find({ key: 'end:b', in: 'grid' })).toBeDefined()
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  // The pane's own rows above the grid are not a window, and the pane does not move.
  await wheel($, -1, { column: 60, row: -1 }, true)
  expect(w.scrollNext).toBe(0)

  // The drag runs in the grid's own cells: a's title bar onto b.
  await ui.pointer({ type: 'down', x: 5, y: 1, button: 'left' })
  await ui.pointer({ type: 'move', x: 60, y: 10, button: 'left' })
  await ui.pointer({ type: 'up', x: 60, y: 10, button: 'left' })
  expect((await ui.find({ key: 'win:a', in: 'grid' }))?.props.left).toBe(50)
  // The filtered-out window keeps its place in the arrangement.
  expect((w.store.get('layout') as { order: string[] }).order).toEqual(['b', 'a', 'c', 'd'])
  await ui.unmount()
})

test('a pending question shows as a pop-up whose buttons send the choice; an answer removes it', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A', status: 'idle' })
  const ask = { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tu1', name: 'AskUserQuestion', input: { questions: [{ question: 'Which one?', options: [{ label: 'Red' }, { label: 'Blue' }] }] } }] } }
  w.transcript('a', [['user', 'pick']])
  const path = [...w.files.keys()].find(one => one.endsWith('/a.jsonl')) ?? ''
  w.files.set(path, `${w.files.get(path)}\n${JSON.stringify(ask)}`)
  const ui = await openGrid($, 'desktop', GRID)
  expect((await ui.find({ key: 'answer:a:0:1', in: 'grid' }))?.props.label).toBe('2 Blue')
  // The kit presses a button of the surface module too; its type knows only the pane's.
  await ui.press({ key: 'answer:a:0:1', in: 'grid' } as Parameters<typeof ui.press>[0])
  expect(w.sent.at(-1)).toMatchObject({ text: 'Blue' })
  w.files.set(path, `${w.files.get(path)}\n${JSON.stringify({ type: 'user', message: { role: 'user', content: 'Blue' } })}`)
  await clock.advance(2000)
  expect(await ui.find({ key: 'question:a', in: 'grid' })).toBeUndefined()
  await ui.unmount()
})

test('a question of several parts sends every choice once the last is made', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A', status: 'idle' })
  w.transcript('a', [['user', 'pick']])
  const path = [...w.files.keys()].find(one => one.endsWith('/a.jsonl')) ?? ''
  const parts = [
    { question: 'Colour?', options: [{ label: 'Red' }, { label: 'Blue' }] },
    { question: 'Size?', options: [{ label: 'S' }, { label: 'L' }] },
  ]
  const ask = { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tu2', name: 'AskUserQuestion', input: { questions: parts } }] } }
  w.files.set(path, `${w.files.get(path)}\n${JSON.stringify(ask)}`)
  const ui = await openGrid($, 'desktop', GRID)
  const press = (key: string) => ui.press({ key, in: 'grid' } as Parameters<typeof ui.press>[0])
  const sent = w.sent.length
  await press('answer:a:0:1')
  expect(w.sent.length).toBe(sent)
  await press('answer:a:1:0')
  expect(w.sent.at(-1)).toMatchObject({ text: 'Colour? → Blue\nSize? → S' })
  await ui.unmount()
})

test('a remote session ending on a numbered question gets the pop-up', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  w.agents.rows = [ROBLOX]
  w.cloud.replies.set('session_roblox1', { ok: true, text: 'User: go\nAssistant: Which way?\n1. North\n2) South' })
  const ui = await openGrid($, 'desktop', GRID)
  const id = 'remote:session_roblox1'
  expect((await ui.find({ key: `answer:${id}:0:1`, in: 'grid' }))?.props.label).toBe('2 South')
  await ui.unmount()
})

test('le menu de droite montre les jetons et les pipelines GitHub et GitLab des dépôts des sessions', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  const ok = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
  on('process.run', (_, e) => {
    const [cmd, , cwd] = e.argv
    if (cmd === 'git') return ok(cwd === 'C:/work/a' ? 'https://github.com/me/app.git' : 'git@gitlab.com:team/api.git')
    if (cmd === 'gh') return ok(JSON.stringify([{ status: 'completed', conclusion: 'failure', workflowName: 'CI', headBranch: 'main', createdAt: '2026-01-01T00:00:00Z', url: 'https://github.com/me/app/actions/runs/1' }]))
    return ok(JSON.stringify([{ iid: 7, status: 'running', ref: 'dev', created_at: '2026-01-02T00:00:00Z', web_url: 'https://gitlab.com/team/api/-/pipelines/7' }]))
  })
  on('session.usage', () => ({ value: { startedAt: 0, context: { percent: 12 }, rateLimits: [{ kind: 'five_hour', percentUsed: 42 }, { kind: 'seven_day', percentUsed: 91 }] } as never }))
  for (const reg of ids('a', 'b')) w.addSession(reg)
  const ui = await openGrid($, 'desktop', { columns: 140, rows: 40 })
  await ui.press({ key: 'side:toggle' })
  await ui.press({ key: 'side:refresh' })
  const all = (await ui.findAll({ type: 'Text' })).map(one => one.text).join(' ')
  expect(all).toContain('42 %')
  expect(all).toContain('7 jours')
  expect(all).toContain('✗ ')
  expect(all).toContain('#7')
  expect((await ui.findAll({ type: 'Link' })).map(one => one.props.href)).toContain('https://github.com/me/app/actions/runs/1')
  await ui.unmount()
})

test('les limites relevées par une autre session (store commun) s’affichent quand celle-ci n’en a pas', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  on('session.usage', () => ({ value: { startedAt: 0, context: { percent: 3 }, rateLimits: [] } as never }))
  w.store.set('limits', { at: 1, limits: [{ kind: 'five_hour', percent: 64 }] })
  for (const reg of ids('a')) w.addSession(reg)
  const ui = await openGrid($, 'desktop', { columns: 140, rows: 40 })
  await ui.press({ key: 'side:toggle' })
  await ui.press({ key: 'side:refresh' })
  expect((await ui.findAll({ type: 'Text' })).map(one => one.text).join(' ')).toContain('64 %')
  await ui.unmount()
})

test('le tableau de bord se relit tout seul chaque minute', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  let reads = 0
  on('session.usage', () => {
    reads += 1
    return { value: { startedAt: 0, context: { percent: 1 }, rateLimits: [] } as never }
  })
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  for (const reg of ids('a')) w.addSession(reg)
  const ui = await openGrid($, 'desktop', { columns: 140, rows: 40 })
  await ui.press({ key: 'side:toggle' })
  const first = reads
  expect(first).toBeGreaterThan(0)
  for (let step = 0; step < 32; step++) await clock.advance(2000)
  expect(reads).toBeGreaterThan(first)
  await ui.unmount()
})

test('repoOf reconnaît GitHub et GitLab, en https comme en ssh', () => {
  expect(repoOf('https://github.com/me/app.git')).toEqual({ source: 'github', host: 'github.com', path: 'me/app' })
  expect(repoOf('git@gitlab.com:team/sub/api.git')).toEqual({ source: 'gitlab', host: 'gitlab.com', path: 'team/sub/api' })
  expect(repoOf('https://bitbucket.org/x/y')).toBeUndefined()
  expect(repoOf('https://github.com/me/app;rm -rf')).toBeUndefined()
})

test('"open" opens a local session in the app by its claude:// link; one without a link says so', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  const runs: (readonly string[])[] = []
  on('session.machine', () => ({ value: { sysname: 'Windows_NT', release: '', machine: '', packageManagers: [], runtimes: [] } }))
  on('process.run', (_, e) => {
    runs.push(e.argv)

    return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  const app = 'local_9f816392-1fdd-48ca-8982-10b93554b7f5'
  w.addSession({ id: 'a', name: 'A', app })
  w.addSession({ id: 'b', name: 'B', app: 'local_x; rm -rf /' })
  const ui = await openGrid($, 'desktop', GRID)
  await ui.post({ type: 'open', id: 'a' })
  expect(runs).toEqual([['explorer.exe', `claude://claude.ai/epitaxy/${app}`]])
  await ui.post({ type: 'open', id: 'b' })
  expect(runs).toHaveLength(1)
  expect((await texts(ui)).join('\n')).toContain('pas de lien')
  await ui.unmount()
})

test('a pane drawn with no timer running (the module was reloaded) starts refreshing again', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on, CLOCK)
  w.addSession({ id: 'a', name: 'A' })
  // No command and no interactive start: nothing of this module opened the pane or started a timer.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: false })
  w.open = true
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await clock.advance(2000)
  w.addSession({ id: 'b', name: 'B' })
  await clock.advance(2000)
  await ui.resize({ ...GRID, in: 'grid' })
  expect(await ui.find({ key: 'win:b', in: 'grid' })).toBeDefined()
  await ui.unmount()
})

test('le chef : marche vers une fenêtre, la fouette une fois, crie une phrase de la liste, puis repart', () => {
  const laid = [{ id: 'w1', x: 0, y: 0, w: 40, h: 12 }, { id: 'w2', x: 40, y: 0, w: 40, h: 12 }]
  let seed = 1
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  let b = newBoss(80, 24)
  const cracks: string[] = []
  const said: string[] = []
  for (let i = 0; i < 2000; i++) {
    const r = stepBoss(b, laid, 80, 24, rand)
    b = r.boss
    if (r.cracked !== null) cracks.push(r.cracked)
    if (b.phase === 'talk' && b.t === 0) said.push(b.say)
    // jamais hors de la grille
    expect(b.x >= 0 && b.x <= 80 - BOSS_W && b.y >= 0 && b.y <= 24 - BOSS_H).toBe(true)
  }
  // 2000 ticks = 5 min : des coups réguliers (un toutes les 5 à 9 s environ), sur des fenêtres qui existent
  expect(cracks.length).toBeGreaterThan(15)
  expect(cracks.every(id => id === 'w1' || id === 'w2')).toBe(true)
  expect(said.length).toBeGreaterThanOrEqual(cracks.length)
  expect(said.every(p => (PHRASES as readonly string[]).includes(p))).toBe(true)
  // une fenêtre fermée n'est plus visée
  expect(stepBoss({ ...b, phase: 'walk', target: 'gone' }, laid, 80, 24, rand).boss.target).not.toBe('gone')
})

test('le chef et les buddies : Svg pixel, bouche et fouet qui bougent, coup vers le buddy', () => {
  expect(chefSvg(false, null, false)).toStartWith('<svg')
  expect(chefSvg(true, null, false)).not.toBe(chefSvg(false, null, false))
  expect(chefSvg(false, 'crack', true)).not.toBe(chefSvg(false, 'up', true))
  expect(buddySvg('ouch')).not.toBe(buddySvg('sleep'))
  // chaque état s'anime : deux images différentes
  for (const mood of ['sleep', 'think', 'ask'] as const) expect(buddySvg(mood, 0)).not.toBe(buddySvg(mood, 1))
  const talking = { ...newBoss(80, 24), phase: 'talk' as const, say: 'Plus vite !' }
  expect(isMouthOpen({ ...talking, t: 0 })).toBe(true)
  expect(isMouthOpen({ ...talking, t: 1 })).toBe(false)
  expect(whipPose(talking)).toBeNull()
  expect(whipPose({ ...talking, phase: 'whip', t: 0 })).toBe('up')
  const striking = { ...talking, phase: 'whip' as const, t: 3, target: 'a' }
  expect(whipPose(striking)).toBe('crack')
  expect(whippedOf(striking)).toEqual({ id: 'a', t: 3 })
  // le chef se pose juste à gauche du buddy de la fenêtre
  const c = { id: 'a', x: 40, y: 0, w: 40, h: 12 }
  expect(spotFor(c, 80, 24).x + BOSS_W).toBe(buddySpot(c).x)
})

test('le Markdown d’une bulle : titres, listes, gras, italique, code et liens ; la réflexion se déplie', () => {
  expect(mdLine('## Titre **x**').every(p => p.bold)).toBe(true)
  expect(mdLine('- un `code` et **gras**, *penché*, [lien](https://x.y)')).toEqual([
    { text: '• un ' },
    { text: 'code', code: true },
    { text: ' et ' },
    { text: 'gras', bold: true },
    { text: ', ' },
    { text: 'penché', italic: true },
    { text: ', ' },
    { text: 'lien', link: true },
  ])
  expect(mdLine('> cité')[0]?.text).toBe('│ cité')
  expect(isFence('```ts')).toBe(true)
  const thought = { role: 'thinking' as const, id: 'r1', text: 'je pense\ndonc je suis' }
  expect(bodyLines([thought], 40)).toEqual([{ role: 'thinking', id: 'r1', hasDetail: true, text: '∴ Réflexion' }])
  expect(bodyLines([thought], 40, ['r1']).map(l => l.text)).toEqual(['∴ Réflexion', '  je pense', '  donc je suis'])
})

test('glisser dans les messages d’une fenêtre la fait défiler (l’app ne donne pas la molette à la grille)', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  w.transcript('a', numbered('a', 40))
  const ui = await openGrid($, 'desktop', GRID)
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  // vers le bas : on remonte dans l'historique, la flèche ↓ apparaît
  await ui.pointer({ type: 'down', x: 5, y: 10, button: 'left' })
  await ui.pointer({ type: 'move', x: 5, y: 15, button: 'left' })
  await ui.pointer({ type: 'up', x: 5, y: 15, button: 'left' })
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeDefined()
  // vers le haut : on redescend jusqu'à la fin
  // (un clic ailleurs entre deux : deux appuis rapides sur la même fenêtre sont un double-clic)
  await ui.pointer({ type: 'down', x: 60, y: 10, button: 'left' })
  await ui.pointer({ type: 'up', x: 60, y: 10, button: 'left' })
  await ui.pointer({ type: 'down', x: 5, y: 15, button: 'left' })
  await ui.pointer({ type: 'move', x: 5, y: 5, button: 'left' })
  await ui.pointer({ type: 'up', x: 5, y: 5, button: 'left' })
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  await ui.unmount()
})

test('la colonne de défilement : tout en haut, une page, trois lignes, et retour à la fin', async ($, on) => {
  const w = world(on)
  mock.clock(on, CLOCK)
  for (const reg of ids('a', 'b')) w.addSession(reg)
  w.transcript('a', numbered('a', 40))
  const ui = await openGrid($, 'desktop', GRID)
  for (const key of ['top', 'pgup', 'up', 'down', 'pgdn', 'end']) expect(await ui.find({ key: `bar:${key}:a`, in: 'grid' })).toBeDefined()
  await ui.press({ key: 'bar:up:a' })
  // trois lignes plus haut, et la ligne « ↓ » qui en prend une
  expect((await ui.find({ key: 'end:a', in: 'grid' }))?.text).toContain('4 lignes')
  // chaque appui bouge, dans les deux sens, d'après ce que la grille montre
  await ui.press({ key: 'bar:up:a' })
  expect((await ui.find({ key: 'end:a', in: 'grid' }))?.text).toContain('7 lignes')
  await ui.press({ key: 'bar:down:a' })
  expect((await ui.find({ key: 'end:a', in: 'grid' }))?.text).toContain('4 lignes')
  await ui.press({ key: 'bar:down:a' })
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  await ui.press({ key: 'bar:up:a' })
  await ui.press({ key: 'bar:top:a' })
  expect(await shownOf(ui, 'a')).toContain(1)
  await ui.press({ key: 'bar:end:a' })
  expect(await ui.find({ key: 'end:a', in: 'grid' })).toBeUndefined()
  await ui.unmount()
})
