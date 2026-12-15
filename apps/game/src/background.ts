import wordmark from '@branding/the-companion/wordmark.svg?raw'

import { STYLES, backdropUrl } from './game/styles'
import type { StyleId } from './game/styles'

const WIDTH = 1920
const HEIGHT = 1080

function load(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("The picture didn't load."))
    image.src = url
  })
}

/** A team's video call background as a JPEG. The name and logo stay in the top corners, clear of whoever is sitting in front. */
export async function drawBackground(name: string, look: StyleId): Promise<Blob> {
  const style = STYLES[look]
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')!
  const font = (size: number) => `${style.weight} ${size}px "${style.font}"`
  await document.fonts.load(font(100))

  ctx.drawImage(await load(backdropUrl(look)), 0, 0, WIDTH, HEIGHT)

  const lines = (style.upper ? name.toUpperCase() : name).split(' ')
  ctx.font = font(100)
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width))
  const size = Math.min(170, (620 / widest) * 100, 300 / (lines.length * style.stretch * 1.12))
  ctx.font = font(size)
  ctx.fillStyle = style.ink
  ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = style.glow
  lines.forEach((line, row) => {
    ctx.save()
    ctx.translate(130, 90 + size * style.stretch * (0.85 + row * 1.12))
    ctx.transform(1, 0, Math.tan((style.slant * Math.PI) / 180), style.stretch, 0, 0)
    // Twice, so the glow is strong enough to survive video compression.
    for (const blur of [style.glowSize, style.glowSize * 0.5]) {
      ctx.shadowBlur = size * blur
      if (look === 'telepathy') {
        let x = 0
        ;[...line].forEach((letter, index) => {
          ctx.fillText(letter, x, Math.sin(index * 1.1) * size * 0.06)
          x += ctx.measureText(letter).width
        })
      } else ctx.fillText(line, 0, 0)
    }
    ctx.restore()
  })

  const white = wordmark.replace('currentColor', '#fafafa').replace('<svg ', '<svg width="1478" height="388" ')
  const logo = await load(`data:image/svg+xml,${encodeURIComponent(white)}`)
  ctx.shadowColor = 'rgb(0 0 0 / 0.45)'
  ctx.shadowBlur = 24
  ctx.drawImage(logo, WIDTH - 130 - 400, 96, 400, (400 * 388) / 1478)

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture didn't save."))), 'image/jpeg', 0.93),
  )
}
