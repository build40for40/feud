/**
 * What a round format has to provide. To add one: write a module like the ones beside this file, list it in
 * `index.ts`, then give it a big screen and a remote in `src/formats/`. Nothing else needs to know about it.
 */

import { readNumber } from '../numbers'
import type { Amount } from '../numbers'

export class RuleError extends Error {}

/** Something worth a noise on the big screen. */
export type Effect =
  | { kind: 'reveal' }
  | { kind: 'strike'; count: number }
  | { kind: 'buzz' }
  | { kind: 'award' }
  | { kind: 'teams' }
  | { kind: 'final' }
  | { kind: 'winner' }

/** One line of a board. */
export interface Entry extends Amount {
  text: string
}

export interface BaseItem {
  id: string
  text: string
}

export interface Context<Item, State> {
  item: Item
  state: State
  teams: string[]
  /** The team that's up. Any format can use it, and the host can always change it. */
  control: string | null
  setControl(teamId: string | null): void
  addScore(teamId: string, points: number): void
  /** Everyone playing this round, by team. */
  players: { id: string; teamId: string }[]
  /** Secret numbers typed on phones, by player. */
  guesses: Record<string, number>
}

export interface Format<Item, State, Move, View> {
  label: string
  /** One line for the host about how it goes. */
  blurb: string
  /** A new item for the host to fill in. */
  blank(): Omit<Item, 'id'>
  /** Checks what the host typed or pasted. Throws a RuleError that says what to fix. */
  clean(raw: Record<string, unknown>, base: BaseItem): Item
  start(item: Item, random: () => number): State
  move(context: Context<Item, State>, move: Move): Effect[]
  /** What the big screen and the phones may see once the host shows the round. Nothing secret goes in here. */
  view(context: Context<Item, State>): View
  /** Shown from the start, with no team splash first. */
  instant?: boolean
  /** The question appears at the moment the buzzers open. */
  buzzerShows?: boolean
  /** Who the stage should light up for, when it isn't whoever is in control. */
  lead?(context: Context<Item, State>): string | null
  /** True while phones may send a guess. */
  takesGuesses?(state: State): boolean
  /** How many teams it suits: a pair, or everybody. */
  suits: 'pair' | 'all'
}

export const MAX_ENTRIES = 10
export const TEXT_LIMIT = 200
export const ENTRY_LIMIT = 60

export const tidy = (text: unknown, limit: number) =>
  (typeof text === 'string' ? text : '').replace(/\s+/g, ' ').trim().slice(0, limit).trim()

export function cleanAmount(raw: unknown, name: string): Amount {
  const { value, shown } = (raw ?? {}) as Partial<Amount>
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e15) throw new RuleError(`"${name}" needs a number.`)
  // Only keep the written version if it really says the same thing.
  return typeof shown === 'string' && readNumber(shown)?.value === value ? { value, shown: shown.slice(0, 20) } : { value }
}

export function cleanEntries(raw: unknown, title: string): Entry[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_ENTRIES) {
    throw new RuleError(`"${title}" needs between 1 and ${MAX_ENTRIES} answers.`)
  }
  return raw.map((entry: unknown) => {
    const text = tidy((entry as Entry | null)?.text, ENTRY_LIMIT)
    if (!text) throw new RuleError(`"${title}" has an answer with no words.`)
    return { text, ...cleanAmount(entry, text) }
  })
}

export function needText(base: BaseItem) {
  if (!base.text) throw new RuleError('Every round needs a question or a title.')
}
