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

// --- Encombrement ------------------------------------------------------------
// ponytail: le sprite est un Svg (whip-sprites.ts, 78 × 60 px) ; sa place en cellules est estimée (≈ 8 × 18 px la cellule).

/** Cellules qu'occupe le chef, en largeur et en hauteur. */
export const BOSS_W = 10
export const BOSS_H = 4

// --- Mouvement --------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const pick = <T>(items: readonly T[], r: number): T => items[Math.min(items.length - 1, Math.floor(r * items.length))] as T
const gap = (r: number) => Math.round(WHIP_GAP[0] + r * (WHIP_GAP[1] - WHIP_GAP[0]))

/** Le premier chef, en bas à gauche, qui frappera bientôt. */
export function newBoss(cols: number, rows: number): Boss {
  const y = Math.max(0, rows - BOSS_H)

  return { x: 0, y, tx: 0, ty: y, target: null, phase: 'walk', t: 0, say: '', nextWhipIn: 12, isFacingLeft: false }
}

/** Le buddy d'une fenêtre : en bas à droite, au-dessus du bord (cellules, ≈ 40 × 40 px). */
export const buddySpot = (c: BossCell): { x: number; y: number } => ({ x: c.x + c.w - BUDDY_W - 2, y: c.y + c.h - BUDDY_H - 2 })
export const BUDDY_W = 5
export const BUDDY_H = 3

/** Où se poser pour fouetter une fenêtre : juste à gauche de son buddy, le fouet vers lui. */
export function spotFor(c: BossCell, cols: number, rows: number): { x: number; y: number } {
  const buddy = buddySpot(c)

  return { x: clamp(buddy.x - BOSS_W, 0, Math.max(0, cols - BOSS_W)), y: clamp(buddy.y + BUDDY_H - BOSS_H, 0, Math.max(0, rows - BOSS_H)) }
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
    // Arrivé à côté du buddy : il se tourne vers lui (à sa droite) et frappe.
    return { boss: { ...n, phase: 'whip', t: 0, isFacingLeft: false, nextWhipIn: gap(rand()) }, cracked: null }
  }
  if (rand() < TALK_CHANCE) return { boss: { ...n, phase: 'talk', t: 0, say: pick(PHRASES, rand()) }, cracked: null }

  return { boss: { ...n, ...wander() }, cracked: null }
}

/** La bouche s'ouvre et se ferme pendant qu'il parle. */
export const isMouthOpen = (b: Boss): boolean => b.phase === 'talk' && b.t % 2 === 0 && b.t < TALK_TICKS - 2

/** Le fouet : levé, puis claqué ; null hors de `whip`. */
export const whipPose = (b: Boss): 'up' | 'crack' | null =>
  b.phase !== 'whip' ? null : b.t < CRACK_TICK ? 'up' : 'crack'

/** La fenêtre qui encaisse le coup en ce moment, et depuis combien de ticks. */
export const whippedOf = (b: Boss | undefined): { id: string; t: number } | null =>
  b !== undefined && b.phase === 'whip' && b.target !== null && b.t >= CRACK_TICK ? { id: b.target, t: b.t } : null
