/** What travels between the pages and the room. */

import type { Action, Buzz, Effect, Game, Player, Played, Scene, Stage, Team } from './engine'
import { questionOf } from './engine'
import type { Answer, Question } from './questions'

export type Role = 'screen' | 'host' | 'player'

export type ToRoom =
  | { t: 'hello'; role: Role; key?: string }
  | { t: 'ping'; c: number }
  | { t: 'join'; name: string }
  | { t: 'buzz'; id: string; ms: number }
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
  number: number
  teams: string[]
  stage: Stage
  /** Null until the buzzers are armed. Pages keep it hidden until `openAt`. */
  question: string | null
  board: (Answer | null)[]
  bank: number
  strikes: number
  control: string | null
  winner: string | null
  faceoff: { id: string; contestants: string[]; openAt: number; settled: boolean; buzzes: Buzz[] } | null
}

export interface HostView {
  questions: Question[]
  /** The whole board, answers and all. */
  answers: Answer[]
  questionText: string | null
  history: Played[]
  canUndo: boolean
}

export interface View {
  code: string
  scene: Scene
  teams: Team[]
  players: PlayerView[]
  round: RoundView | null
  /** The player this page belongs to. */
  me: string | null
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

/** What one page is allowed to see. Answers nobody has revealed go to the host and nobody else. */
export function viewFor(game: Game, role: Role, me: string | null, online: Set<string>): View {
  const { round } = game
  const question = round ? questionOf(game, round) : null
  const isHost = role === 'host'
  return {
    code: game.code,
    scene: game.scene,
    teams: game.teams,
    players: game.players.map((player) => ({ ...player, online: online.has(player.id) })),
    me,
    round:
      round && question
        ? {
            number: game.history.length + (round.stage === 'over' ? 0 : 1),
            teams: round.teams,
            stage: round.stage,
            question: round.stage === 'ready' ? null : question.text,
            board: question.answers.map((answer, index) => (round.revealed.includes(index) ? answer : null)),
            bank: round.bank,
            strikes: round.strikes,
            control: round.control,
            winner: round.winner,
            faceoff: round.faceoff && {
              id: round.faceoff.id,
              contestants: round.faceoff.contestants,
              openAt: round.faceoff.openAt,
              settled: round.faceoff.settled,
              buzzes: round.faceoff.settled ? round.faceoff.buzzes : [],
            },
          }
        : null,
    host: isHost
      ? {
          questions: game.questions,
          answers: question?.answers ?? [],
          questionText: question?.text ?? null,
          history: game.history,
          canUndo: game.undo.length > 0,
        }
      : null,
  }
}
