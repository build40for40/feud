/** Face-off, board, three strikes, steal. */

import { RuleError, cleanEntries, needText } from './format'
import type { BaseItem, Entry, Format } from './format'

export interface FeudItem extends BaseItem {
  format: 'feud'
  entries: Entry[]
}

export interface FeudState {
  /** faceoff: nobody has the board yet. steal: the others get one go. over: the points have been given out. */
  stage: 'faceoff' | 'play' | 'steal' | 'over'
  revealed: number[]
  bank: number
  strikes: number
  winner: string | null
}

export type FeudMove =
  | { kind: 'play'; teamId: string }
  | { kind: 'reveal'; index: number }
  | { kind: 'strike' }
  | { kind: 'award'; teamId: string | null }

export interface FeudView extends Omit<FeudState, 'revealed'> {
  board: (Entry | null)[]
}

export const ROUND_POINTS = 100
export const MAX_STRIKES = 3

export const total = (entries: Pick<Entry, 'value'>[]) => entries.reduce((sum, entry) => sum + entry.value, 0)

/** Biggest first, the way the board shows them. Ties keep the order they came in. */
export const rank = (entries: Entry[]) => [...entries].sort((a, b) => b.value - a.value)

/** Scales the points so they come to exactly 100, handing the rounding leftovers to whoever lost the most. */
export function scale(entries: Entry[]): Entry[] {
  const sum = total(entries)
  if (sum <= 0) return entries
  const exact = entries.map((entry) => (entry.value * ROUND_POINTS) / sum)
  const points = exact.map(Math.floor)
  const left = ROUND_POINTS - points.reduce((a, b) => a + b, 0)
  exact
    .map((value, index) => ({ index, lost: value - Math.floor(value) }))
    .sort((a, b) => b.lost - a.lost || a.index - b.index)
    .slice(0, left)
    .forEach(({ index }) => points[index]!++)
  return entries.map((entry, index) => ({ text: entry.text, value: points[index]! }))
}

/** Leaves points that already add up alone, and scales anything else. */
export const fit = (entries: Entry[]) =>
  total(entries) === ROUND_POINTS && entries.every((entry) => Number.isInteger(entry.value))
    ? entries.map(({ text, value }) => ({ text, value }))
    : scale(entries)

export const feud: Format<FeudItem, FeudState, FeudMove, FeudView> = {
  label: 'Feud',
  blurb: 'Buzz, guess the board, three strikes, steal. Worth 100.',
  suits: 'pair',
  buzzerShows: true,

  blank: () => ({ format: 'feud', text: '', entries: [] }),

  clean(raw, base) {
    needText(base)
    const entries = cleanEntries(raw.entries, base.text).map(({ text, value }) => ({ text, value }))
    for (const { text, value } of entries) {
      if (!Number.isInteger(value) || value < 0) throw new RuleError(`"${text}" needs a whole number of points.`)
    }
    if (total(entries) !== ROUND_POINTS) throw new RuleError(`"${base.text}" adds up to ${total(entries)}, not ${ROUND_POINTS}.`)
    return { ...base, format: 'feud', entries: rank(entries) }
  },

  start: () => ({ stage: 'faceoff', revealed: [], bank: 0, strikes: 0, winner: null }),

  move({ item, state, teams, setControl, addScore }, move) {
    switch (move.kind) {
      case 'play':
        if (!teams.includes(move.teamId)) throw new RuleError("That team isn't in this round.")
        setControl(move.teamId)
        state.stage = 'play'
        state.strikes = 0
        return []
      case 'reveal': {
        const entry = item.entries[move.index]
        if (!entry) throw new RuleError("That answer isn't on the board.")
        if (state.revealed.includes(move.index)) throw new RuleError("That one's already up.")
        state.revealed.push(move.index)
        // Once the points are given out, the rest of the board is only for show.
        if (state.stage !== 'over') state.bank += entry.value
        return [{ kind: 'reveal' }]
      }
      case 'strike':
        // Only the team playing the board collects strikes. Any other miss is one big X.
        if (state.stage !== 'play') return [{ kind: 'strike', count: 1 }]
        state.strikes = Math.min(MAX_STRIKES, state.strikes + 1)
        if (state.strikes === MAX_STRIKES && teams.length > 1) state.stage = 'steal'
        return [{ kind: 'strike', count: state.strikes }]
      case 'award':
        if (state.stage === 'over') throw new RuleError('Those points are already given. Undo, or use Points.')
        if (move.teamId !== null) {
          if (!teams.includes(move.teamId)) throw new RuleError("That team isn't in this round.")
          addScore(move.teamId, state.bank)
        }
        state.winner = move.teamId
        state.stage = 'over'
        return move.teamId === null ? [] : [{ kind: 'award' }]
      default:
        throw new RuleError("That button doesn't do anything in a Feud round.")
    }
  },

  view({ item, state: { revealed, ...rest } }) {
    return { ...rest, board: item.entries.map((entry, index) => (revealed.includes(index) ? entry : null)) }
  },

  lead({ state, teams, control }) {
    if (state.stage === 'over') return state.winner
    if (state.stage === 'steal' && teams.length === 2) return teams.find((id) => id !== control) ?? null
    return control
  },
}
