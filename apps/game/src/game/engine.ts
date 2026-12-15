/** The rules of the game as pure functions, shared by the room Worker, the pages and the tests. */

import { ANSWER_LIMIT, MAX_ANSWERS, MAX_QUESTIONS, QUESTION_LIMIT, ROUND_POINTS, rank, total } from './questions'
import type { Answer, Question } from './questions'
import { STYLE_IDS, STYLES } from './styles'
import type { StyleId } from './styles'

export interface Team {
  id: string
  name: string
  style: StyleId
  score: number
}

export interface Player {
  id: string
  name: string
  teamId: string | null
  /** How many face-offs they have been in, so the next one can go to somebody else. */
  turns: number
}

export interface Buzz {
  playerId: string
  /** Milliseconds from their own buzzer unlocking to their tap. */
  ms: number
}

export interface Faceoff {
  id: string
  contestants: string[]
  /** Server time when every buzzer unlocks and the question appears. */
  openAt: number
  /** Fastest first. */
  buzzes: Buzz[]
  /** When the order becomes final: a moment after the first buzz, so a slow connection can still catch up. */
  settleAt: number | null
  settled: boolean
}

/**
 * ready: the teams are up and nobody has seen the question. faceoff: buzzers. play: one team is guessing.
 * steal: the other team gets one go. over: the points have been given out.
 */
export type Stage = 'ready' | 'faceoff' | 'play' | 'steal' | 'over'

export interface Round {
  questionId: string
  teams: string[]
  stage: Stage
  revealed: number[]
  bank: number
  strikes: number
  /** The team that is guessing. */
  control: string | null
  winner: string | null
  faceoff: Faceoff | null
}

export interface Played {
  questionId: string
  teams: string[]
  winner: string | null
  points: number
}

export type Scene = 'lobby' | 'round' | 'scores' | 'winner'

/** Everything an undo puts back. */
export interface Table {
  scene: Scene
  teams: Team[]
  round: Round | null
  history: Played[]
}

interface Snapshot extends Table {
  seats: Record<string, string | null>
}

export interface Game extends Table {
  code: string
  players: Player[]
  questions: Question[]
  undo: Snapshot[]
}

export type Action =
  | { do: 'addTeam' }
  | { do: 'editTeam'; teamId: string; name?: string; style?: StyleId }
  | { do: 'removeTeam'; teamId: string }
  | { do: 'score'; teamId: string; score: number }
  | { do: 'seat'; playerId: string; teamId: string | null }
  | { do: 'shuffle' }
  | { do: 'removePlayer'; playerId: string }
  | { do: 'questions'; questions: Question[] }
  | { do: 'startRound'; questionId: string; teams: string[] }
  | { do: 'arm'; contestants: string[] }
  | { do: 'play'; teamId: string }
  | { do: 'reveal'; index: number }
  | { do: 'strike' }
  | { do: 'award'; teamId: string | null }
  | { do: 'scene'; scene: 'lobby' | 'scores' | 'winner' }
  | { do: 'undo' }
  | { do: 'reset' }
  | { do: 'testSound' }

/** Something worth a noise on the big screen. */
export type Effect =
  | { kind: 'reveal' }
  | { kind: 'strike'; count: number }
  | { kind: 'buzz' }
  | { kind: 'award' }
  | { kind: 'teams' }
  | { kind: 'winner' }

export const MAX_TEAMS = 12
export const MAX_PLAYERS = 60
export const NAME_LIMIT = 20
export const TEAM_NAME_LIMIT = 24
export const MAX_STRIKES = 3
/** Three, two, one, plus a moment for the message to reach every phone. */
export const COUNTDOWN_MS = 3600
/** How long to wait for a faster tap that is still on its way. */
export const SETTLE_MS = 700
/** The most a connection is allowed to have slowed a buzz down. */
export const MAX_LAG_MS = 2000
const UNDO_STEPS = 25

export class RuleError extends Error {}

export type Random = () => number
export type NewId = () => string

export function createGame(code: string, newId: NewId): Game {
  const game: Game = { code, scene: 'lobby', teams: [], round: null, history: [], players: [], questions: [], undo: [] }
  addTeam(game, newId)
  addTeam(game, newId)
  return game
}

const tidy = (text: unknown, limit: number) =>
  (typeof text === 'string' ? text : '').replace(/\s+/g, ' ').trim().slice(0, limit).trim()

function addTeam(game: Game, newId: NewId) {
  if (game.teams.length >= MAX_TEAMS) throw new RuleError(`${MAX_TEAMS} teams is the most that fits.`)
  const free = STYLE_IDS.find((id) => !game.teams.some((team) => team.style === id))
  const style = free ?? STYLE_IDS[game.teams.length % STYLE_IDS.length]!
  const name = free ? STYLES[style].name : `Team ${game.teams.length + 1}`
  game.teams.push({ id: newId(), name, style, score: 0 })
}

function team(game: Game, id: string): Team {
  const found = game.teams.find((candidate) => candidate.id === id)
  if (!found) throw new RuleError("That team isn't in this game any more.")
  return found
}

function liveRound(game: Game, ...stages: Stage[]): Round {
  if (!game.round) throw new RuleError('Start a round first.')
  if (stages.length && !stages.includes(game.round.stage)) throw new RuleError("That doesn't work at this point in the round.")
  return game.round
}

export function questionOf(game: Pick<Game, 'questions'>, round: Round): Question {
  return game.questions.find((question) => question.id === round.questionId)!
}

/** Adds a player, or renames one who is already in. */
export function join(game: Game, id: string, name: unknown) {
  const clean = tidy(name, NAME_LIMIT)
  if (!clean) throw new RuleError('Add your name so the host knows who you are.')
  const known = game.players.find((player) => player.id === id)
  if (known) {
    known.name = clean
    return
  }
  if (game.players.length >= MAX_PLAYERS) throw new RuleError('This game is full.')
  game.players.push({ id, name: clean, teamId: null, turns: 0 })
}

function cleanQuestions(input: unknown): Question[] {
  if (!Array.isArray(input)) throw new RuleError("Those questions didn't make sense.")
  if (input.length > MAX_QUESTIONS) throw new RuleError(`${MAX_QUESTIONS} questions is the most one game holds.`)
  const ids = new Set<string>()
  return input.map((raw: Partial<Question>) => {
    const id = tidy(raw?.id, 40)
    const text = tidy(raw?.text, QUESTION_LIMIT)
    if (!id || ids.has(id) || !text || !Array.isArray(raw.answers)) throw new RuleError('Every question needs some words.')
    ids.add(id)
    if (raw.answers.length < 1 || raw.answers.length > MAX_ANSWERS) {
      throw new RuleError(`"${text}" needs between 1 and ${MAX_ANSWERS} answers.`)
    }
    const answers = raw.answers.map((answer: Partial<Answer>) => {
      const words = tidy(answer?.text, ANSWER_LIMIT)
      const points = answer?.points
      if (!words) throw new RuleError(`"${text}" has an answer with no words.`)
      if (typeof points !== 'number' || !Number.isInteger(points) || points < 0) {
        throw new RuleError(`"${words}" needs a whole number of points.`)
      }
      return { text: words, points }
    })
    if (total(answers) !== ROUND_POINTS) throw new RuleError(`"${text}" adds up to ${total(answers)}, not ${ROUND_POINTS}.`)
    return { id, text, answers: rank(answers) }
  })
}

function snapshot(game: Game): Snapshot {
  return structuredClone({
    scene: game.scene,
    teams: game.teams,
    round: game.round,
    history: game.history,
    seats: Object.fromEntries(game.players.map((player) => [player.id, player.teamId])),
  })
}

/** Runs one thing the host tapped. Throws a RuleError, and changes nothing that matters, when it isn't allowed. */
export function act(game: Game, action: Action, now: number, newId: NewId, random: Random = Math.random): Effect[] {
  if (action.do === 'testSound') return [{ kind: 'reveal' }]
  if (action.do === 'undo') {
    const before = game.undo.pop()
    if (!before) throw new RuleError('Nothing left to undo.')
    const { seats, ...table } = before
    Object.assign(game, table)
    for (const player of game.players) {
      const seat = seats[player.id]
      if (seat !== undefined) player.teamId = seat
      if (player.teamId && !game.teams.some((candidate) => candidate.id === player.teamId)) player.teamId = null
    }
    return []
  }
  const before = snapshot(game)
  const effects = run(game, action, now, newId, random)
  // Questions and removed people aren't in the snapshot, so undoing them would only confuse.
  if (action.do !== 'questions' && action.do !== 'removePlayer') game.undo = [...game.undo, before].slice(-UNDO_STEPS)
  return effects
}

function run(game: Game, action: Action, now: number, newId: NewId, random: Random): Effect[] {
  switch (action.do) {
    case 'addTeam':
      addTeam(game, newId)
      return []

    case 'editTeam': {
      const target = team(game, action.teamId)
      if (action.name !== undefined) {
        const name = tidy(action.name, TEAM_NAME_LIMIT)
        if (!name) throw new RuleError('A team needs a name.')
        target.name = name
      }
      if (action.style !== undefined) {
        if (!STYLE_IDS.includes(action.style)) throw new RuleError("That look doesn't exist.")
        target.style = action.style
      }
      return []
    }

    case 'removeTeam': {
      const target = team(game, action.teamId)
      if (game.teams.length === 1) throw new RuleError('You need at least one team.')
      if (game.round?.teams.includes(target.id)) throw new RuleError("They're playing right now. Finish the round first.")
      game.teams = game.teams.filter((candidate) => candidate !== target)
      for (const player of game.players) if (player.teamId === target.id) player.teamId = null
      return []
    }

    case 'score':
      if (!Number.isInteger(action.score) || Math.abs(action.score) > 100_000) throw new RuleError('A score is a whole number.')
      team(game, action.teamId).score = action.score
      return []

    case 'seat': {
      const player = game.players.find((candidate) => candidate.id === action.playerId)
      if (!player) throw new RuleError('That person has gone.')
      player.teamId = action.teamId === null ? null : team(game, action.teamId).id
      return []
    }

    case 'shuffle': {
      const order = [...game.players]
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[order[i], order[j]] = [order[j]!, order[i]!]
      }
      order.forEach((player, index) => (player.teamId = game.teams[index % game.teams.length]!.id))
      return []
    }

    case 'removePlayer':
      game.players = game.players.filter((player) => player.id !== action.playerId)
      return []

    case 'questions': {
      const questions = cleanQuestions(action.questions)
      const live = game.round && questionOf(game, game.round)
      if (live) {
        const after = questions.find((question) => question.id === live.id)
        if (JSON.stringify(after) !== JSON.stringify(live)) {
          throw new RuleError("That question is on the board right now. Change it after the round.")
        }
      }
      game.questions = questions
      return []
    }

    case 'startRound': {
      if (game.round && game.round.stage !== 'over') throw new RuleError('Finish this round first.')
      if (!game.questions.some((question) => question.id === action.questionId)) throw new RuleError('Pick a question.')
      const teams = [...new Set(action.teams)].map((id) => team(game, id).id)
      if (teams.length < 1 || teams.length > 2) throw new RuleError('A round is for one team or two.')
      game.round = {
        questionId: action.questionId,
        teams,
        stage: 'ready',
        revealed: [],
        bank: 0,
        strikes: 0,
        control: null,
        winner: null,
        faceoff: null,
      }
      game.scene = 'round'
      return [{ kind: 'teams' }]
    }

    case 'arm': {
      const round = liveRound(game, 'ready', 'faceoff')
      const contestants = [...new Set(action.contestants)]
      if (!contestants.length) throw new RuleError('Pick who is buzzing.')
      for (const id of contestants) {
        const player = game.players.find((candidate) => candidate.id === id)
        if (!player) throw new RuleError('One of those people has gone.')
        // Buzzing again in the same round isn't another turn.
        if (round.stage === 'ready') player.turns++
      }
      round.stage = 'faceoff'
      round.faceoff = { id: newId(), contestants, openAt: now + COUNTDOWN_MS, buzzes: [], settleAt: null, settled: false }
      return []
    }

    case 'play': {
      const round = liveRound(game, 'ready', 'faceoff', 'play', 'steal')
      if (!round.teams.includes(action.teamId)) throw new RuleError("That team isn't in this round.")
      round.stage = 'play'
      round.control = action.teamId
      round.strikes = 0
      return []
    }

    case 'reveal': {
      const round = liveRound(game, 'faceoff', 'play', 'steal', 'over')
      const answer = questionOf(game, round).answers[action.index]
      if (!answer) throw new RuleError("That answer isn't on the board.")
      if (round.stage === 'faceoff' && now < round.faceoff!.openAt) throw new RuleError('Wait for the countdown.')
      if (round.revealed.includes(action.index)) throw new RuleError("That one's already up.")
      round.revealed.push(action.index)
      // Once the points are given out, the rest of the board is only for show.
      if (round.stage !== 'over') round.bank += answer.points
      return [{ kind: 'reveal' }]
    }

    case 'strike': {
      const round = liveRound(game, 'faceoff', 'play', 'steal')
      // Only the team playing the board collects strikes. A miss at the buzzer or on a steal is one big X.
      if (round.stage !== 'play') return [{ kind: 'strike', count: 1 }]
      if (round.strikes >= MAX_STRIKES) throw new RuleError("That's already three. Give the points to a team.")
      round.strikes++
      if (round.strikes === MAX_STRIKES && round.teams.length === 2) round.stage = 'steal'
      return [{ kind: 'strike', count: round.strikes }]
    }

    case 'award': {
      const round = liveRound(game, 'faceoff', 'play', 'steal')
      if (action.teamId !== null && !round.teams.includes(action.teamId)) throw new RuleError("That team isn't in this round.")
      if (action.teamId !== null) team(game, action.teamId).score += round.bank
      round.winner = action.teamId
      round.stage = 'over'
      game.history.push({ questionId: round.questionId, teams: round.teams, winner: action.teamId, points: round.bank })
      return action.teamId === null ? [] : [{ kind: 'award' }]
    }

    case 'scene':
      if (!['lobby', 'scores', 'winner'].includes(action.scene)) throw new RuleError("That screen doesn't exist.")
      if (game.round && game.round.stage !== 'over') throw new RuleError('Finish this round first.')
      game.round = null
      game.scene = action.scene
      return action.scene === 'winner' ? [{ kind: 'winner' }] : []

    case 'reset':
      for (const each of game.teams) each.score = 0
      for (const player of game.players) player.turns = 0
      game.history = []
      game.round = null
      game.scene = 'lobby'
      return []

    default:
      throw new RuleError("That button doesn't do anything.")
  }
}

/** Takes a tap from a phone. Returns false when it doesn't count, such as a second tap. */
export function buzz(game: Game, playerId: string, faceoffId: unknown, ms: unknown, now: number): boolean {
  const faceoff = game.round?.stage === 'faceoff' ? game.round.faceoff : null
  if (!faceoff || faceoff.id !== faceoffId || !faceoff.contestants.includes(playerId)) return false
  if (faceoff.buzzes.some((known) => known.playerId === playerId)) return false
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return false
  const elapsed = now - faceoff.openAt
  // Clocks are only matched to within a few milliseconds, so allow a little either side.
  if (elapsed < -250) return false
  const fair = Math.round(Math.max(0, Math.min(Math.max(ms, elapsed - MAX_LAG_MS), Math.max(0, elapsed) + 250)))
  faceoff.buzzes.push({ playerId, ms: fair })
  if (!faceoff.settled) {
    faceoff.buzzes.sort((a, b) => a.ms - b.ms)
    faceoff.settleAt ??= now + SETTLE_MS
    if (faceoff.buzzes.length === faceoff.contestants.length) faceoff.settleAt = now
  }
  return true
}

/** Makes the buzzer order final once the wait is over. Returns true at the moment it does. */
export function settle(game: Game, now: number): boolean {
  const faceoff = game.round?.faceoff
  if (!faceoff || faceoff.settled || faceoff.settleAt === null || now < faceoff.settleAt) return false
  faceoff.settled = true
  return true
}

export function otherTeam(round: Pick<Round, 'teams'>, teamId: string | null): string | null {
  return round.teams.find((id) => id !== teamId) ?? null
}

/** Who has the highest score. More than one when it's a draw. */
export function leaders(teams: Team[]): Team[] {
  const best = Math.max(...teams.map((each) => each.score))
  return teams.filter((each) => each.score === best)
}

/** Who should play next: whoever has played least, then whoever hasn't met yet. */
export function suggestTeams(teams: Team[], history: Played[]): string[] {
  if (teams.length < 2) return teams.map((each) => each.id)
  const played = (id: string) => history.filter((past) => past.teams.includes(id)).length
  let best: string[] = []
  let bestCost = Infinity
  teams.forEach((a, i) =>
    teams.slice(i + 1).forEach((b) => {
      const met = history.filter((past) => past.teams.includes(a.id) && past.teams.includes(b.id)).length
      const cost = (played(a.id) + played(b.id)) * 100 + met
      if (cost < bestCost) {
        bestCost = cost
        best = [a.id, b.id]
      }
    }),
  )
  return best
}
