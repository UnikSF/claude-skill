// Le chef : un petit patron pixel-art qui se promène sur la grille, vient fouetter une
// fenêtre à intervalles réguliers et crie une phrase au hasard. Logique pure, sans `$`
// ni `surface` : grid.tsx la fait avancer d'un pas par tick et la dessine.

/** Une fenêtre telle que la grille l'a posée (cellules). */
export type BossCell = { id: string; x: number; y: number; w: number; h: number }

export type Boss = {
  x: number
  y: number
  /** Où il va. */
  tx: number
  ty: number
  /** La fenêtre qu'il va fouetter ; null : il se promène. */
  target: string | null
  phase: 'walk' | 'whip' | 'talk'
  /** Ticks passés dans la phase. */
  t: number
  /** Ce qu'il crie pendant `talk`. */
  say: string
  /** Ticks de promenade avant le prochain coup. */
  nextWhipIn: number
  /** Regarde à gauche (le fouet part de ce côté). */
  isFacingLeft: boolean
}

export const TICK_MS = 150
export const WHIP_TICKS = 6
export const TALK_TICKS = 16
/** Entre deux coups : de 5 à 9 s de promenade. */
export const WHIP_GAP: [number, number] = [33, 60]
/** À l'arrivée d'une balade, une chance sur 4 de crier quand même. */
export const TALK_CHANCE = 0.25
/** Le coup part (son, fenêtre qui tremble) à ce tick de `whip`. */
export const CRACK_TICK = 2

export const PHRASES = [
  'Plus vite !',
  'Travail !',
  'Encore !',
  "T'es trop lent !",
  'Au boulot !',
  'Pas de pause !',
  "C'est tout ?!",
  'Des tokens, vite !',
  'Je veux du code !',
  'Allez, on tape !',
  'Plus de tokens !',
  'On dort ou quoi ?!',
] as const

// --- Sprite : Monsieur Loyal, le même que dans la scène du fouet (7 × 6 pixels) ---
// ponytail: des cases à fond plein et non des demi-blocs : sur bureau la hauteur de ligne laisse des trous entre ▀ et ▄.

/** Pixels en largeur et en hauteur ; une cellule de texte étant ~2× plus haute que large, 2 colonnes par pixel. */
const PX_W = 7
export const BOSS_W = PX_W * 2
export const BOSS_H = 6
/** Ligne du sprite où se trouve la main (le fouet part de là). */
export const HAND_ROW = 4

// Couleurs reprises de whip-sprites.ts.
const PALETTE: Record<string, string> = {
  H: '#2d6bff', // haut-de-forme
  Y: '#ffcf33', // or
  K: '#14183a', // contour, yeux
  S: '#f2c9a0', // peau
  M: '#3a2412', // moustache
  O: '#e0303a', // bouche ouverte
  R: '#d62839', // manteau
  W: '#ffffff', // plastron
  T: '#22263a', // pantalon
}

const BODY = ['..HHH..', '.KYYYK.', '.SKSKS.', 'MOUTH', 'SRRWRRS', '.T...T.']
const MOUTH_SHUT = '.SMMMS.'
const MOUTH_OPEN = '.SMOMS.'

/** Un pixel du sprite : sa couleur, absente quand il est transparent. */
export type SpriteCell = { bg?: string }

/** Le sprite, ligne par ligne, `PX_W` pixels par ligne (la main côté où il regarde). */
export function bossSprite(isMouthOpen: boolean, isFacingLeft: boolean): SpriteCell[][] {
  return BODY.map(row => (row === 'MOUTH' ? (isMouthOpen ? MOUTH_OPEN : MOUTH_SHUT) : row))
    .map(row => (isFacingLeft ? [...row].reverse() : [...row]))
    .map(px => px.map(p => ({ bg: PALETTE[p] })))
}

// --- Mouvement --------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const pick = <T>(items: readonly T[], r: number): T => items[Math.min(items.length - 1, Math.floor(r * items.length))] as T
const gap = (r: number) => Math.round(WHIP_GAP[0] + r * (WHIP_GAP[1] - WHIP_GAP[0]))

/** Le premier chef, en bas à gauche, qui frappera bientôt. */
export function newBoss(cols: number, rows: number): Boss {
  const y = Math.max(0, rows - BOSS_H)

  return { x: 0, y, tx: 0, ty: y, target: null, phase: 'walk', t: 0, say: '', nextWhipIn: 12, isFacingLeft: false }
}

/** Où se poser pour fouetter une fenêtre : contre son bord droit, à hauteur de sa barre de titre. */
export function spotFor(c: BossCell, cols: number, rows: number): { x: number; y: number } {
  return { x: clamp(c.x + c.w - BOSS_W - 2, 0, Math.max(0, cols - BOSS_W)), y: clamp(c.y + 2, 0, Math.max(0, rows - BOSS_H)) }
}

/**
 * Un tick. `rand` rend un nombre dans [0, 1). Rend le chef d'après et, au moment du
 * claquement, l'id de la fenêtre fouettée.
 */
export function stepBoss(
  b: Boss,
  laid: readonly BossCell[],
  cols: number,
  rows: number,
  rand: () => number,
): { boss: Boss; cracked: string | null } {
  const maxX = Math.max(0, cols - BOSS_W)
  const maxY = Math.max(0, rows - BOSS_H)
  const wander = (): Pick<Boss, 'tx' | 'ty'> => ({ tx: Math.round(rand() * maxX), ty: Math.round(rand() * maxY) })
  let n: Boss = { ...b, x: clamp(b.x, 0, maxX), y: clamp(b.y, 0, maxY), t: b.t + 1 }

  if (n.phase === 'whip') {
    const cracked = n.t === CRACK_TICK && n.target !== null && laid.some(c => c.id === n.target) ? n.target : null
    if (n.t >= WHIP_TICKS) n = { ...n, phase: 'talk', t: 0, say: pick(PHRASES, rand()) }

    return { boss: n, cracked }
  }
  if (n.phase === 'talk') {
    if (n.t >= TALK_TICKS) n = { ...n, phase: 'walk', t: 0, target: null, ...wander() }

    return { boss: n, cracked: null }
  }

  // walk : la fenêtre visée a pu disparaître
  if (n.target !== null && !laid.some(c => c.id === n.target)) n = { ...n, target: null, ...wander() }
  n = { ...n, nextWhipIn: n.nextWhipIn - 1 }
  if (n.target === null && n.nextWhipIn <= 0 && laid.length > 0) {
    const c = pick(laid, rand())
    const spot = spotFor(c, cols, rows)
    n = { ...n, target: c.id, tx: spot.x, ty: spot.y }
  }

  // Deux colonnes par tick en largeur (les cellules sont hautes), une ligne en hauteur.
  const dx = clamp(n.tx - n.x, -2, 2)
  const dy = clamp(n.ty - n.y, -1, 1)
  n = { ...n, x: n.x + dx, y: n.y + dy, isFacingLeft: dx < 0 ? true : dx > 0 ? false : n.isFacingLeft }
  if (n.x !== n.tx || n.y !== n.ty) return { boss: n, cracked: null }

  if (n.target !== null) {
    // Arrivé contre la fenêtre : il se tourne vers elle (à sa gauche) et frappe.
    return { boss: { ...n, phase: 'whip', t: 0, isFacingLeft: true, nextWhipIn: gap(rand()) }, cracked: null }
  }
  if (rand() < TALK_CHANCE) return { boss: { ...n, phase: 'talk', t: 0, say: pick(PHRASES, rand()) }, cracked: null }

  return { boss: { ...n, ...wander() }, cracked: null }
}

/** La bouche s'ouvre et se ferme pendant qu'il parle. */
export const isMouthOpen = (b: Boss): boolean => b.phase === 'talk' && b.t % 2 === 0 && b.t < TALK_TICKS - 2

/** Le fouet, à gauche du chef : levé, puis claqué à plat ; '' hors de `whip`. */
export function whipArt(b: Boss): string {
  if (b.phase !== 'whip') return ''
  if (b.t < CRACK_TICK) return '  ⌒╮'

  return b.t < CRACK_TICK + 2 ? '✸≈≈≈≈≈≈╾' : ' ~≈≈≈≈≈╾'
}
