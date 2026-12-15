/** What travels between the pages and the room. */

import { contextOf } from './engine'
import type { Action, Buzzer, Effect, Game, Item, Played, Player, Scene, Team } from './engine'
import { FORMATS, nameOf } from './formats'
import type { FormatId, FormatState, FormatView, RoundItem } from './formats'

/** Goes up when an open page could no longer understand the room, so it knows to reload. */
export const PROTOCOL = 2

export type Role = 'screen' | 'host' | 'player'

export type ToRoom =
  | { t: 'hello'; role: Role; key?: string }
  | { t: 'ping'; c: number }
  | { t: 'join'; name: string }
  | { t: 'buzz'; id: string; ms: number }
  | { t: 'guess'; roundId: string; value: number }
  | { t: 'do'; action: Action }

export type FromRoom =
  | { t: 'view'; view: View }
  | { t: 'pong'; c: number; s: number }
  | { t: 'fx'; effects: Effect[] }
  | { t: 'error'; message: string }
  | { t: 'gone'; message: string }

export interface PlayerView extends Player {
  online: boolean
}

export interface RoundView {
  id: string
  number: number
  format: FormatId
  label: string
  teams: string[]
  control: string | null
  /** The team the stage lights up for. */
  lead: string | null
  /** Null while only the host can see it. Otherwise pages keep it hidden until this moment. */
  showAt: number | null
  question: string | null
  /** The format's own public picture. Null until it's shown. */
  data: FormatView | null
}

export type BuzzerView = Omit<Buzzer, 'settleAt'>

export interface HostView {
  items: Item[]
  history: Played[]
  canUndo: boolean
  round: { item: RoundItem; state: FormatState; guesses: Record<string, number> } | null
}

export interface View {
  v: number
  code: string
  scene: Scene
  finalText: string
  teams: Team[]
  players: PlayerView[]
  round: RoundView | null
  buzzer: BuzzerView | null
  /** The player this page belongs to. */
  me: string | null
  /** This player's own secret guess. Nobody else's page gets it. */
  myGuess: number | null
  /** Only ever sent to somebody with the host key. */
  host: HostView | null
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

export function roomCode(random: () => number = Math.random): string {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('')
}

export function isRoomCode(code: string): boolean {
  return /^[A-HJ-NP-Z]{4}$/.test(code)
}

/** What one page is allowed to see. Answers, numbers and guesses still under wraps go to the host and nobody else. */
export function viewFor(game: Game, role: Role, me: string | null, online: Set<string>): View {
  const { round, buzzer } = game
  const isHost = role === 'host'
  const format = round && FORMATS[round.item.format]
  const context = round && contextOf(game, round)
  const shown = !!round && round.showAt !== null
  return {
    v: PROTOCOL,
    code: game.code,
    scene: game.scene,
    finalText: game.finalText,
    teams: game.teams,
    players: game.players.map((player) => ({ ...player, online: online.has(player.id) })),
    me,
    myGuess: me && round ? (game.guesses[round.id]?.[me] ?? null) : null,
    round: round &&
      format &&
      context && {
        id: round.id,
        number: game.history.filter((past) => past.format !== 'final').length,
        format: round.item.format,
        label: nameOf(round.item),
        teams: round.teams,
        control: round.control,
        lead: format.lead ? format.lead(context) : round.control,
        showAt: round.showAt,
        question: shown ? round.item.text : null,
        data: shown ? format.view(context) : null,
      },
    buzzer:
      buzzer && (buzzer.up || isHost)
        ? {
            id: buzzer.id,
            contestants: buzzer.contestants,
            openAt: buzzer.openAt,
            settled: buzzer.settled,
            up: buzzer.up,
            buzzes: buzzer.settled ? buzzer.buzzes : [],
          }
        : null,
    host: isHost
      ? {
          items: game.items,
          history: game.history,
          canUndo: game.undo.length > 0,
          round: round && { item: round.item, state: round.state, guesses: game.guesses[round.id] ?? {} },
        }
      : null,
  }
}
