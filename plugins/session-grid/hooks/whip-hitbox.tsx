import type { ClientModule } from 'claude-code'

// Zone invisible posée sur l'image : un clic (bouton enfoncé) demande un coup au module de hooks.
const Hitbox: ClientModule = (_props, surface) => {
  surface.onPointer(event => {
    if (event.type === 'down' && event.button !== 'right') surface.post({ whip: true })
  })

  return surface.elements.Box({ width: '100%', height: '100%' })
}

export default Hitbox
