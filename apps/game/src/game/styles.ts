/**
 * The team looks. Each backdrop is one SVG, used as a CSS background on every page and drawn
 * into the Google Meet backgrounds, so the two always match.
 */

export type StyleId =
  | 'flight'
  | 'invisibility'
  | 'strength'
  | 'intelligence'
  | 'time'
  | 'telepathy'
  | 'shapeshifting'
  | 'teleportation'

export interface TeamStyle {
  /** The name a new team with this look starts with. */
  name: string
  font: string
  weight: number
  /** Degrees of slant. */
  slant: number
  /** How much taller than normal the letters are. */
  stretch: number
  upper: boolean
  ink: string
  /** Shadow or glow behind the letters. */
  glow: string
  glowSize: number
  /** One flat colour for small things, dark enough for white text. */
  solid: string
  backdrop: string
}

const svg = (defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`

const linear = (id: string, angle: number, ...stops: [number, string][]) =>
  `<linearGradient id="${id}" gradientTransform="rotate(${angle} .5 .5)">${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient>`

const radial = (id: string, color: string, middle = 0) =>
  `<radialGradient id="${id}"><stop offset="${middle}" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`

const range = (count: number) => Array.from({ length: count }, (_, index) => index)
const full = (fill: string) => `<rect width="1920" height="1080" fill="url(#${fill})"/>`

const rays = range(18)
  .map((i) => {
    const [a, b] = [(i * 20 * Math.PI) / 180, ((i * 20 + 10) * Math.PI) / 180]
    const point = (angle: number) => `${(960 + 1500 * Math.cos(angle)).toFixed(0)} ${(1180 + 1500 * Math.sin(angle)).toFixed(0)}`
    return `<path d="M960 1180L${point(a)}L${point(b)}Z"/>`
  })
  .join('')

const wave = (y: number, height: number) =>
  `M-100 ${y}${range(6)
    .map((i) => `q185 ${i % 2 ? height : -height} 370 0`)
    .join('')}`

export const STYLES: Record<StyleId, TeamStyle> = {
  flight: {
    name: 'Flight',
    font: 'Krona One',
    weight: 400,
    slant: -12,
    stretch: 1,
    upper: false,
    ink: '#ffffff',
    glow: '#0b3d78',
    glowSize: 0.14,
    solid: '#0f62a8',
    backdrop: svg(
      linear('a', 90, [0, '#1277d4'], [0.42, '#58b4ec'], [0.68, '#ffb457'], [1, '#f2542d']) + radial('s', '#fff3c4', 0.18),
      `${full('a')}<circle cx="1420" cy="830" r="420" fill="url(#s)"/><g fill="#fff" opacity=".28"><path d="M-40 560L980 486L-40 600Z"/><path d="M300 720L1960 600L300 752Z"/><path d="M-40 880L1240 800L-40 906Z"/></g>`,
    ),
  },
  invisibility: {
    name: 'Invisibility',
    font: 'Poiret One',
    weight: 400,
    slant: 0,
    stretch: 1,
    upper: false,
    ink: '#f6fffd',
    glow: '#7dfff0',
    glowSize: 0.3,
    solid: '#5a2fa8',
    backdrop: svg(
      linear('a', 30, [0, '#2a0f63'], [0.5, '#6132b8'], [1, '#0a7f86']) + radial('b', '#35e6d2') + radial('c', '#b57bff'),
      `${full('a')}<circle cx="1500" cy="760" r="760" fill="url(#b)" opacity=".6"/><circle cx="380" cy="220" r="640" fill="url(#c)" opacity=".55"/><g fill="none" stroke="#fff" opacity=".16" stroke-width="3">${range(7).map((i) => `<ellipse cx="960" cy="640" rx="${260 + i * 150}" ry="${150 + i * 90}" stroke-dasharray="${30 + i * 18} ${18 + i * 14}"/>`).join('')}</g>`,
    ),
  },
  strength: {
    name: 'Strength',
    font: 'Bowlby One',
    weight: 400,
    slant: 0,
    stretch: 1,
    upper: true,
    ink: '#ffe08a',
    glow: '#4d0508',
    glowSize: 0.1,
    solid: '#b3141b',
    backdrop: svg(
      linear('a', 90, [0, '#8f0d16'], [0.6, '#d8202a'], [1, '#ff8a1f']) + radial('b', '#ffd34d', 0.1),
      `${full('a')}<g fill="#ffbf3a" opacity=".2">${rays}</g><circle cx="960" cy="1180" r="620" fill="url(#b)" opacity=".8"/>`,
    ),
  },
  intelligence: {
    name: 'Super Intelligence',
    font: 'Oxanium',
    weight: 800,
    slant: 0,
    stretch: 1,
    upper: false,
    ink: '#ffffff',
    glow: '#0025b8',
    glowSize: 0.16,
    solid: '#1440d8',
    backdrop: svg(
      linear('a', 60, [0, '#0626c9'], [0.55, '#1f6bff'], [1, '#8fe0ff']),
      `${full('a')}<g fill="none" stroke="#fff" stroke-width="5" opacity=".32" stroke-linejoin="round">${range(9)
        .map((i) => {
          const y = 70 + i * 118
          const turn = 300 + ((i * 397) % 1000)
          return `<path d="M-20 ${y}H${turn}L${turn + 60} ${y + 60}H${turn + 420}"/><circle cx="${turn + 436}" cy="${y + 60}" r="14"/>`
        })
        .join('')}</g>`,
    ),
  },
  time: {
    name: 'Time Travel',
    font: 'Limelight',
    weight: 400,
    slant: 0,
    stretch: 1.3,
    upper: false,
    ink: '#ffd9b0',
    glow: '#1c0636',
    glowSize: 0.14,
    solid: '#6a2c86',
    backdrop: svg(
      linear('a', 45, [0, '#2a0b4d'], [0.55, '#5d2382'], [1, '#c8692f']) + radial('b', '#ffb36b', 0.05),
      `${full('a')}<circle cx="1300" cy="640" r="520" fill="url(#b)" opacity=".75"/><g fill="none" stroke="#ffc48a" opacity=".4">${range(11).map((i) => `<circle cx="${1300 - i * 26}" cy="${640 - i * 10}" r="${60 + i * 105}" stroke-width="${22 - i * 1.6}" stroke-dasharray="${40 + i * 34} ${12 + i * 5}"/>`).join('')}</g>`,
    ),
  },
  telepathy: {
    name: 'Telepathy',
    font: 'Shrikhand',
    weight: 400,
    slant: 0,
    stretch: 1,
    upper: false,
    ink: '#fff0f8',
    glow: '#4a0a6b',
    glowSize: 0.14,
    solid: '#b81e7c',
    backdrop: svg(
      linear('a', 70, [0, '#ff4fa3'], [0.5, '#d42a9a'], [1, '#3b1fa3']),
      `${full('a')}<g fill="none" stroke="#ffd0ec" stroke-width="16" opacity=".26">${range(9).map((i) => `<path d="${wave(120 + i * 118, 60 + i * 22)}"/>`).join('')}</g>`,
    ),
  },
  shapeshifting: {
    name: 'Shapeshifting',
    font: 'Rubik Wet Paint',
    weight: 400,
    slant: 0,
    stretch: 1,
    upper: false,
    ink: '#f2ffd6',
    glow: '#0b3313',
    glowSize: 0.14,
    solid: '#1f7a34',
    backdrop: svg(
      linear('a', 80, [0, '#0c5b3a'], [0.6, '#35a83a'], [1, '#b8e62e']),
      `${full('a')}<g fill="#c9ff4a" opacity=".3"><path d="M1180 420C1400 250 1800 330 1830 600S1560 1010 1300 930S960 590 1180 420Z"/><path d="M120 640C300 520 560 640 540 830S260 1110 90 980S-30 740 120 640Z"/><circle cx="820" cy="860" r="90"/><circle cx="980" cy="1010" r="46"/><circle cx="1010" cy="250" r="64"/></g>`,
    ),
  },
  teleportation: {
    name: 'Teleportation',
    font: 'Monoton',
    weight: 400,
    slant: 0,
    stretch: 1,
    upper: false,
    ink: '#eaffff',
    glow: '#00e5ff',
    glowSize: 0.22,
    solid: '#0b6b7a',
    backdrop: svg(
      linear('a', 90, [0, '#04222e'], [0.6, '#075a6b'], [1, '#12b5b0']) + radial('b', '#7ffcff', 0.02),
      `${full('a')}<ellipse cx="960" cy="1000" rx="900" ry="300" fill="url(#b)" opacity=".7"/><g fill="#9ffcff" opacity=".34">${range(34)
        .map((i) => {
          const height = 120 + ((i * 271) % 520)
          return `<rect x="${110 + i * 50}" y="${980 - height - ((i * 83) % 160)}" width="${6 + (i % 4) * 5}" height="${height}" rx="6"/>`
        })
        .join('')}</g>`,
    ),
  },
}

export const STYLE_IDS = Object.keys(STYLES) as StyleId[]

/** A backdrop as something CSS `background-image` and an `<img>` can both load. */
export function backdropUrl(id: StyleId): string {
  return `data:image/svg+xml,${encodeURIComponent(STYLES[id].backdrop)}`
}
