// Pixel-art dessiné à la main (grilles de caractères) -> chaîne SVG. Aucun asset externe.
// Grille de la scène : 128 x 36 « pixels », la ligne de sol est en y = 33.

export const GW = 128
export const GH = 36
export const SCALE = 3 // px CSS par pixel de grille : 384 x 108
const GROUND = 33

type Palette = Record<string, string>

const PAL: Palette = {
  K: '#14183a', // contour
  B: '#3d7bff', // corps
  L: '#8fb8ff', // reflet
  D: '#2a52c4', // ombre
  E: '#0b0d24', // yeux
  W: '#ffffff',
  P: '#ff8fb0', // joues
  H: '#2d6bff', // haut-de-forme
  Y: '#ffcf33', // or
  S: '#f2c9a0', // peau
  M: '#3a2412', // moustache
  R: '#d62839', // manteau
  T: '#22263a', // pantalon
  G: '#c4cbe0', // gris du gant
  C: '#d62839', // manchette
  O: '#7a0f1a', // bouche ouverte
}

// Mascotte : petite goutte bleue à deux pieds, 16 x 14.
export const MASCOT = [
  '......KKKK......',
  '....KKBBBBKK....',
  '...KBBLLBBBBBK..',
  '..KBBLLBBBBBBBK.',
  '..KBBBBBBBBBBBK.',
  '.KBBBBBBBBBBBBK.',
  '.KBBBBBBBBBBBBK.',
  '.KBBBBBBBBBBBBK.',
  '.KBBBBBBBBBBBBK.',
  '.KBBBBBBBBBBBBK.',
  '.KDBBBBBBBBBBDK.',
  '..KDDBBBBBBDDK..',
  '...KKDDDDDDKK...',
  '....KK....KK....',
]

// Visages, posés sur la mascotte ('.' = on ne touche pas).
const FACE_CALM = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '....WE....WE....',
  '....EE....EE....',
  '...P........P...',
  '.......KK.......',
]
const FACE_OUCH = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '....E......E....',
  '.....E....E.....',
  '....E......E....',
  '...P........P...',
  '......KWWK......',
]

// Monsieur Loyal : haut-de-forme bleu, manteau rouge, 10 x 20.
export const LOYAL = [
  '..HHHHHH..',
  '..HHHHHH..',
  '..HHHHHH..',
  '..YYYYYY..',
  '.KKKKKKKK.',
  '..SSSSSS..',
  '..SKSSKS..',
  '..SSSSSS..',
  '..MMMMMM..',
  '...SSSS...',
  '.RRRWWRRR.',
  'RRRRWWRRRR',
  'RRRRYRRRRR',
  'RRRRYRRRRR',
  'RSRRYRRRSR',
  '.RRRRRRRR.',
  '..TTTTTT..',
  '..TTTTTT..',
  '..TT..TT..',
  '..KK..KK..',
]

// Gant de dessin animé, 10 x 9.
export const GLOVE = [
  '..KKKKKK..',
  '.KWWWWWWK.',
  'KWWGWGWGWK',
  'KWWWWWWWWK',
  'KWWWWWWWWK',
  '.KWWWWWWK.',
  '..KWWWWK..',
  '..KCCCCK..',
  '..KCCCCK..',
]

export const GRIDS = { MASCOT, FACE_CALM, FACE_OUCH, LOYAL, GLOVE }

// --- Mini-canvas à pixels --------------------------------------------------

type Px = Map<number, string>

function put(px: Px, x: number, y: number, c: string) {
  x = Math.round(x)
  y = Math.round(y)
  if (x >= 0 && x < GW && y >= 0 && y < GH) px.set(y * GW + x, c)
}

function blit(px: Px, grid: readonly string[], x0: number, y0: number) {
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = PAL[row[x]!]
      if (c !== undefined) put(px, x0 + x, y0 + y, c)
    }
  })
}

/** Les pixels, fusionnés en segments horizontaux : peu de <rect>, bien sous la limite de 131 072 caractères. */
function rects(px: Px): string {
  const keys = [...px.keys()].sort((a, b) => a - b)
  let out = ''
  for (let i = 0; i < keys.length; ) {
    const k = keys[i]!
    const c = px.get(k)!
    let len = 1
    while (i + len < keys.length && keys[i + len] === k + len && px.get(k + len) === c && (k + len) % GW !== 0) len++
    out += `<rect x="${k % GW}" y="${Math.floor(k / GW)}" width="${len}" height="1" fill="${c}"/>`
    i += len
  }
  return out
}

type Pt = readonly [number, number]

function curve(a: Pt, b: Pt, c: Pt, steps = 48): Pt[] {
  const pts: Pt[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    pts.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]])
  }
  return pts
}

/** Fouet tressé : manche brun foncé épais, puis tresse orange / marron qui s'affine. */
function drawWhip(px: Px, a: Pt, b: Pt, c: Pt) {
  const pts = curve(a, b, c)
  pts.forEach(([x, y], i) => {
    const handle = i < 5
    const color = handle ? '#4a2a0c' : Math.floor(i / 2) % 2 === 0 ? '#e8892b' : '#8a4a12'
    put(px, x, y, color)
    if (i < pts.length * 0.4) put(px, x, y + 1, handle ? '#4a2a0c' : '#8a4a12')
  })
}

function drawArc(px: Px, a: Pt, b: Pt, c: Pt) {
  curve(a, b, c, 40).forEach(([x, y], i) => {
    if (i % 3 !== 2) put(px, x, y, '#ffffff')
  })
}

/** Étoile d'impact : huit rayons blancs, cœur jaune. */
function drawStar(px: Px, cx: number, cy: number, r: number) {
  for (let d = -r; d <= r; d++) {
    put(px, cx + d, cy, '#ffffff')
    put(px, cx, cy + d, '#ffffff')
    put(px, cx + d, cy + d, '#ffffff')
    put(px, cx + d, cy - d, '#ffffff')
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) <= 3) put(px, cx + dx, cy + dy, '#ffe45c')
  }
  put(px, cx, cy, '#ffffff')
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// --- Chronologie d'un coup (ms depuis le déclenchement) ----------------------

const IMPACT: Pt = [59, 24]
const MASCOT_AT: Pt = [56, 19]
const LOYAL_AT: Pt = [104, 13]

const POSES: { until: number; glove: Pt; whip: [Pt, Pt, Pt] }[] = [
  { until: 180, glove: [6, 14], whip: [[16, 16], [14, 3], [34, 5]] }, // armé
  { until: 420, glove: [22, 12], whip: [[32, 15], [46, 17], [59, 24]] }, // claque
  { until: 700, glove: [16, 13], whip: [[26, 16], [40, 24], [46, 31]] }, // retombe
  { until: 1100, glove: [8, 15], whip: [[18, 18], [16, 26], [24, 31]] }, // se retire
]

const IMPACT_AT = 180
const CRACK_FROM = 200
const CRACK_TO = 800
const TOKENS_FROM = 300
const TOKENS_TO = 1100

/** Les textes visibles à cet instant du coup (partagé avec le repli terminal et les tests). */
export function bannersAt(elapsed: number): { crack: boolean; moreTokens: boolean } {
  return {
    crack: elapsed >= CRACK_FROM && elapsed < CRACK_TO,
    moreTokens: elapsed >= TOKENS_FROM && elapsed < TOKENS_TO,
  }
}

const FONT = `font-family="Impact, 'Arial Black', 'Helvetica Neue', Arial, sans-serif" font-weight="900" text-anchor="middle" paint-order="stroke" stroke-linejoin="round"`

function banner(text: string, x: number, y: number, rot: number, size: number, width: number, fill: string, stroke: string, strokeWidth: number, pop: boolean) {
  const s = pop ? 1.12 : 1
  return `<text x="${x}" y="${y}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" ${FONT} fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" transform="rotate(${rot} ${x} ${y - size / 3}) translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})">${text}</text>`
}

/**
 * La scène. `elapsed` = ms depuis le coup (null : au repos, mascotte + Monsieur Loyal).
 * `n` = numéro du coup, graine des carrés bleus.
 */
export function sceneSvg(elapsed: number | null, n = 0): string {
  const ground: Px = new Map()
  for (let x = 0; x < GW; x++) put(ground, x, GROUND, x % 2 === 0 ? '#3a3f5c' : '#2c3049')
  const loyal: Px = new Map()
  blit(loyal, LOYAL, LOYAL_AT[0], LOYAL_AT[1])

  const hit = elapsed !== null && elapsed < 1300
  const struck = hit && elapsed >= IMPACT_AT && elapsed < 1000
  const mascot: Px = new Map()
  blit(mascot, MASCOT, MASCOT_AT[0], MASCOT_AT[1])
  blit(mascot, struck ? FACE_OUCH : FACE_CALM, MASCOT_AT[0], MASCOT_AT[1])

  // Mascotte écrasée à l'impact, puis qui tremble de gauche à droite.
  let mascotTransform = ''
  if (struck) {
    const cx = MASCOT_AT[0] + 8
    if (elapsed < 320) mascotTransform = `translate(${cx} ${GROUND}) scale(1.14 0.84) translate(${-cx} ${-GROUND})`
    else if (elapsed < 700) mascotTransform = `translate(${Math.floor(elapsed / 100) % 2 === 0 ? 1 : -1} 0)`
  }

  let fx = ''
  let banners = ''
  if (hit) {
    const px: Px = new Map()
    const pose = POSES.find(p => elapsed < p.until)
    if (pose) {
      blit(px, GLOVE, pose.glove[0], pose.glove[1])
      drawWhip(px, ...pose.whip)
    }
    if (elapsed >= IMPACT_AT && elapsed < 420) {
      drawArc(px, [34, 5], [52, 3], [60, 19])
      drawArc(px, [30, 9], [49, 10], [57, 22])
    } else if (elapsed >= 420 && elapsed < 560) {
      drawArc(px, [59, 24], [57, 31], [46, 31])
    }
    if (elapsed >= IMPACT_AT && elapsed < 420) drawStar(px, IMPACT[0], IMPACT[1], elapsed < 300 ? 5 : 3)

    // Carrés bleus (« tokens ») qui giclent de l'impact.
    const rand = mulberry32(n * 2654435761 + 17)
    const t = (elapsed - IMPACT_AT) / 1000
    if (t > 0 && t < 0.9) {
      const blues = ['#3d7bff', '#8fb8ff', '#2a52c4']
      for (let i = 0; i < 12; i++) {
        const angle = -Math.PI + 0.35 + rand() * (Math.PI - 0.7) // demi-cercle vers le haut
        const speed = 16 + rand() * 24
        const size = rand() < 0.4 ? 1 : 2
        const color = blues[i % 3]!
        const x = IMPACT[0] + Math.cos(angle) * speed * t
        const y = IMPACT[1] + Math.sin(angle) * speed * t + 0.5 * 55 * t * t
        for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) put(px, x + dx, y + dy, color)
      }
    }
    fx = rects(px)

    const b = bannersAt(elapsed)
    if (b.moreTokens) {
      banners += banner('MORE TOKENS.', 40, 12, -5, 9, 60, '#ffffff', '#e0212d', 3, elapsed < TOKENS_FROM + 100)
    }
    if (b.crack) {
      banners += banner('CRACK!', 92, 19, 7, 11, 36, '#ffd21f', '#2a1a00', 2.4, elapsed < CRACK_FROM + 100)
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GW} ${GH}" shape-rendering="crispEdges">` +
    rects(ground) +
    rects(loyal) +
    (mascotTransform ? `<g transform="${mascotTransform}">${rects(mascot)}</g>` : rects(mascot)) +
    fx +
    banners +
    `</svg>`
  )
}

// --- Petits sprites de la grille : le chef et les buddies des fenêtres ------

const tiny = (w: number, h: number, scale: number, px: Px, flip = false) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">` +
  (flip ? `<g transform="translate(${w} 0) scale(-1 1)">${rects(px)}</g>` : rects(px)) +
  '</svg>'

/** Échelle des sprites de la grille (px CSS par pixel). */
export const TINY_SCALE = 3
/** Le chef : Monsieur Loyal, son fouet à gauche ; 26 × 20 pixels. */
export const CHEF_W = 26
export const CHEF_H = 20
const CHEF_X = 16
const MOUTH_ROW = 9

/** Monsieur Loyal tel que dans la scène ; bouche ouverte quand il crie, fouet levé ou claqué. */
export function chefSvg(isMouthOpen: boolean, whip: 'up' | 'crack' | null, isFacingRight: boolean): string {
  const px: Px = new Map()
  blit(px, LOYAL.map((row, y) => (y === MOUTH_ROW && isMouthOpen ? '...SOOS...' : row)), CHEF_X, 0)
  const hand: Pt = [CHEF_X + 1, 14]
  if (whip === 'up') drawWhip(px, hand, [CHEF_X - 4, -2], [CHEF_X - 10, 3])
  if (whip === 'crack') {
    drawWhip(px, hand, [8, 18], [1, 13])
    for (const [x, y] of [[0, 12], [1, 11], [2, 12], [1, 13], [0, 14], [2, 14]] as const) put(px, x, y, '#ffcf33')
  }

  return tiny(CHEF_W, CHEF_H, TINY_SCALE, px, isFacingRight)
}

/** Ce que fait l'agent d'une fenêtre, et donc son buddy. */
export type BuddyMood = 'sleep' | 'think' | 'ask' | 'unknown' | 'ouch'

// Yeux fermés (veille), regard en l'air à gauche ou à droite (réflexion), grands ouverts (question).
const FACE_SLEEP = ['', '', '', '', '', '', '', '....EE....EE....', '...P........P...', '.......KK.......']
const faceThink = (isRight: boolean) => ['', '', '', '', '', '', isRight ? '....WE....WE....' : '....EW....EW....', '....WW....WW....', '...P........P...', '......K.........']
const FACE_ASK = ['', '', '', '', '', '....WW....WW....', '....WE....WE....', '....EE....EE....', '...P........P...', '.......KK.......']

const Z = ['KKK', '..K', '.K.', 'KKK']

/** Le buddy : la mascotte (16 × 14) et, au-dessus, ce qu'elle fait ; 20 × 20 pixels, `frame` l'anime. */
export const BUDDY_SCALE = 2
export const BUDDY_PX = 20
export function buddySvg(mood: BuddyMood, frame = 0): string {
  const px: Px = new Map()
  const f = Math.max(0, Math.floor(frame))
  // réflexion : elle sautille ; veille : elle respire (un pixel, une image sur deux)
  const bob = mood === 'think' || mood === 'ask' ? (f % 2 === 0 ? 0 : -1) : 0
  blit(px, MASCOT, 0, 6 + bob)
  const face = mood === 'ouch' ? FACE_OUCH : mood === 'sleep' ? FACE_SLEEP : mood === 'think' ? faceThink(f % 4 < 2) : mood === 'ask' ? FACE_ASK : FACE_CALM
  blit(px, face, 0, 6 + bob)
  if (mood === 'sleep') {
    // deux Z qui montent et s'effacent, décalés
    for (const [k, x] of [[0, 12], [2, 16]] as const) {
      const y = 6 - ((f + k) % 4) * 2
      if (y >= 0) Z.forEach((row, dy) => [...row].forEach((ch, dx) => ch === 'K' && put(px, x + dx - 2, y + dy - 3, '#cfd8ff')))
    }
  }
  if (mood === 'think') {
    // bulle de pensée : trois points qui apparaissent un à un
    for (let i = 0; i < 3; i++) if (f % 4 > i) { put(px, 11 + i * 3, 2, '#ffffff'); put(px, 12 + i * 3, 2, '#ffffff'); put(px, 11 + i * 3, 3, '#ffffff'); put(px, 12 + i * 3, 3, '#ffffff') }
  }
  if (mood === 'ask' || mood === 'unknown') {
    // « ! » jaune qui saute (question en attente) ; « ? » gris (état inconnu)
    const y = mood === 'ask' && f % 2 === 0 ? 0 : 1
    const color = mood === 'ask' ? '#ffcf33' : '#9aa3b8'
    const glyph = mood === 'ask' ? ['KK', 'KK', 'KK', '..', 'KK'] : ['KKK', '..K', '.KK', '...', '.K.']
    glyph.forEach((row, dy) => [...row].forEach((ch, dx) => ch === 'K' && put(px, 16 + dx, y + dy, color)))
  }
  if (mood === 'ouch') for (const [x, y] of [[15, 1], [17, 0], [18, 3], [14, 3]] as const) put(px, x, y, '#ffcf33')

  return tiny(BUDDY_PX, BUDDY_PX, BUDDY_SCALE, px)
}
