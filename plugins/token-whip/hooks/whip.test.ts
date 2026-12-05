import { expect, mock, test } from 'claude-code/testing'

import {
  BASE_RATE,
  LAMBDA_MAX,
  bumpMeter,
  formatDuration,
  formatMega,
  meterAt,
  parseWhipArgs,
  pushSample,
  statusParts,
  tokensInWindow,
  whipProbability,
  whipRate,
} from './logic'
import { GRIDS, GW, bannersAt, sceneSvg } from './sprites'

// --- Fréquence ---------------------------------------------------------------

test('lambda: nul sans consommation, croissant, plafonné à lambdaMax', () => {
  expect(whipRate(0)).toBe(0)
  expect(whipRate(-5)).toBe(0)
  let previous = 0
  for (const r of [100, 1_000, 5_000, 20_000, 80_000, 500_000, 10_000_000]) {
    const lambda = whipRate(r)
    expect(lambda).toBeGreaterThan(previous)
    expect(lambda).toBeLessThanOrEqual(LAMBDA_MAX)
    previous = lambda
  }
  // R = R0 : 6 · (1 − e^−1)
  expect(Math.abs(whipRate(20_000) - LAMBDA_MAX * (1 - Math.exp(-1)))).toBeLessThan(1e-9)
  expect(LAMBDA_MAX - whipRate(1e12)).toBeLessThan(1e-3)
})

test('probabilité du tick : 1 − exp(−λ/60), jamais de coup sans tokens', () => {
  expect(whipProbability(0)).toBe(0)
  expect(Math.abs(whipProbability(20_000) - (1 - Math.exp(-whipRate(20_000) / 60)))).toBeLessThan(1e-12)
  expect(whipProbability(1e12)).toBeLessThan(1 - Math.exp(-LAMBDA_MAX / 60) + 1e-3)
  expect(whipProbability(10_000)).toBeGreaterThan(whipProbability(1_000))
})

test('tokens de la fenêtre de 60 s : répartis sur la durée de la réponse, anciens oubliés', () => {
  const now = 100_000
  // une réponse de 20 s entièrement dans la fenêtre, une autre qui en sort à moitié, une hors fenêtre
  const samples = [
    { start: 90_000, end: 100_000, tokens: 1000 },
    { start: 30_000, end: 50_000, tokens: 2000 }, // fenêtre : [40 000, 100 000] -> moitié
    { start: 0, end: 10_000, tokens: 9999 },
  ]
  expect(Math.round(tokensInWindow(samples, now))).toBe(2000)
  expect(tokensInWindow([], now)).toBe(0)
  expect(tokensInWindow([{ start: 99_000, end: 99_000, tokens: 7 }], now)).toBe(7) // instantanée
  // une réponse encore en cours ne compte que ce qui est écoulé
  expect(Math.round(tokensInWindow([{ start: 95_000, end: 105_000, tokens: 1000 }], now))).toBe(500)
  expect(pushSample(samples, { start: 99_000, end: 100_000, tokens: 1 }, now)).toHaveLength(3)
})

// --- Compteurs et formatage ----------------------------------------------------

test('formatage de la ligne parodique', () => {
  expect(formatDuration(770)).toBe('12m 50s')
  expect(formatDuration(3725)).toBe('1h 02m 05s')
  expect(formatDuration(45)).toBe('45s')
  expect(formatMega(4_204_850_000)).toBe('4204.85M')
  expect(formatMega(6_880_000)).toBe('6.88M')
  const line = statusParts({ at: 0, s: 770, tok: 4_204_850_000, rate: 6_880_000 })
  expect(line.head + line.rate).toBe('12m 50s · 4204.85M tokens · ▲ 6.88M tok/s')
})

test('le débit fictif bondit à chaque coup puis redescend vers la base ; le total grimpe', () => {
  const t0 = 1_000_000
  const start = { at: t0, s: 770, tok: 4_204_850_000, rate: BASE_RATE }
  const hit = bumpMeter(start, t0, 0)
  expect(hit.rate).toBe(BASE_RATE + 1_000_000)
  expect(bumpMeter(start, t0, 0.999).rate).toBeLessThan(BASE_RATE + 3_000_000 + 1)

  let previous = hit.rate
  for (const s of [1, 2, 4, 8]) {
    const later = meterAt(hit, t0 + s * 1000)
    expect(later.rate).toBeLessThan(previous)
    expect(later.rate).toBeGreaterThan(BASE_RATE)
    previous = later.rate
  }
  expect(meterAt(hit, t0 + 60_000).rate - BASE_RATE).toBeLessThan(1)
  expect(meterAt(hit, t0 + 10_000).s).toBe(780)
  expect(meterAt(hit, t0 + 10_000).tok).toBeGreaterThan(start.tok + 10 * BASE_RATE)
})

test('arguments de /whip', () => {
  expect(parseWhipArgs('')).toBe('whip')
  expect(parseWhipArgs(' OFF ')).toBe('off')
  expect(parseWhipArgs('on')).toBe('on')
  expect(parseWhipArgs('mute')).toBe('mute')
  expect(parseWhipArgs('unmute')).toBe('unmute')
  expect(parseWhipArgs('bof')).toBe('unknown')
})

// --- Sprites -------------------------------------------------------------------

test('les grilles de pixels sont rectangulaires, les SVG bornés, les bandeaux au bon moment', () => {
  for (const [name, grid] of Object.entries(GRIDS)) {
    const widths = new Set(grid.map(row => row.length))
    expect(widths.size).toBe(1)
    expect(name.length).toBeGreaterThan(0)
  }
  expect(GRIDS.MASCOT[0]!.length).toBe(16)
  expect(GW).toBe(128)

  const rest = sceneSvg(null)
  expect(rest).toStartWith('<svg')
  expect(rest).not.toContain('<text')
  for (const elapsed of [0, 100, 250, 400, 600, 900, 1200]) {
    const svg = sceneSvg(elapsed, 3)
    expect(svg.length).toBeLessThan(131_072)
    const banners = bannersAt(elapsed)
    expect(svg.includes('CRACK!')).toBe(banners.crack)
    expect(svg.includes('MORE TOKENS.')).toBe(banners.moreTokens)
  }
  expect(bannersAt(500)).toEqual({ crack: true, moreTokens: true })
  expect(sceneSvg(1400)).toBe(rest) // l'animation est finie : retour au repos
})

// --- Commande, persistance, rendu ------------------------------------------------

const BAND = {
  plugin: 'token-whip',
  component: 'AbovePrompt',
  requestId: 'band',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 20,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

test('/whip : coup à la demande, off/on/mute/unmute persistés, aide', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  // magasin en mémoire, lisible par le test (`$.store` n'est pas sur le `$` du test)
  const kept: Record<string, unknown> = { off: true }
  on('store.get', (_, e) => ({ value: kept[e.key] }))
  on('store.set', (_, e) => {
    kept[e.key] = e.value
    return { value: { isSet: true, version: 1 } }
  })
  const played: string[] = []
  on('command.register', () => ({ value: { command: 'whip' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('audio.play', (_, e) => {
    played.push(String(e.clip.asset))
    return { value: undefined }
  })

  const whip = (args: string) =>
    $.command.run({ command: 'whip', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
  const start = () => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // La scène telle qu'elle est dessinée : le SVG (absent du terminal ou si masquée) et la ligne de texte.
  const look = async (surface: 'desktop' | 'vscode' | 'mobile') => {
    const ui = await $.ui.mount({ ...BAND, surface })
    const svg = await ui.find({ type: 'Svg' })
    const status = await ui.find({ type: 'Text', text: /tokens/ })
    await ui.unmount()

    return { source: svg === undefined ? undefined : String(svg.props.source), status: status?.text }
  }

  await start()

  // `off` lu dans le magasin : la scène est masquée, /whip ne frappe pas
  expect((await look('desktop')).source).toBeUndefined()
  expect((await whip('')).text).toMatch(/désactivé/)
  expect(played).toEqual([])

  // on : la scène revient, au repos (pas de bandeau)
  expect((await whip('on')).text).toMatch(/rétablie/)
  expect(kept.off).toBe(false)
  const rest = await look('desktop')
  expect(rest.source).toBeDefined()
  expect(rest.source).not.toContain('CRACK!')
  expect(rest.status).toBe('12m 50s · 4204.85M tokens · ▲ 1.00M tok/s')

  // /whip : un coup, avec son, texte minimal, bandeaux dans la scène sur toutes les surfaces dessinées
  const whipped = await whip('')
  expect(whipped.text).toBe('CRACK!')
  expect(whipped.isTextDisplayOnly).toBe(true)
  expect(played).toEqual(['assets/whip.wav'])
  await clock.advance(250) // vitesse ×2 : 500 ms de chronologie, les deux bandeaux
  for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
    const { source } = await look(surface)
    expect(source).toContain('CRACK!')
    expect(source).toContain('MORE TOKENS.')
  }
  // repli terminal : du texte seulement
  const terminal = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await terminal.find({ type: 'Text', text: /CRACK!/ }))?.text).toMatch(/CRACK! .*tok\/s/)
  await terminal.unmount()

  // un clic sur le bouton de la scène fouette aussi, sur chaque surface
  await clock.advance(2000)
  {
    const n = played.length
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    await ui.press({ key: 'whip' })
    await ui.unmount()
    expect(played.length).toBe(n + 1)
    await clock.advance(2000)
  }
  {
    // desktop : un clic sur l'image (la zone invisible poste { whip: true })
    const n = played.length
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await ui.pointer({ type: 'down', x: 5, y: 1, button: 'left' })
    await ui.unmount()
    expect(played.length).toBe(n + 1)
    await clock.advance(2000)
  }

  // un second coup relance l'animation ; passé 1,3 s tout retombe au repos
  await whip('')
  await clock.advance(2000)
  expect((await look('desktop')).source).not.toContain('CRACK!')

  // mute / unmute : persistés, plus de son
  expect((await whip('mute')).text).toMatch(/coupé/)
  expect(kept.muted).toBe(true)
  const before = played.length
  await whip('')
  expect(played.length).toBe(before)
  expect((await whip('unmute')).text).toMatch(/rétabli/)
  expect(kept.muted).toBe(false)

  // off : scène masquée et persisté ; une nouvelle session relit le magasin
  await whip('off')
  expect(kept.off).toBe(true)
  expect((await look('desktop')).source).toBeUndefined()
  await start()
  expect((await look('desktop')).source).toBeUndefined()

  // argument inconnu : aide, rien d'autre
  expect((await whip('bof')).text).toMatch(/Usage/)
})

test('tirage aléatoire : seulement si busy et tokens réellement consommés', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  const played: string[] = []
  const playedAt: number[] = []
  on('store.get', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'whip' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.state', (_, e) => ({ status: e.status }))
  on('audio.play', (_, e) => {
    played.push(String(e.clip.asset))
    playedAt.push(clock.now())
    return { value: undefined }
  })
  on('turn.step', async function* (_, e) {
    // le « modèle » : une réponse qui a coûté 100 000 tokens
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      stopReason: 'end_turn' as const,
      usage: { input_tokens: 40_000, output_tokens: 60_000, cache_read_input_tokens: 9e9, cache_creation_input_tokens: 9e9, model: 'm' },
    }
  })

  const step = async () => {
    for await (const _ of $.turn.step({ turnId: 't', index: 0, model: 'm', messageCount: 1 })) void _
  }
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  // occupé mais sans token consommé : probabilité nulle, aucun coup
  await $.session.state({ status: 'busy' })
  await clock.advance(30_000)
  expect(played).toEqual([])

  // des tokens réels (les caches ne comptent pas), mais plus occupé : aucun coup
  await step()
  await $.session.state({ status: 'idle' })
  await clock.advance(30_000)
  expect(played).toEqual([])

  // occupé avec des tokens (λ ≈ 5 coups/min) : 200 tirages, la chance de n'en rater aucun est de l'ordre de 1e-8
  await $.session.state({ status: 'busy' })
  for (let round = 0; round < 4; round++) {
    await step()
    for (let s = 0; s < 50; s++) {
      await clock.advance(1000)
    }
  }
  expect(played.length).toBeGreaterThan(0)
  expect(played.length).toBeLessThanOrEqual(100) // au plus un coup toutes les 2 s sur 200 s
  for (let i = 1; i < playedAt.length; i++) expect(playedAt[i]! - playedAt[i - 1]!).toBeGreaterThanOrEqual(2000)
})
