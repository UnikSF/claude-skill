// The surface module of the grid: it draws the windows with `surface.elements`
// and turns every click, edit and drag into a post to the hooks module
// (register.tsx), which owns the state. No `$` here.
import type { ClientModule } from 'claude-code'

import type { SessionGridProps, SessionGridSession } from '../types'
import { COLORS, MIN_ROWS, bodyLines, bodyRows, cells, chatWidth, truncate, windowAt } from './layout'
import type { Cell } from './layout'
import { BOSS_H, CRACK_TICK, HAND_ROW, TICK_MS, bossSprite, isMouthOpen, newBoss, stepBoss, whipArt } from './boss'
import type { Boss } from './boss'

type GridState = {
  /** The window whose title bar the pointer went down on. */
  dragId: string | null
  /** The window under the pointer while dragging: the drop target. */
  overId: string | null
  /** What each field holds, with the sends that had succeeded when it was typed. */
  typed: Record<string, { text: string; clears: number }>
  /** The window last clicked: the one the arrow and page keys scroll. */
  selected: string | null
  /** Per window, the choice made for each part of a question of several parts. */
  answers: Record<string, string[]>
  /** Le chef qui se promène et fouette ; absent avant le premier dessin. */
  boss?: Boss
}

const START: GridState = { dragId: null, overId: null, typed: {}, selected: null, answers: {} }

/** Columns the button cluster of a title bar takes; a drag never starts on it. */
const BUTTONS_COLUMNS = 14

const WORDS = { busy: 'occupé', idle: 'inactif', unknown: 'inconnu' } as const
const BADGES = { remote: 'Remote', cloud: 'Cloud' } as const
const DOTS = { busy: COLORS.busy, idle: COLORS.idle, unknown: COLORS.dim } as const

/** Two downs on one window this close together are a double click. */
const DOUBLE_MS = 400
/** The last down: kept out of the state, which would redraw for nothing. */
let lastDown: { id: string; at: number } | undefined
/** Ce que le tick du chef lit : la dernière disposition dessinée (le minuteur ne voit pas les props suivantes). */
let latest: { laid: Cell[]; columns: number; rows: number } = { laid: [], columns: 0, rows: 0 }

/** Bulles de la messagerie pixel : fond et texte par rôle. */
const BUBBLES = {
  user: { bg: '#2f7cf6', fg: '#ffffff' },
  assistant: { bg: '#2b2f3a', fg: '#e6e8ee' },
} as const

const Grid: ClientModule<SessionGridProps, GridState> = (props, surface) => {
  const { Box, Text, Button, Input } = surface.elements
  const ids = props.sessions.map(one => one.id)
  const maximized = props.maximized ?? undefined
  const laid = cells(ids, surface.columns, surface.rows, props.minimized, maximized)
  const state = (): GridState => surface.state ?? START
  latest = { laid, columns: surface.columns, rows: surface.rows }

  // Le chef : un minuteur, démarré une fois, le fait avancer ; il poste le claquement (le son est joué côté hooks).
  if (state().boss === undefined && surface.columns > 0) {
    surface.every(TICK_MS, () => {
      const now = state()
      if (now.boss === undefined || !surface.isWindowFocused || surface.isMotionReduced) return
      const { boss, cracked } = stepBoss(now.boss, latest.laid, latest.columns, latest.rows, Math.random)
      surface.setState({ ...now, boss })
      if (cracked !== null) surface.post({ type: 'whip', id: cracked })
    })
    surface.setState({ ...state(), boss: newBoss(surface.columns, surface.rows) })
  }

  surface.onPointer(event => {
    if (event.button !== undefined && event.button !== 'left') return
    const now = state()
    if (event.type === 'down') {
      const under = windowAt(laid, event.x, event.y)
      const at = laid.find(c => c.id === under)
      // A double click opens the session in the app, but not on the title bar's buttons.
      const onButtons = at !== undefined && event.y <= at.y + 1 && event.x >= at.x + at.w - BUTTONS_COLUMNS
      const time = Date.now()
      if (under !== undefined && !onButtons && lastDown?.id === under && time - lastDown.at <= DOUBLE_MS) {
        lastDown = undefined
        surface.post({ type: 'open', id: under })

        return
      }
      lastDown = under === undefined ? undefined : { id: under, at: time }
      const isTitle = at !== undefined && event.y <= at.y + 1 && event.x < at.x + at.w - BUTTONS_COLUMNS
      if (at !== undefined && isTitle && maximized === undefined) {
        surface.setState({ ...now, dragId: at.id, overId: null, selected: at.id })
      } else if (under !== undefined && under !== now.selected) {
        surface.setState({ ...now, selected: under })
      }
    } else if (event.type === 'move' && now.dragId !== null) {
      const over = windowAt(laid, event.x, event.y)
      const overId = over !== undefined && over !== now.dragId ? over : null
      if (overId !== now.overId) surface.setState({ ...now, overId })
    } else if (event.type === 'up' && now.dragId !== null) {
      const target = windowAt(laid, event.x, event.y)
      surface.setState({ ...now, dragId: null, overId: null })
      if (target !== undefined && target !== now.dragId) {
        surface.post({ type: 'move', id: now.dragId, toId: target })
      }
    }
  })

  const hasInput = (s: SessionGridSession) => !(s.isHost || s.sendNote !== '')
  /** A page of a window: what ▲ ▼ and PageUp/PageDown move it by. */
  const page = (s: SessionGridSession, c: Cell) => Math.max(1, bodyRows(c.h, hasInput(s)) - 1)

  // The keys scroll the window last clicked (the maximized one, else the first, before any click).
  const { selected } = state()
  const target = selected !== null && ids.includes(selected) ? selected : maximized ?? ids[0]
  surface.onKey(event => {
    const s = props.sessions.find(one => one.id === target)
    const at = laid.find(c => c.id === target)
    if (s === undefined || at === undefined || event.ctrl || event.meta) return
    const by: Record<string, number> = { up: -1, down: 1, pageup: -page(s, at), pagedown: page(s, at), home: -100000 }
    const step = by[event.key]
    if (event.key === 'end') surface.post({ type: 'scroll', id: s.id, to: 'end' })
    else if (step !== undefined) surface.post({ type: 'scroll', id: s.id, by: step })
  })

  const button = (key: string, label: string, action: string, id: string, toId?: string) => (
    <Button
      key={key}
      plain
      label={label}
      onPress={() => {
        if (action !== 'move') surface.post({ type: action, id })
        else if (toId !== undefined) surface.post({ type: 'move', id, toId })
      }}
    />
  )

  const title = (s: SessionGridSession, c: Cell) => {
    const at = ids.indexOf(s.id)
    const isMinimized = props.minimized.includes(s.id) && maximized !== s.id
    const dot = DOTS[s.status]
    const word = WORDS[s.status]
    const left = Math.max(0, c.w - 4 - BUTTONS_COLUMNS - 2)
    const hasWord = left >= 24
    let rest = left - (hasWord ? word.length + 2 : 0)
    // A remote or cloud window says so, when the bar has room for it.
    const badge = s.origin === 'local' ? '' : BADGES[s.origin]
    const hasBadge = badge !== '' && rest >= 12
    if (hasBadge) rest -= badge.length + 2
    const name = truncate(s.name, Math.max(1, rest > 30 ? Math.floor(rest * 0.5) : rest))
    const cwdRoom = rest - name.length - 2
    const place = s.origin === 'local' ? s.cwd : 'session distante'
    const cwd = place !== '' && cwdRoom >= 6 ? truncate(place, cwdRoom) : ''

    return (
      <Box paddingX={1} height={1} justifyContent="space-between" backgroundColor={COLORS.bar}>
        <Box>
          <Text color={dot}>● </Text>
          <Text bold color={COLORS.text}>
            {name}
          </Text>
          {hasBadge && s.origin !== 'local' && <Text color={COLORS[s.origin]}>{`  ${badge}`}</Text>}
          {hasWord && <Text color={dot}>{`  ${word}`}</Text>}
          {cwd !== '' && <Text color={COLORS.dim}>{`  ${cwd}`}</Text>}
          {s.isHost && rest > 40 && <Text color={COLORS.accent}>  cette session</Text>}
        </Box>
        <Box gap={1}>
          {!isMinimized && (
            <Button key={`up:${s.id}`} plain label="▲" onPress={() => surface.post({ type: 'scroll', id: s.id, by: -page(s, c) })} />
          )}
          {!isMinimized && (
            <Button key={`down:${s.id}`} plain label="▼" onPress={() => surface.post({ type: 'scroll', id: s.id, by: page(s, c) })} />
          )}
          {button(`left:${s.id}`, '‹', 'move', s.id, ids[at - 1])}
          {button(`right:${s.id}`, '›', 'move', s.id, ids[at + 1])}
          {button(`min:${s.id}`, isMinimized ? '+' : '–', 'minimize', s.id)}
          {button(`max:${s.id}`, maximized === s.id ? '❐' : '□', 'maximize', s.id)}
          {button(`hide:${s.id}`, '×', 'hide', s.id)}
        </Box>
      </Box>
    )
  }

  const messages = (s: SessionGridSession, c: Cell, rows: number) => {
    if (s.isHistoryUnavailable) return <Text color={COLORS.dim}>Historique indisponible</Text>
    if (s.messages.length === 0) return <Text color={COLORS.dim}>Aucun message pour l’instant</Text>
    // Every line of the messages, wrapped to the window; the window shows `rows` of them: the
    // end while it follows, else from the line the person scrolled to.
    // Messagerie pixel : les bulles prennent les 4/5 de la largeur ; leurs lignes perdent la marque de rôle (2 caractères).
    const lines = bodyLines(s.messages, chatWidth(c.w)).map(line => (line.role === 'tool' ? line : { ...line, text: line.text.slice(2) }))
    const max = Math.max(0, lines.length - rows)
    const top = Math.min(props.scroll[s.id] ?? max, max)
    const isBehind = top < max
    const shown = lines.slice(top, top + (isBehind ? Math.max(0, rows - 1) : rows))
    const below = lines.length - (top + shown.length)
    // Une bulle = les lignes qui se suivent du même rôle, toutes à la largeur de la plus longue.
    const widths = shown.map(line => line.text.length)
    for (let at = 0; at < shown.length; ) {
      let end = at
      while (end + 1 < shown.length && shown[end + 1]?.role === shown[at]?.role) end++
      const w = Math.max(...widths.slice(at, end + 1))
      for (let i = at; i <= end; i++) widths[i] = w
      at = end + 1
    }

    return [
      ...shown.map((line, at) => {
        if (line.role === 'tool') {
          return (
            <Text key={`msg:${s.id}:${at}`} color={COLORS.dim} wrap="truncate-end">
              {line.text}
            </Text>
          )
        }
        const b = BUBBLES[line.role]
        const isUser = line.role === 'user'

        return (
          <Box key={`msg:${s.id}:${at}`} justifyContent={isUser ? 'flex-end' : 'flex-start'}>
            <Text backgroundColor={b.bg}>{' '}</Text>
            <Text color={b.fg} backgroundColor={b.bg} wrap="truncate-end">
              {line.text === '' ? ' ' : line.text}
            </Text>
            <Text backgroundColor={b.bg}>{' '.repeat(Math.max(1, (widths[at] ?? 0) - line.text.length + 1))}</Text>
          </Box>
        )
      }),
      isBehind && (
        <Button
          key={`end:${s.id}`}
          plain
          label={`↓ ${below} ligne${below > 1 ? 's' : ''}`}
          onPress={() => surface.post({ type: 'scroll', id: s.id, to: 'end' })}
        />
      ),
    ]
  }

  /** Rows the question pop-up takes: its border, then a question and its buttons per part. */
  const popupRows = (s: SessionGridSession) => 2 + 2 * (s.questions?.length ?? 0)
  const popup = (s: SessionGridSession, c: Cell) => {
    const qs = s.questions ?? []
    const chosen = state().answers[s.id] ?? []
    // One part: the choice goes at once. Several: each part keeps its choice, and the last one sends them all.
    const choose = (at: number, label: string) => {
      if (qs.length === 1) {
        surface.post({ type: 'send', id: s.id, text: label })

        return
      }
      const next = qs.map((_, i) => (i === at ? label : chosen[i] ?? ''))
      const now = state()
      if (next.every(one => one !== '')) {
        surface.setState({ ...now, answers: { ...now.answers, [s.id]: [] } })
        surface.post({ type: 'send', id: s.id, text: qs.map((q, i) => `${q.text} → ${next[i]}`).join('\n') })
      } else surface.setState({ ...now, answers: { ...now.answers, [s.id]: next } })
    }

    return (
      <Box key={`question:${s.id}`} flexDirection="column" borderStyle="round" borderColor={COLORS.accent} paddingX={1} height={popupRows(s)}>
        {qs.map((q, part) => {
          const room = Math.max(6, Math.floor((c.w - 6) / q.options.length) - 4)

          return [
            <Text key={`q:${s.id}:${part}`} bold color={COLORS.accent} wrap="truncate-end">
              {`${qs.length > 1 ? `${part + 1}/${qs.length} ` : ''}? ${q.text}`}
            </Text>,
            <Box key={`qa:${s.id}:${part}`} gap={1} overflow="hidden">
              {q.options.map((label, at) => (
                <Button
                  key={`answer:${s.id}:${part}:${at}`}
                  label={`${at + 1} ${truncate(label, room)}`}
                  variant={chosen[part] === label ? 'primary' : undefined}
                  onPress={() => choose(part, label)}
                />
              ))}
            </Box>,
          ]
        })}
      </Box>
    )
  }

  const footer = (s: SessionGridSession) => {
    if (s.isHost) return <Text color={COLORS.dim}>cette session — pas d’envoi à soi-même</Text>
    if (s.sendNote !== '') {
      return (
        <Text color={COLORS.dim} wrap="truncate-end">
          {s.sendNote}
        </Text>
      )
    }
    const fb = props.feedback[s.id]
    const clears = fb?.clears ?? 0
    const kept = state().typed[s.id]
    const note = fb?.state === 'sent' ? '✓ envoyé' : fb?.state === 'error' ? `⚠ ${fb.reason}` : ' '

    return (
      <Box flexDirection="column">
        <Text color={fb?.state === 'error' ? COLORS.error : COLORS.idle} wrap="truncate-end">
          {note}
        </Text>
        <Input
          key={`input:${s.id}`}
          placeholder="Écrire à cette session…"
          submitLabel="envoyer"
          value={kept !== undefined && kept.clears === clears ? kept.text : ''}
          onInput={value => {
            const now = state()
            surface.setState({ ...now, typed: { ...now.typed, [s.id]: { text: value, clears } } })
          }}
          onSubmit={value => {
            if (value.trim() !== '') surface.post({ type: 'send', id: s.id, text: value })
          }}
        />
      </Box>
    )
  }

  const card = (s: SessionGridSession, c: Cell) => {
    const isMinimized = props.minimized.includes(s.id) && maximized !== s.id
    const state_ = state()
    const boss = state_.boss
    const isWhipped = boss?.phase === 'whip' && boss.target === s.id && boss.t >= CRACK_TICK
    const border = isWhipped
      ? COLORS.error
      : s.id === state_.overId ? COLORS.accent : s.id === state_.dragId ? COLORS.dim : COLORS.border
    // ponytail: the pop-up takes its rows from the messages; the scroll's end ignores it (a few lines off).
    const hasPopup = (s.questions?.length ?? 0) > 0 && hasInput(s) && !isMinimized
    const rows = Math.max(1, bodyRows(c.h, hasInput(s)) - (hasPopup ? popupRows(s) : 0))

    return (
      <Box
        key={`win:${s.id}`}
        position="absolute"
        top={c.y}
        left={c.x + (isWhipped && boss !== undefined ? (boss.t % 2 === 0 ? 1 : -1) : 0)}
        width={c.w}
        height={isMinimized ? MIN_ROWS : c.h}
        flexDirection="column"
        borderStyle="round"
        borderColor={border}
        backgroundColor={COLORS.card}
        overflow="hidden"
      >
        {title(s, c)}
        {!isMinimized && (
          <Box flexGrow={1} flexDirection="column" paddingX={1} overflow="hidden">
            {messages(s, c, rows)}
          </Box>
        )}
        {hasPopup && popup(s, c)}
        {!isMinimized && (
          <Box paddingX={1} flexDirection="column">
            {footer(s)}
          </Box>
        )}
      </Box>
    )
  }

  /** Le chef par-dessus les fenêtres : son sprite, son fouet, sa bulle. */
  const chef = (b: Boss | undefined) => {
    if (b === undefined || laid.length === 0) return null
    const sprite = bossSprite(isMouthOpen(b), b.isFacingLeft)
    const whip = whipArt(b)
    const isCrack = b.phase === 'whip' && b.t >= CRACK_TICK
    const bubbleW = b.say.length + 2
    const bubbleLeft = Math.max(0, Math.min(surface.columns - bubbleW - 1, b.x - Math.floor(bubbleW / 2) + 4))
    const isBubbleBelow = b.y < 3

    return [
      <Box key="boss" position="absolute" top={b.y} left={b.x} flexDirection="column">
        {sprite.map((line, r) => (
          <Box key={`boss:${r}`} height={1}>
            {line.map((cell, c) => (
              <Text key={`boss:${r}:${c}`} backgroundColor={cell.bg}>
                {'  '}
              </Text>
            ))}
          </Box>
        ))}
      </Box>,
      whip !== '' && (
        <Box key="whip" position="absolute" top={b.y + (b.t < CRACK_TICK ? HAND_ROW - 2 : HAND_ROW)} left={Math.max(0, b.x - whip.length)}>
          <Text color="#c9772b">{whip}</Text>
        </Box>
      ),
      isCrack && (
        <Box key="crack" position="absolute" top={Math.max(0, b.y - 1)} left={Math.max(0, b.x - 10)}>
          <Text bold color="#1b1200" backgroundColor="#ffd21f">{' CRACK! '}</Text>
        </Box>
      ),
      b.phase === 'talk' && (
        <Box
          key="say"
          position="absolute"
          top={isBubbleBelow ? b.y + BOSS_H : b.y - 2}
          left={bubbleLeft}
          flexDirection="column"
        >
          {isBubbleBelow && <Text color="#ffffff">{`${' '.repeat(Math.max(1, b.x + 3 - bubbleLeft))}▲`}</Text>}
          <Text bold color="#111111" backgroundColor="#ffffff">{` ${b.say} `}</Text>
          {!isBubbleBelow && <Text color="#ffffff">{`${' '.repeat(Math.max(1, b.x + 3 - bubbleLeft))}▼`}</Text>}
        </Box>
      ),
    ]
  }

  return (
    <Box position="relative" width={surface.columns} height={surface.rows}>
      {laid.map(c => {
        const s = props.sessions.find(one => one.id === c.id)

        return s === undefined ? null : card(s, c)
      })}
      {chef(state().boss)}
    </Box>
  )
}

export default Grid
