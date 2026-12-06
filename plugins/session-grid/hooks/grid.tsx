// The surface module of the grid: it draws the windows with `surface.elements`
// and turns every click, edit and drag into a post to the hooks module
// (register.tsx), which owns the state. No `$` here.
import type { ClientModule } from 'claude-code'

import type { SessionGridProps, SessionGridSession } from '../types'
import { COLORS, INPUT_ROWS, MIN_ROWS, bodyLines, bodyRows, cells, chatWidth, isFence, mdLine, truncate, windowAt } from './layout'
import type { Cell } from './layout'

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
}

const START: GridState = { dragId: null, overId: null, typed: {}, selected: null, answers: {} }

/** Columns the button cluster of a title bar takes; a drag never starts on it. */
const BUTTONS_COLUMNS = 18

const WORDS = { busy: 'occupé', idle: 'inactif', unknown: 'inconnu' } as const
const BADGES = { remote: 'Remote', cloud: 'Cloud' } as const
const DOTS = { busy: COLORS.busy, idle: COLORS.idle, unknown: COLORS.dim } as const

/** Two downs on one window this close together are a double click. */
const DOUBLE_MS = 400
/** The last down: kept out of the state, which would redraw for nothing. */
let lastDown: { id: string; at: number } | undefined
/** A drag in a window's messages: the window and the row the pointer is at, in fractions of a row. */
let pan: { id: string; y: number } | undefined
/** La fenêtre qu'on étire par sa poignée, et la taille demandée en dernier. */
let stretching: { id: string; w: number; h: number } | undefined
/** La fenêtre qu'on déplace : prise par ✥, posée par « Déposer ici » sur une autre (le bureau n'envoie pas le glisser). */
let carrying: string | undefined
/** Ce que chaque fenêtre montre au dernier dessin : sa ligne du haut et la plus basse possible. */
const viewOf = new Map<string, { top: number; max: number }>()

/** Bulles façon messagerie : grises à gauche (l'agent), bleues à droite (vous). */
const BUBBLES = {
  user: { bg: '#1a8cff', fg: '#ffffff', code: { bg: '#0b62c4', fg: '#ffffff' } },
  assistant: { bg: '#e9e9eb', fg: '#111111', code: { bg: '#d3d3d8', fg: '#1f2328' } },
} as const

const Grid: ClientModule<SessionGridProps, GridState> = (props, surface) => {
  const { Box, Text, Button, Input } = surface.elements
  const ids = props.sessions.map(one => one.id)
  const maximized = props.maximized ?? undefined
  const laid = cells(ids, surface.columns, surface.rows, props.minimized, maximized, props.sizes, props.perLine)
  const state = (): GridState => surface.state ?? START

  surface.onPointer(event => {
    // Une fenêtre qu'on étire : son coin bas-droit suit le pointeur ; un clic (sur la poignée, qui le suit) la pose.
    if (stretching !== undefined) {
      const at = laid.find(one => one.id === stretching?.id)
      if (at === undefined || event.type === 'leave' || event.type === 'down') {
        stretching = undefined
        surface.setState({ ...state() })
        return
      }
      if (event.type === 'move') {
        const w = event.x - at.x + 1
        const h = event.y - at.y + 1
        if (w !== stretching.w || h !== stretching.h) {
          stretching = { id: at.id, w, h }
          // Sa propre taille aussi : les hooks ne savent pas en combien de cases le bureau l'a posée.
          surface.post({ type: 'stretch', id: at.id, w, h, columns: surface.columns, rows: surface.rows })
        }
      }
      return
    }
    if (event.button !== undefined && event.button !== 'left') return
    // Glisser dans les messages les fait défiler, comme au doigt (terminal ; le bureau n'envoie ni la molette ni les clics à la grille).
    if (event.type === 'move' && pan !== undefined) {
      const y = event.fine?.y ?? event.y
      const by = Math.trunc(pan.y - y)
      if (by !== 0) {
        pan = { ...pan, y: pan.y - by }
        surface.post({ type: 'scroll', id: pan.id, by })
      }

      return
    }
    if (event.type === 'up') pan = undefined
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
      // Dans la zone des messages (ni la barre de titre, ni le champ du bas) : un glisser y fait défiler.
      const isBody = at !== undefined && event.y > at.y + 1 && event.y < at.y + at.h - (2 + INPUT_ROWS)
      pan = isBody && at !== undefined ? { id: at.id, y: event.fine?.y ?? event.y } : undefined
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
    const hasSize = maximized === undefined && props.sizes?.[s.id] !== undefined
    const left = Math.max(0, c.w - 4 - BUTTONS_COLUMNS - 2 - (hasSize ? 2 : 0))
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
      <Box paddingX={1} height={1} justifyContent="space-between" backgroundColor={COLORS.bar} overflow="hidden">
        {/* Le titre cède la place aux boutons : il se coupe d'un « … » au lieu de passer à la ligne. */}
        <Box flexGrow={1} flexShrink={1} minWidth={0} height={1} overflow="hidden">
          <Text color={dot}>● </Text>
          <Text bold color={COLORS.text} wrap="truncate-end">
            {name}
          </Text>
          {hasBadge && s.origin !== 'local' && <Text color={COLORS[s.origin]}>{`  ${badge}`}</Text>}
          {hasWord && <Text color={dot} wrap="truncate-end">{`  ${word}`}</Text>}
          {cwd !== '' && <Text color={COLORS.dim} wrap="truncate-end">{`  ${cwd}`}</Text>}
          {s.isHost && rest > 40 && <Text color={COLORS.accent}>  cette session</Text>}
        </Box>
        <Box gap={1} flexShrink={0} height={1}>
          {!isMinimized && (
            <Button key={`up:${s.id}`} plain label="▲" onPress={() => surface.post({ type: 'scroll', id: s.id, by: -page(s, c) })} />
          )}
          {!isMinimized && (
            <Button key={`down:${s.id}`} plain label="▼" onPress={() => surface.post({ type: 'scroll', id: s.id, by: page(s, c) })} />
          )}
          {/* Une fenêtre étirée revient à sa taille normale. */}
          {hasSize && <Button key={`size:reset:${s.id}`} plain label="=" onPress={() => surface.post({ type: 'resize', id: s.id, dw: 0, dh: 0 })} />}
          {maximized === undefined && ids.length > 1 && (
            <Button
              key={`grab:${s.id}`}
              plain
              label={carrying === s.id ? '◆' : '✥'}
              onPress={() => {
                carrying = carrying === s.id ? undefined : s.id
                surface.setState({ ...state() })
              }}
            />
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
    if (s.isHistoryUnavailable) {
      return (
        <Text color={COLORS.dim} wrap="wrap">
          {`Historique indisponible${s.historyWhy ? ` : ${s.historyWhy}` : ''}`}
        </Text>
      )
    }
    if (s.messages.length === 0) return <Text color={COLORS.dim}>Aucun message pour l’instant</Text>
    // Every line of the messages, wrapped to the window; the window shows `rows` of them: the
    // end while it follows, else from the line the person scrolled to.
    // Messagerie pixel : les bulles prennent les 4/5 de la largeur ; leurs lignes perdent la marque de rôle (2 caractères).
    // Le texte des bulles perd sa marque de rôle ; un bloc de code (entre ```) est suivi d'une ligne à l'autre.
    let inCode = false
    const lines = bodyLines(s.messages, chatWidth(c.w), props.expanded?.[s.id]).map(line => {
      const isBubble = line.role === 'user' || line.role === 'assistant'
      const isStart = !line.text.startsWith('  ')
      const text = isBubble ? line.text.slice(2) : line.text
      if (!isBubble || isStart) inCode = false
      if (isBubble && isFence(text)) {
        inCode = !inCode
        return { ...line, isStart, text, code: 'fence' as const }
      }

      return { ...line, isStart, text, code: isBubble && inCode ? ('in' as const) : undefined }
    })
    const max = Math.max(0, lines.length - rows)
    const top = Math.min(props.scroll[s.id] ?? max, max)
    viewOf.set(s.id, { top, max })
    const isBehind = top < max
    const shown = lines.slice(top, top + (isBehind ? Math.max(0, rows - 1) : rows))
    const below = lines.length - (top + shown.length)
    // Une bulle par message (ses lignes qui se suivent) ; les lignes d'outil restent à part, en gris.
    const groups: { at: number; lines: typeof shown }[] = []
    shown.forEach((line, at) => {
      const last = groups[groups.length - 1]
      const isBubble = line.role === 'user' || line.role === 'assistant'
      if (last !== undefined && isBubble && !line.isStart && last.lines[0]?.role === line.role) last.lines.push(line)
      else groups.push({ at, lines: [line] })
    })

    return [
      ...groups.map(({ at, lines: group }) => {
        const first = group[0]
        if (first === undefined) return null
        if (first.role === 'tool' || first.role === 'thinking') {
          const isOpen = first.id !== undefined && (props.expanded?.[s.id] ?? []).includes(first.id)
          // Le contenu d'un appel déplié (entrée, résultat) ou d'une réflexion : en retrait, comme dans une session.
          if (first.isDetail === true) {
            return first.role === 'tool' ? (
              <Text key={`msg:${s.id}:${at}`} mono color="#c8ccd6" backgroundColor="#15171c" wrap="truncate-end">
                {first.text === '' ? ' ' : first.text}
              </Text>
            ) : (
              <Text key={`msg:${s.id}:${at}`} italic color={COLORS.dim} wrap="truncate-end">
                {first.text === '' ? ' ' : first.text}
              </Text>
            )
          }
          // La tête : un clic déplie ou replie, quand il y a quelque chose dessous.
          if (first.hasDetail === true && first.id !== undefined) {
            const key = first.id

            return (
              <Button
                key={`msg:${s.id}:${at}`}
                plain
                label={truncate(`${isOpen ? '▾' : '▸'} ${first.text}`, Math.max(8, c.w - 4))}
                onPress={() => surface.post({ type: 'expand', id: s.id, key })}
              />
            )
          }

          return (
            <Text key={`msg:${s.id}:${at}`} color={COLORS.dim} wrap="truncate-end">
              {first.text}
            </Text>
          )
        }
        const b = BUBBLES[first.role]
        const isUser = first.role === 'user'
        // Sur le bureau, un bord arrondi de la couleur du fond fait la bulle sans prendre de ligne ;
        // le terminal, où un bord prend une ligne, garde des lignes pleines.
        const round = props.isDesktop === true ? { borderStyle: 'round', borderColor: b.bg } : {}
        // La queue de la bulle, en bas, côté de celui qui parle.
        // Collée au coin bas de la bulle (marge négative : elle mord sur le bord arrondi).
        const tail = (
          <Box marginRight={isUser ? 0 : -1} marginLeft={isUser ? -1 : 0}>
            <Text color={b.bg} bold>
              {isUser ? '◣' : '◢'}
            </Text>
          </Box>
        )

        return (
          <Box key={`msg:${s.id}:${at}`} justifyContent={isUser ? 'flex-end' : 'flex-start'} alignItems="flex-end">
            {!isUser && tail}
            <Box flexDirection="column" backgroundColor={b.bg} paddingX={1} {...round}>
              {group.map((line, i) => {
                const k = `msg:${s.id}:${at}:${i}`
                // ``` : la langue du bloc, discrète ; dedans : police fixe sur un fond de code.
                if (line.code === 'fence') {
                  return (
                    <Text key={k} color={b.fg} backgroundColor={b.bg} dimColor wrap="truncate-end">
                      {line.text.replace(/```/, '').trim() || ' '}
                    </Text>
                  )
                }
                if (line.code === 'in') {
                  return (
                    <Text key={k} mono color={b.code.fg} backgroundColor={b.code.bg} wrap="truncate-end">
                      {line.text === '' ? ' ' : line.text}
                    </Text>
                  )
                }
                const pieces = mdLine(line.text)

                return (
                  <Text key={k} color={b.fg} backgroundColor={b.bg} wrap="truncate-end">
                    {pieces.length === 0
                      ? ' '
                      : pieces.length === 1 && pieces[0]?.bold !== true && pieces[0]?.italic !== true && pieces[0]?.code !== true && pieces[0]?.link !== true
                        ? pieces[0]?.text
                        : pieces.map((piece, j) => (
                          <Text
                            key={`${k}:${j}`}
                            bold={piece.bold}
                            italic={piece.italic}
                            underline={piece.link}
                            mono={piece.code}
                            color={piece.code ? b.code.fg : b.fg}
                            backgroundColor={piece.code ? b.code.bg : b.bg}
                          >
                            {piece.text}
                          </Text>
                        ))}
                  </Text>
                )
              })}
            </Box>
            {isUser && tail}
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

  const footer = (s: SessionGridSession, c: Cell) => {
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
        {/* Le champ prend toute la largeur de la fenêtre. */}
        <Box width="100%" flexDirection="column" alignItems="stretch">
          <Input
            key={`input:${s.id}`}
            rows={INPUT_ROWS}
            // ponytail: le champ du bureau prend la largeur de son texte d'attente : des espaces insécables l'étirent à la fenêtre.
            placeholder={`Écrire à cette session…${' '.repeat(Math.max(0, c.w - 36))}`}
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
      </Box>
    )
  }

  /**
   * La colonne de défilement, à droite des messages : tout en haut, une page, trois lignes, puis
   * vers le bas. Le bureau n'envoie à la grille ni la molette ni les clics : ces boutons, si.
   */
  const scrollBar = (s: SessionGridSession, c: Cell, rows: number) => {
    if (s.isHistoryUnavailable || s.messages.length === 0) return null
    // La grille seule sait ce qu'elle montre : elle envoie la ligne du haut voulue, pas un décalage
    // que les hooks recalculeraient avec une autre hauteur (ce qui bloquait le défilement par moments).
    const go = (by: number | 'end') => () => {
      const view = viewOf.get(s.id)
      const top = by === 'end' || view === undefined ? undefined : Math.max(0, Math.min(view.top, view.max) + by)
      surface.post(top === undefined || view === undefined || top >= view.max ? { type: 'scroll', id: s.id, to: 'end' } : { type: 'scroll', id: s.id, top })
    }
    const all = [
      { key: 'top', label: '⤒', by: -100000 },
      { key: 'pgup', label: '⇞', by: -page(s, c) },
      { key: 'up', label: '↑', by: -3 },
      { key: 'down', label: '↓', by: 3 },
      { key: 'pgdn', label: '⇟', by: page(s, c) },
      { key: 'end', label: '⤓', by: 'end' as const },
    ]
    // Peu de place : les pages et les bouts d'abord.
    const shown = rows >= 6 ? all : rows >= 4 ? all.filter(one => one.key !== 'up' && one.key !== 'down') : all.filter(one => one.key === 'pgup' || one.key === 'pgdn')

    return (
      <Box flexDirection="column" justifyContent="space-between" width={2}>
        {shown.map(one => (
          <Button key={`bar:${one.key}:${s.id}`} plain label={one.label} onPress={go(one.by)} />
        ))}
      </Box>
    )
  }

  const card = (s: SessionGridSession, c: Cell) => {
    const isMinimized = props.minimized.includes(s.id) && maximized !== s.id
    const state_ = state()
    // Le chef (dessiné côté hooks, en Svg par-dessus la grille) fouette cette fenêtre : bord rouge, elle tremble.
    const whipped = props.whipped?.id === s.id ? props.whipped : undefined
    const isWhipped = whipped !== undefined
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
        left={c.x + (whipped !== undefined ? (whipped.t % 2 === 0 ? 1 : -1) : 0)}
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
          <Box flexGrow={1} flexDirection="row" overflow="hidden">
            {/* À la fin, calé en bas (le dernier message reste visible) ; remonté, calé en haut : le début d'un long message se relit. */}
            <Box flexGrow={1} flexDirection="column" justifyContent={props.scroll[s.id] === undefined ? 'flex-end' : 'flex-start'} paddingX={1} overflow="hidden">
              {messages(s, c, rows)}
            </Box>
            {scrollBar(s, c, rows)}
          </Box>
        )}
        {hasPopup && popup(s, c)}
        {!isMinimized && (
          <Box paddingX={1} flexDirection="column">
            {footer(s, c)}
          </Box>
        )}
      </Box>
    )
  }

  return (
    <Box position="relative" width={surface.columns} height={surface.rows}>
      {laid.map(c => {
        const s = props.sessions.find(one => one.id === c.id)

        return s === undefined ? null : card(s, c)
      })}
      {/* Une fenêtre prise (✥) : chaque autre fenêtre offre sa place, la prise peut être annulée. */}
      {carrying !== undefined &&
        laid.map(c => {
          const isCarried = c.id === carrying
          const label = isCarried ? ' Annuler ' : ' ⤵ Déposer ici '

          return (
            <Box key={`drop:${c.id}`} position="absolute" top={c.y + Math.floor(c.h / 2)} left={c.x + Math.max(1, Math.floor((c.w - label.length) / 2))} height={1} backgroundColor={isCarried ? COLORS.border : COLORS.accent}>
              <Button
                key={`drop-btn:${c.id}`}
                plain
                label={label}
                onPress={() => {
                  const from = carrying
                  carrying = undefined
                  if (from !== undefined && !isCarried) surface.post({ type: 'move', id: from, toId: c.id })
                  surface.setState({ ...state() })
                }}
              />
            </Box>
          )
        })}
      {/* La poignée d'étirement, sur le coin bas-droit de chaque fenêtre (pas d'une fenêtre agrandie ni réduite). */}
      {maximized === undefined &&
        laid
          .filter(c => !props.minimized.includes(c.id))
          .map(c => {
            const isOn = stretching?.id === c.id
            const grab = () => {
              stretching = isOn ? undefined : { id: c.id, w: c.w, h: c.h }
              surface.setState({ ...state() })
            }

            return (
              <Box key={`grip:${c.id}`} position="absolute" top={c.y + c.h - 1} left={c.x + c.w - 1} width={1} height={1}>
                <Button key={`grip-btn:${c.id}`} plain label={isOn ? "◆" : "◢"} onPress={grab} />
              </Box>
            )
          })}
    </Box>
  )
}

export default Grid
