// Le mod « whip » (ex token-whip), intégré à session-grid : scène pixel-art au-dessus de la grille,
// coups aléatoires selon les tokens, /whip, clic sur l'image.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

/** Ce que `drawWhip` dessine dans : l'événement `ui.render` de la rangée. */
type WhipDrawable = Parameters<EngineInterface['ui']['resolve']>[0]

import {
  ANIM_MS,
  FAKE_START,
  HELP,
  MIN_GAP_MS,
  bumpMeter,
  meterAt,
  parseWhipArgs,
  pushSample,
  statusParts,
  tokensInWindow,
  whipProbability,
} from './whip-logic'
import type { TokenSample } from './whip-logic'
import { GH, GW, SCALE, bannersAt, sceneSvg } from './whip-sprites'

// Tout l'état affiché vit dans des atomes : les écrire redessine la rangée.
const hit = atom({ plugin: 'session-grid', key: 'whipHit' } as const, { at: 0, n: 0 })
const meter = atom({ plugin: 'session-grid', key: 'whipMeter' } as const, FAKE_START)
const frame = atom({ plugin: 'session-grid', key: 'whipFrame' } as const, 0)
const tick = atom({ plugin: 'session-grid', key: 'whipTick' } as const, 0)
const isOff = atom({ plugin: 'session-grid', key: 'whipOff' } as const, false)
const isMuted = atom({ plugin: 'session-grid', key: 'whipMuted' } as const, false)

// L'animation joue SPEED fois plus vite que la chronologie des sprites (écrite pour 1,3 s).
const SPEED = 2
const SHOW_MS = ANIM_MS / SPEED
const FRAME_MS = 50
const HITBOX_ROWS = 6

const say = (text: string) => ({ text, isTextDisplayOnly: true as const }) // affiché, jamais envoyé au modèle

// ponytail: l'état « technique » est en variables de module (`$` ne passe qu'à des fonctions de premier niveau) ;
// un rechargement à chaud le remet à zéro, sans conséquence.
let isBusy = false
let samples: TokenSample[] = []
let lastHitAt = -Infinity
let animation: Timer | null = null

/** Un coup : scène, compteurs, son. Le chef de la grille l'appelle aussi. */
/** /whip off coupe aussi le chef de la grille. */
export async function isWhipOff($: EngineInterface): Promise<boolean> {
  return read($, isOff)
}

export async function whip($: EngineInterface, now: number) {
  lastHitAt = now
  await update($, hit, h => ({ at: now, n: h.n + 1 }))
  await update($, meter, m => bumpMeter(m, now, Math.random()))
  // Un coup pendant une animation la relance : `hit.at` change, la minuterie de 100 ms continue.
  animation ??= $.clock.every(FRAME_MS, () => void frameTick($).catch(() => {}))
  if (!(await read($, isMuted))) void $.audio.play({ asset: 'assets/whip.wav' }).catch(() => {})
}

// Un clic sur l'image (ou le bouton du terminal) : même coup que /whip.
async function pressWhip($: EngineInterface) {
  if (!(await read($, isOff))) await whip($, await $.clock.now())
}

async function frameTick($: EngineInterface) {
  const now = await $.clock.now()
  const { at } = await read($, hit)
  if (now - at >= SHOW_MS) {
    animation?.cancel()
    animation = null
  }
  await update($, frame, f => f + 1) // la dernière image redessine le repos
}

// Une fois par seconde : horloge parodique, et tirage au sort d'un coup si Claude travaille.
async function secondTick($: EngineInterface) {
  if (await read($, isOff)) return
  const now = await $.clock.now()
  await update($, tick, n => n + 1)
  if (!isBusy || now - lastHitAt < MIN_GAP_MS) return
  if (Math.random() < whipProbability(tokensInWindow(samples, now))) await whip($, now)
}

async function setFlag($: EngineInterface, key: 'off' | 'muted', value: boolean) {
  await $.store.set(`whip.${key}`, value)
  if (key === 'off') await update($, isOff, () => value)
  else await update($, isMuted, () => value)
}

/** Au démarrage de la session (appelé par le `session.start` de session-grid) : réglages, minuteur, /whip. */
export async function startWhip($: EngineInterface) {
  const now = await $.clock.now()
  const stored = { off: await $.store.get('whip.off'), muted: await $.store.get('whip.muted') }
  await update($, isOff, () => stored.off === true)
  await update($, isMuted, () => stored.muted === true)
  await update($, meter, m => meterAt(m, now))
  $.clock.every(1000, () => void secondTick($).catch(() => {}))
  await $.command.register({
    name: 'whip',
    description: 'Un coup de fouet cosmétique (off | on | mute | unmute)',
    argumentHint: '[off|on|mute|unmute]',
    immediate: true,
  })
}

export const registerWhip = (on: Parameters<Register>[0]) => {
  on('session.state', ($, e, next) => {
    isBusy = e.status === 'busy'

    return next(e)
  })

  // Vrai usage des réponses du modèle : sortie + entrée non cachée, répartis sur la durée de la réponse.
  on('turn.step', async function* ($, e, next) {
    const start = await $.clock.now().catch(() => 0)
    const result = yield* next(e)
    try {
      if (result.usage && start > 0) {
        const end = await $.clock.now()
        const tokens = result.usage.output_tokens + result.usage.input_tokens
        samples = pushSample(samples, { start, end, tokens }, end)
      }
    } catch {
      // cosmétique : une mesure ratée ne doit rien changer au tour
    }

    return result
  })

  on('command.run', { command: 'whip' }, async ($, e) => {
    switch (parseWhipArgs(e.args)) {
      case 'off':
        await setFlag($, 'off', true)
        return say('Whip : scène masquée, plus de coups.')
      case 'on':
        await setFlag($, 'off', false)
        return say('Whip : scène rétablie.')
      case 'mute':
        await setFlag($, 'muted', true)
        return say('Whip : son coupé.')
      case 'unmute':
        await setFlag($, 'muted', false)
        return say('Whip : son rétabli.')
      case 'whip':
        if (await read($, isOff)) return say('Whip est désactivé : /whip on pour le rétablir.')
        await whip($, await $.clock.now())
        return say('CRACK!')
      default:
        return say(HELP)
    }
  })

  // Le clic posté par la zone invisible de l'image.
  on('ui.message', async ($, e, next) => {
    if (e.element !== 'whip-hitbox') return next(e)
    if ((e.data as { whip?: boolean } | null)?.whip) await pressWhip($)

    return {}
  })
}

/** La scène du fouet, pour la rangée au-dessus du prompt ; null quand /whip off. */
export async function drawWhip($: EngineInterface, e: WhipDrawable) {
  if (await read($, isOff)) return null

  // Lus pour s'abonner : chaque coup, image ou seconde redessine la rangée.
  const { at, n } = await read($, hit)
  await read($, frame)
  await read($, tick)
  const now = await $.clock.now()
  const elapsed = (now - at) * SPEED // en temps de la chronologie des sprites
  const isHit = at > 0 && elapsed >= 0 && elapsed < ANIM_MS
  const { head, rate } = statusParts(meterAt(await read($, meter), now))

  if (e.surface === 'terminal') {
    // Pas de Svg ici : une ligne de texte.
    const { Box, Button, Text } = $.ui.resolve(e)
    const banners = isHit ? bannersAt(elapsed) : { crack: false, moreTokens: false }

    return (
      <Box flexDirection="row">
        <Button key="whip" label="Fouetter" hotkey="w" onPress={() => pressWhip($)} />
        <Text>
          {' '}
          <Text color="cyan">{isHit ? '(>_<)' : '(o_o)'}</Text>{' '}
          {banners.moreTokens && <Text bold color="red">MORE TOKENS. </Text>}
          {banners.crack && <Text bold color="yellow">CRACK! </Text>}
          <Text dimColor>{head}</Text>
          <Text color="red">{rate}</Text>
        </Text>
      </Box>
    )
  }

  const elements = $.ui.resolve(e)
  if (!('Svg' in elements)) return null // une surface sans Svg (déjà traitée : le terminal)
  const { Box, Svg, Text } = elements
  const Client = e.surface === 'desktop' && 'Client' in elements ? elements.Client : undefined

  return (
    <Box flexDirection="column">
      <Box position="relative">
        <Svg
          source={sceneSvg(isHit ? elapsed : null, n)}
          alt={isHit ? 'Un gant fouette une mascotte bleue : CRACK! MORE TOKENS.' : 'Une mascotte bleue et Monsieur Loyal (cliquer pour fouetter)'}
          width={GW * SCALE}
          height={GH * SCALE}
        />
        {Client !== undefined && (
          // ponytail: hauteur en lignes (≈ 108 px d'image) ; « 100% » donnait 1 ligne. À ajuster si la police change.
          <Box position="absolute" top={0} left={0} right={0} height={HITBOX_ROWS}>
            <Client key="whip-hitbox" module="./whip-hitbox.tsx" width="100%" height={HITBOX_ROWS} />
          </Box>
        )}
      </Box>
      <Text mono>
        <Text dimColor>{head}</Text>
        <Text color="red">{rate}</Text>
      </Text>
    </Box>
  )
}
