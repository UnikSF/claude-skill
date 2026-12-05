// Génère assets/whip.wav : un claquement de fouet synthétisé (Node, sans dépendance).
// Usage : node tools/make-whip.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 22050
const SECONDS = 0.9
const N = Math.floor(RATE * SECONDS)

// Bruit pseudo-aléatoire reproductible : le même wav à chaque exécution.
let seed = 0x5eed
const noise = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2147483648 - 1
}

// Le claquement : bruit blanc passé dans un passe-haut (dérivée) puis un léger passe-bas,
// attaque quasi instantanée (1 ms), décroissance exponentielle rapide.
const dry = new Float32Array(N)
let prev = 0
let low = 0
for (let i = 0; i < N; i++) {
  const t = i / RATE
  const white = noise()
  const high = white - prev // passe-haut simple : un claquement est aigu
  prev = white
  low += 0.65 * (high - low) // coupe un peu les aigus extrêmes
  const attack = Math.min(1, t / 0.001)
  const crack = attack * Math.exp(-t / 0.028)
  dry[i] = low * crack
}

// Petite queue d'écho : trois répétitions de plus en plus faibles.
const out = new Float32Array(N)
const echoes = [
  [0, 1],
  [0.09, 0.28],
  [0.17, 0.14],
  [0.27, 0.07],
]
for (const [delay, gain] of echoes) {
  const d = Math.floor(delay * RATE)
  for (let i = 0; i + d < N; i++) out[i + d] += dry[i] * gain
}

// Normalise puis encode en PCM 16 bits mono.
let peak = 0
for (const v of out) peak = Math.max(peak, Math.abs(v))
const pcm = Buffer.alloc(N * 2)
for (let i = 0; i < N; i++) {
  const fade = Math.min(1, (N - i) / 200) // évite un clic final
  pcm.writeInt16LE(Math.round((out[i] / peak) * 0.85 * fade * 32767), i * 2)
}

const header = Buffer.alloc(44)
header.write('RIFF', 0)
header.writeUInt32LE(36 + pcm.length, 4)
header.write('WAVE', 8)
header.write('fmt ', 12)
header.writeUInt32LE(16, 16) // taille du bloc fmt
header.writeUInt16LE(1, 20) // PCM
header.writeUInt16LE(1, 22) // mono
header.writeUInt32LE(RATE, 24)
header.writeUInt32LE(RATE * 2, 28) // octets / seconde
header.writeUInt16LE(2, 32) // octets / échantillon
header.writeUInt16LE(16, 34) // bits
header.write('data', 36)
header.writeUInt32LE(pcm.length, 40)

const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'whip.wav')
mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, Buffer.concat([header, pcm]))
console.log(`${file} : ${header.length + pcm.length} octets, ${SECONDS} s, ${RATE} Hz mono 16 bits`)
