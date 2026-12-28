/** Every noise in the game, made from scratch with the Web Audio API so there are no files to load or license. */

import { ref } from 'vue'

let context: AudioContext | null = null
let out: AudioNode | null = null
/** The big X has its own, quieter way out. */
let strikeOut: AudioNode | null = null

/** About one notch down from everything else. */
const STRIKE_LEVEL = 0.8

/** Browsers stay silent until somebody clicks the page. */
export const soundOn = ref(false)

export async function unlockSound() {
  context ??= new AudioContext()
  if (!out) {
    const limiter = context.createDynamicsCompressor()
    limiter.connect(context.destination)
    out = limiter

    // Turned down after its limiter, which would otherwise even a quieter X back up.
    const strikeLimiter = context.createDynamicsCompressor()
    const level = context.createGain()
    level.gain.value = STRIKE_LEVEL
    strikeLimiter.connect(level).connect(context.destination)
    strikeOut = strikeLimiter
  }
  await context.resume()
  soundOn.value = context.state === 'running'
}

interface Note {
  at?: number
  type?: OscillatorType
  from: number
  to?: number
  volume: number
  length: number
  /** Seconds at full volume before it fades. */
  hold?: number
  into?: AudioNode | null
}

function play({ at = 0, type = 'sine', from, to, volume, length, hold = 0, into = out }: Note) {
  if (!context || !into || context.state !== 'running') return
  const start = context.currentTime + at
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(from, start)
  if (to) oscillator.frequency.exponentialRampToValueAtTime(to, start + length)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.005)
  gain.gain.setValueAtTime(volume, start + 0.005 + hold)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  oscillator.connect(gain).connect(into)
  oscillator.start(start)
  oscillator.stop(start + length + 0.05)
}

/** A struck bell: the overtones aren't in tune with each other, and the high ones die first. */
function bell(note: number, at = 0, volume = 0.32) {
  const partials: [number, number, number][] = [[1, 1, 1.9], [2.01, 0.55, 1.3], [2.98, 0.4, 0.9], [4.17, 0.28, 0.55], [5.43, 0.18, 0.35]]
  for (const [ratio, loud, length] of partials) play({ at, from: note * ratio, volume: volume * loud, length })
}

export const sounds = {
  reveal() {
    bell(1318)
    bell(1760, 0.09, 0.22)
  },
  strike() {
    // A flat studio buzzer: two low notes slightly out of tune, so they growl, with the top end taken off.
    if (!context || !strikeOut) return
    const muffle = context.createBiquadFilter()
    muffle.type = 'lowpass'
    muffle.frequency.value = 3500
    muffle.connect(strikeOut)
    const voices: [OscillatorType, number, number][] = [['square', 110, 0.21], ['sawtooth', 113, 0.21], ['square', 220, 0.08]]
    for (const [type, from, volume] of voices) play({ type, from, volume, length: 0.8, hold: 0.755, into: muffle })
  },
  buzz() {
    play({ type: 'square', from: 440, volume: 0.2, length: 0.16, hold: 0.1 })
    play({ at: 0.17, type: 'square', from: 660, volume: 0.22, length: 0.42, hold: 0.28 })
  },
  tick() {
    play({ type: 'triangle', from: 523, volume: 0.4, length: 0.16 })
  },
  open() {
    play({ type: 'triangle', from: 1046, volume: 0.45, length: 0.5, hold: 0.15 })
  },
  teams() {
    play({ type: 'sawtooth', from: 110, to: 880, volume: 0.1, length: 0.5 })
    bell(660, 0.48, 0.26)
    bell(990, 0.48, 0.2)
  },
  award() {
    ;[523, 659, 784, 1046].forEach((note, index) => play({ at: index * 0.09, type: 'triangle', from: note, volume: 0.3, length: 0.5 }))
  },
  final() {
    // A drum roll that speeds up into one big hit.
    let at = 0
    for (let i = 0; i < 22; i++) {
      play({ at, type: 'triangle', from: 130, to: 62, volume: 0.12 + i * 0.014, length: 0.16 })
      at += 0.13 - i * 0.0036
    }
    play({ at, type: 'sine', from: 98, to: 38, volume: 0.6, length: 1.5, hold: 0.1 })
    for (const note of [262, 392, 523]) play({ at, type: 'sawtooth', from: note, volume: 0.11, length: 1.6, hold: 0.5 })
    bell(1046, at, 0.2)
  },
  winner() {
    const tune: [number, number][] = [[523, 0], [523, 0.16], [523, 0.32], [698, 0.48], [659, 0.8], [698, 0.96], [880, 1.12], [1046, 1.44]]
    for (const [note, at] of tune) {
      play({ at, type: 'triangle', from: note, volume: 0.34, length: 0.6, hold: 0.1 })
      play({ at, type: 'sawtooth', from: note / 2, volume: 0.08, length: 0.5, hold: 0.1 })
    }
    for (let i = 0; i < 6; i++) bell(1568 + i * 190, 1.6 + i * 0.1, 0.14)
  },
}
