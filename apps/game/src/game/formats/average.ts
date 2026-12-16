/** Everyone guesses a number in secret. The team whose average lands closest wins. */

import type { Amount } from '../numbers'
import { RuleError, cleanAmount, needText } from './format'
import type { BaseItem, Format } from './format'
import { keepPicture } from '../pictures'

export interface AverageItem extends BaseItem {
  format: 'average'
  answer: Amount
  /** The id of a picture to go with the question. */
  picture?: string
}

export interface AverageState {
  /** Guessing has stopped and the averages are up. */
  averages: boolean
  answer: boolean
}

export type AverageMove = { kind: 'averages' } | { kind: 'answer' } | { kind: 'reopen' }

export interface TeamAverage {
  teamId: string
  average: number | null
  count: number
  closest: boolean
}

export interface AverageView {
  open: boolean
  /** Who has sent a guess. Never what they guessed. */
  guessed: string[]
  teams: TeamAverage[] | null
  answer: Amount | null
  picture: string | null
}

export function averages(teams: string[], players: { id: string; teamId: string }[], guesses: Record<string, number>, answer: number | null): TeamAverage[] {
  const rows = teams.map((teamId) => {
    const numbers = players.filter((player) => player.teamId === teamId && player.id in guesses).map((player) => guesses[player.id]!)
    return { teamId, count: numbers.length, average: numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : null }
  })
  const gaps = rows.map((row) => (answer === null || row.average === null ? Infinity : Math.abs(row.average - answer)))
  const best = Math.min(...gaps)
  return rows.map((row, index) => ({ ...row, closest: best !== Infinity && gaps[index] === best }))
}

export const average: Format<AverageItem, AverageState, AverageMove, AverageView> = {
  label: 'Team average',
  blurb: 'Everyone guesses a number in secret. The closest team average wins.',
  suits: 'all',

  blank: () => ({ format: 'average', text: '', answer: { value: 0 } }),

  clean(raw, base) {
    needText(base)
    return { ...base, format: 'average', answer: cleanAmount(raw.answer, base.text), ...keepPicture(raw) }
  },

  start: () => ({ averages: false, answer: false }),
  takesGuesses: (state) => !state.averages && !state.answer,

  move({ state }, move) {
    switch (move.kind) {
      case 'averages':
        state.averages = true
        return [{ kind: 'reveal' }]
      case 'answer':
        state.averages = true
        state.answer = true
        return [{ kind: 'award' }]
      case 'reopen':
        state.averages = false
        state.answer = false
        return []
      default:
        throw new RuleError("That button doesn't do anything in a team average round.")
    }
  },

  view({ item, state, teams, players, guesses }) {
    return {
      open: !state.averages && !state.answer,
      guessed: players.filter((player) => player.id in guesses).map((player) => player.id),
      teams: state.averages ? averages(teams, players, guesses, state.answer ? item.answer.value : null) : null,
      answer: state.answer ? item.answer : null,
      picture: item.picture ?? null,
    }
  },
}
