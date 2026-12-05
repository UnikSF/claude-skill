// Compteurs parodiques : un instantané à l'instant `at` (ms), extrapolé par `meterAt`.
export type WhipMeter = {
  at: number
  /** durée fictive affichée, en secondes */
  s: number
  /** total fictif de tokens */
  tok: number
  /** débit fictif, tokens par seconde */
  rate: number
}

export type WhipHit = { at: number; n: number }

declare module 'claude-code' {
  interface PluginState {
    'token-whip': {
      hit: WhipHit
      meter: WhipMeter
      frame: number
      tick: number
      isOff: boolean
      isMuted: boolean
    }
  }
}
