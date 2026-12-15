/** Reading and writing the numbers people put in a spreadsheet: 880, 1,234.5, £2.9bn, 327 episodes. */

const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 }

export const SHOWN_LIMIT = 20
export const BIGGEST = 1e15

export interface Amount {
  value: number
  /** How it was written, when that says more than the digits do. */
  shown?: string
}

export function readNumber(text: unknown): Amount | null {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  const match = /^([£$€]?) ?([-−]?) ?[£$€]?(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)? ?(?:(k|thousand|m|mn|million|b|bn|billion)(?![a-z]))?(.*)$/i.exec(clean)
  if (!match || (!match[3] && !match[4])) return null
  const [, , minus, whole = '0', part = '', scale, rest = ''] = match
  // A few words after the number are fine. A second number isn't, unless it's a score out of something.
  if (!/^(?:[a-z%+ .]*|\/ ?\d+)$/i.test(rest.trim())) return null
  const size = Number(whole.replace(/,/g, '') + part) * (scale ? SCALE[scale.toLowerCase()]! : 1)
  const value = Number((minus ? -size : size).toPrecision(15))
  if (!Number.isFinite(value) || Math.abs(value) > BIGGEST) return null
  return /^[-\d.,]+$/.test(clean) || clean.length > SHOWN_LIMIT ? { value } : { value, shown: clean }
}

export function showNumber({ value, shown }: Amount): string {
  return shown ?? value.toLocaleString('en-GB', { maximumFractionDigits: 6 })
}

/** An average, with only as many decimals as are worth reading out. */
export function showAverage(value: number): string {
  const size = Math.abs(value)
  return value.toLocaleString('en-GB', { maximumFractionDigits: size < 100 ? 2 : size < 1000 ? 1 : 0 })
}
