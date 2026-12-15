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
  /** Every answer given in the face-off, in order. Null is a miss. Missing from rounds saved before this was kept. */
  tries?: (number | null)[]
  /** How the steal went, once they've had their guess. */
  steal?: 'hit' | 'miss'
}

export type FeudMove =
  | { kind: 'play'; teamId: string }
  | { kind: 'reveal'; index: number }
  /** Without a count it's whatever comes next. */
  | { kind: 'strike'; count?: number }
  | { kind: 'award'; teamId: string | null }

export interface FeudView extends Omit<FeudState, 'revealed' | 'tries' | 'steal'> {
  board: (Entry | null)[]
}

export const MAX_STRIKES = 3

export const total = (entries: Pick<Entry, 'value'>[]) => entries.reduce((sum, entry) => sum + entry.value, 0)

/** Biggest first, the way the board shows them. Ties keep the order they came in. */
export const rank = (entries: Entry[]) => [...entries].sort((a, b) => b.value - a.value)

export const feud: Format<FeudItem, FeudState, FeudMove, FeudView> = {
  label: 'Feud',
  blurb: 'Buzz, guess the board, three strikes, steal.',
  suits: 'pair',
  buzzerShows: true,

  blank: () => ({ format: 'feud', text: '', entries: [] }),

  clean(raw, base) {
    needText(base)
    const entries = cleanEntries(raw.entries, base.text).map(({ text, value }) => ({ text, value }))
    for (const { text, value } of entries) {
      if (!Number.isInteger(value) || value < 0) throw new RuleError(`"${text}" needs a whole number of points.`)
    }
    return { ...base, format: 'feud', entries: rank(entries) }
  },

  start: () => ({ stage: 'faceoff', revealed: [], bank: 0, strikes: 0, winner: null, tries: [] }),

  move({ item, state, teams, setControl, addScore }, move) {
    switch (move.kind) {
      case 'play':
        if (!teams.includes(move.teamId)) throw new RuleError("That team isn't in this round.")
        setControl(move.teamId)
        state.stage = 'play'
        state.strikes = 0
        delete state.steal
        return []
      case 'reveal': {
        const entry = item.entries[move.index]
        if (!entry) throw new RuleError("That answer isn't on the board.")
        if (state.revealed.includes(move.index)) throw new RuleError("That one's already up.")
        state.revealed.push(move.index)
        if (state.stage === 'faceoff') (state.tries ??= []).push(move.index)
        if (state.stage === 'steal') state.steal ??= 'hit'
        // Once the points are given out, the rest of the board is only for show.
        if (state.stage !== 'over') state.bank += entry.value
        return [{ kind: 'reveal' }]
      }
      case 'strike':
        // Only the team playing the board collects strikes. Any other miss is one big X.
        if (state.stage === 'faceoff') (state.tries ??= []).push(null)
        if (state.stage === 'steal') state.steal ??= 'miss'
        if (state.stage !== 'play') return [{ kind: 'strike', count: 1 }]
        if (move.count !== undefined && ![1, 2, 3].includes(move.count)) throw new RuleError("That's not a number of strikes.")
        state.strikes = move.count ?? Math.min(MAX_STRIKES, state.strikes + 1)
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

  view({ item, state: { stage, revealed, bank, strikes, winner } }) {
    return { stage, bank, strikes, winner, board: item.entries.map((entry, index) => (revealed.includes(index) ? entry : null)) }
  },

  lead({ state, teams, control }) {
    if (state.stage === 'over') return state.winner
    if (state.stage === 'steal' && teams.length === 2) return teams.find((id) => id !== control) ?? null
    return control
  },
}
