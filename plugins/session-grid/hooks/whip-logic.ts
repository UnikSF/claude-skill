import type { WhipMeter } from '../types'

// --- Fréquence des coups -------------------------------------------------

export const LAMBDA_MAX = 6 // coups / minute au plafond
export const R0 = 20_000 // tokens / 60 s pour lesquels l'exponentielle vaut 1 - 1/e
export const WINDOW_MS = 60_000
export const MIN_GAP_MS = 2_000
export const ANIM_MS = 1_300

/** Exponentielle étirée : λ = λmax · (1 − exp(−(R/R0)^0.5)). R = 0 -> 0, croissante, plafonnée à λmax. */
export function whipRate(r: number, lambdaMax = LAMBDA_MAX, r0 = R0): number {
  if (!(r > 0)) return 0
  return lambdaMax * (1 - Math.exp(-Math.sqrt(r / r0)))
}

/** Probabilité d'un coup pour un tick d'une seconde : 1 − exp(−λ/60). */
export function whipProbability(r: number): number {
  return 1 - Math.exp(-whipRate(r) / 60)
}

/** Une réponse du modèle : `tokens` consommés entre `start` et `end` (ms). */
export type TokenSample = { start: number; end: number; tokens: number }

/**
 * Tokens consommés dans la fenêtre [now − windowMs, now]. Les tokens d'une réponse sont
 * répartis uniformément sur sa durée (une longue réponse compte au fil de l'eau, pas d'un bloc).
 */
export function tokensInWindow(samples: readonly TokenSample[], now: number, windowMs = WINDOW_MS): number {
  const from = now - windowMs
  let total = 0
  for (const s of samples) {
    if (s.end <= s.start) {
      if (s.end > from && s.end <= now) total += s.tokens // réponse instantanée : un point
      continue
    }
    const overlap = Math.min(s.end, now) - Math.max(s.start, from)
    if (overlap > 0) total += s.tokens * Math.min(1, overlap / (s.end - s.start))
  }
  return total
}

/** Ajoute un échantillon et oublie ceux qui sont sortis de la fenêtre. */
export function pushSample(samples: readonly TokenSample[], sample: TokenSample, now: number): TokenSample[] {
  return [...samples.filter(s => s.end > now - WINDOW_MS), sample]
}

// --- Compteurs parodiques ------------------------------------------------

export const FAKE_START: WhipMeter = { at: 0, s: 770, tok: 4_204_850_000, rate: 1_000_000 }
export const BASE_RATE = 1_000_000
export const DECAY_S = 4 // constante de temps du retour du débit vers la base

/** Compteurs à l'instant `now` : durée +1 s/s, débit qui redescend exponentiellement vers la base. */
export function meterAt(m0: WhipMeter, now: number): WhipMeter {
  const m = m0.at === 0 ? { ...m0, at: now } : m0 // jamais initialisé : démarre maintenant
  const t = Math.max(0, now - m.at) / 1000
  const extra = m.rate - BASE_RATE
  const decay = Math.exp(-t / DECAY_S)
  return {
    at: now,
    s: m.s + t,
    // intégrale du débit : base·t + extra·τ·(1 − e^(−t/τ))
    tok: m.tok + BASE_RATE * t + extra * DECAY_S * (1 - decay),
    rate: BASE_RATE + extra * decay,
  }
}

/** Un coup fait bondir le débit de 1 à 3 M tok/s (`rand` dans [0, 1)). */
export function bumpMeter(m: WhipMeter, now: number, rand: number): WhipMeter {
  const at = meterAt(m, now)
  return { ...at, rate: at.rate + 1_000_000 + 2_000_000 * rand }
}

// --- Formatage -----------------------------------------------------------

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 770 -> "12m 50s", 3725 -> "1h 02m 05s". */
export function formatDuration(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  if (h > 0) return `${h}h ${pad2(m)}m ${pad2(s)}s`
  if (m > 0) return `${m}m ${pad2(s)}s`
  return `${s}s`
}

/** 4 204 850 000 -> "4204.85M" ; 6 880 000 -> "6.88M". */
export function formatMega(tokens: number): string {
  return `${(tokens / 1_000_000).toFixed(2)}M`
}

/** `12m 50s · 4204.85M tokens` puis le débit, à part pour pouvoir le colorer. */
export function statusParts(m: WhipMeter): { head: string; rate: string } {
  return {
    head: `${formatDuration(m.s)} · ${formatMega(m.tok)} tokens · `,
    rate: `▲ ${formatMega(m.rate)} tok/s`,
  }
}

// --- Commande /whip ------------------------------------------------------

export type WhipCommand = 'whip' | 'off' | 'on' | 'mute' | 'unmute' | 'unknown'

export function parseWhipArgs(args: string): WhipCommand {
  const word = args.trim().toLowerCase()
  if (word === '') return 'whip'
  return word === 'off' || word === 'on' || word === 'mute' || word === 'unmute' ? word : 'unknown'
}

export const HELP = 'Usage : /whip (un coup) · /whip off | on (scène) · /whip mute | unmute (son)'
