/** Names up, numbers hidden. Pick the lowest and it's the trap. With the trap off it's the climb. */

import { RuleError, cleanEntries, needText } from './format'
import type { BaseItem, Entry, Format } from './format'
import { isPictureId } from '../pictures'

export interface DangerEntry extends Entry {
  /** The id of a picture the room is keeping. */
  picture?: string
}

export interface DangerItem extends BaseItem {
  format: 'danger'
  entries: DangerEntry[]
  /** False for the climb, where the lowest is a good first pick and shouldn't get an X. */
  trap: boolean
  /** False once the host has put the names in their own order. Missing means mix them up. */
  shuffle?: boolean
}

export interface DangerState {
  /** The entries in the order they're shown. Mixed up unless the host chose it, so a sorted sheet doesn't give the game away. */
  order: number[]
  revealed: number[]
  trap: boolean
  /** Somebody found it. */
  sprung: boolean
}

export type DangerMove = { kind: 'reveal'; index: number } | { kind: 'rest' } | { kind: 'trap'; on: boolean }

export interface DangerView {
  board: { text: string; picture: string | null; number: Entry | null; trap: boolean }[]
  sprung: boolean
}

const withPictures = (entries: Entry[], raw: unknown): DangerEntry[] =>
  entries.map((entry, index) => {
    const { picture } = (raw as DangerEntry[])[index]!
    return isPictureId(picture) ? { ...entry, picture } : entry
  })

const lowest = (entries: Entry[]) => Math.min(...entries.map((entry) => entry.value))

export const danger: Format<DangerItem, DangerState, DangerMove, DangerView> = {
  label: 'Danger board',
  blurb: 'Teams pick a name, you tap it to show the number. The lowest is the trap.',
  suits: 'all',

  blank: () => ({ format: 'danger', text: '', entries: [], trap: true }),

  clean(raw, base) {
    needText(base)
    return { ...base, format: 'danger', entries: withPictures(cleanEntries(raw.entries, base.text), raw.entries), trap: raw.trap !== false, shuffle: raw.shuffle !== false }
  },

  start(item, random) {
    const order = item.entries.map((_, index) => index)
    for (let i = item.shuffle === false ? 0 : order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[order[i], order[j]] = [order[j]!, order[i]!]
    }
    return { order, revealed: [], trap: item.trap, sprung: false }
  },

  // `index` is always the entry's own place in the item, not where it landed on the board.
  move({ item, state }, move) {
    switch (move.kind) {
      case 'reveal': {
        const entry = item.entries[move.index]
        if (!entry) throw new RuleError("That isn't on the board.")
        if (state.revealed.includes(move.index)) throw new RuleError("That one's already up.")
        state.revealed.push(move.index)
        if (state.trap && !state.sprung && entry.value === lowest(item.entries)) {
          state.sprung = true
          return [{ kind: 'strike', count: 1 }]
        }
        return [{ kind: 'reveal' }]
      }
      case 'rest':
        state.revealed = item.entries.map((_, index) => index)
        return [{ kind: 'reveal' }]
      case 'trap':
        state.trap = move.on === true
        if (!state.trap) state.sprung = false
        return []
      default:
        throw new RuleError("That button doesn't do anything on a danger board.")
    }
  },

  view({ item, state }) {
    return {
      sprung: state.sprung,
      board: state.order.map((index) => {
        const entry = item.entries[index]!
        const up = state.revealed.includes(index)
        return { text: entry.text, picture: entry.picture ?? null, number: up ? entry : null, trap: up && state.trap && entry.value === lowest(item.entries) }
      }),
    }
  },
}
