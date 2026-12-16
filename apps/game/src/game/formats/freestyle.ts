/** Any words on the big screen. The host brings the rules, and the buzzer, bell and points do the rest. */

import { RuleError, TEXT_LIMIT, needText, tidy } from './format'
import type { BaseItem, Format } from './format'
import { keepPicture } from '../pictures'

export interface FreestyleItem extends BaseItem {
  format: 'freestyle'
  /** The id of a picture to go over the words. */
  picture?: string
}

export interface FreestyleState {
  text: string
}

export type FreestyleMove = { kind: 'text'; text: string }
export interface FreestyleView extends FreestyleState {
  picture: string | null
}

export const freestyle: Format<FreestyleItem, FreestyleState, FreestyleMove, FreestyleView> = {
  label: 'Freestyle',
  blurb: 'Puts up whatever you type. You make up the rules.',
  suits: 'all',
  instant: true,

  blank: () => ({ format: 'freestyle', text: '' }),

  clean(raw, base) {
    needText(base)
    return { ...base, format: 'freestyle', ...keepPicture(raw) }
  },

  start: (item) => ({ text: item.text }),

  move({ state }, move) {
    if (move.kind !== 'text') throw new RuleError("That button doesn't do anything in a freestyle round.")
    const text = tidy(move.text, TEXT_LIMIT)
    if (!text) throw new RuleError('Type something to put up.')
    state.text = text
    return []
  },

  view: ({ item, state }) => ({ text: state.text, picture: item.picture ?? null }),
}
