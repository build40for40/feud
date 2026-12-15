/**
 * The game as pure functions, shared by the room Worker, the pages and the tests. The host is the referee:
 * this keeps the props working and never insists on what comes next.
 */

import { FORMATS, FORMAT_IDS } from './formats'
import type { FormatId, FormatMove, FormatState, RoundItem } from './formats'
import { RuleError, TEXT_LIMIT, tidy } from './formats/format'
import type { Context, Effect } from './formats/format'
import { BIGGEST } from './numbers'
import { STYLE_IDS, STYLES } from './styles'
import type { StyleId } from './styles'

export { RuleError }
export type { Effect }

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
  /** How many times they have been on the buzzer, so the next go can be somebody else's. */
  turns: number
}

export interface Buzz {
  playerId: string
  /** Milliseconds from their own buzzer unlocking to their tap. */
  ms: number
}

/** The buzzer works on its own, in any round or between them. */
export interface Buzzer {
  id: string
  contestants: string[]
  /** Server time when every buzzer unlocks. */
  openAt: number
  /** Fastest first. */
  buzzes: Buzz[]
  /** When the order becomes final: a moment after the first buzz, so a slow connection can still catch up. */
  settleAt: number | null
  settled: boolean
  /** On the big screen and the phones. The host keeps seeing the order after it comes down. */
  up: boolean
}

/** A place in the running order where the final starts. It has no rules of its own. */
export interface FinalItem {
  id: string
  format: 'final'
  text: string
}

export type Item = RoundItem | FinalItem

export interface Round {
  id: string
  /** A copy, so changing the running order never disturbs the round being played. */
  item: RoundItem
  teams: string[]
  /** Server time when the question appears, or null while only the host can see it. */
  showAt: number | null
  control: string | null
  state: FormatState
}

export interface Played {
  itemId: string
  format: Item['format']
  teams: string[]
}

export type Scene = 'lobby' | 'round' | 'scores' | 'final' | 'winner'

/** Everything an undo puts back. */
export interface Table {
  scene: Scene
  /** What the title says when the final starts. */
  finalText: string
  teams: Team[]
  round: Round | null
  history: Played[]
}

interface Snapshot extends Table {
  buzzer: Buzzer | null
  seats: Record<string, string | null>
  /** Everyone's place in the line-up. Missing from snapshots saved before people could be dragged around. */
  order?: string[]
}

export interface Game extends Table {
  version: 2
  code: string
  players: Player[]
  items: Item[]
  buzzer: Buzzer | null
  /** Secret guesses by round, then player. Outside the undo, so undoing a tap never loses one. */
  guesses: Record<string, Record<string, number>>
  undo: Snapshot[]
}

export type Action =
  | { do: 'addTeam' }
  | { do: 'editTeam'; teamId: string; name?: string; style?: StyleId }
  | { do: 'removeTeam'; teamId: string }
  | { do: 'score'; teamId: string; score: number }
  | { do: 'points'; teamId: string; points: number }
  | { do: 'moveTeam'; teamId: string; before: string | null }
  /** With `before`, they also move ahead of that player, or to the end when it's null. */
  | { do: 'seat'; playerId: string; teamId: string | null; before?: string | null }
  | { do: 'shuffle' }
  | { do: 'removePlayer'; playerId: string }
  | { do: 'items'; items: Item[] }
  | { do: 'start'; itemId: string; teams: string[] }
  | { do: 'show' }
  | { do: 'control'; teamId: string | null }
  | { do: 'move'; move: FormatMove }
  | { do: 'arm'; contestants: string[]; again?: boolean }
  | { do: 'clearBuzzer' }
  | { do: 'sound'; kind: 'reveal' | 'strike' }
  | { do: 'scene'; scene: 'lobby' | 'scores' | 'winner' }
  | { do: 'undo' }
  | { do: 'newNight' }

export const MAX_TEAMS = 12
export const MAX_PLAYERS = 60
export const MAX_ITEMS = 80
export const NAME_LIMIT = 20
export const TEAM_NAME_LIMIT = 24
/** Three, two, one, plus a moment for the message to reach every phone. */
export const COUNTDOWN_MS = 3600
/** How long to wait for a faster tap that is still on its way. */
export const SETTLE_MS = 700
/** The most a connection is allowed to have slowed a buzz down. */
export const MAX_LAG_MS = 2000
const UNDO_STEPS = 25

export type Random = () => number
export type NewId = () => string

export function createGame(code: string, newId: NewId): Game {
  const game: Game = {
    version: 2,
    code,
    scene: 'lobby',
    finalText: '',
    teams: [],
    round: null,
    history: [],
    players: [],
    items: [],
    buzzer: null,
    guesses: {},
    undo: [],
  }
  addTeam(game, newId)
  addTeam(game, newId)
  return game
}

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

function setScore(target: Team, score: number) {
  if (!Number.isInteger(score) || Math.abs(score) > 1_000_000) throw new RuleError('Points are whole numbers, up to a million.')
  target.score = score
}

function live(game: Game): Round {
  if (!game.round) throw new RuleError('Start a round first.')
  return game.round
}

/** What a format gets to work with. */
export function contextOf(game: Game, round: Round): Context<RoundItem, FormatState> {
  return {
    item: round.item,
    state: round.state,
    teams: round.teams,
    control: round.control,
    setControl: (teamId) => (round.control = teamId),
    addScore: (teamId, points) => setScore(team(game, teamId), team(game, teamId).score + points),
    players: game.players.flatMap(({ id, teamId }) => (teamId && round.teams.includes(teamId) ? [{ id, teamId }] : [])),
    guesses: game.guesses[round.id] ?? {},
  }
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

export function cleanItems(input: unknown): Item[] {
  if (!Array.isArray(input)) throw new RuleError("That running order didn't make sense.")
  if (input.length > MAX_ITEMS) throw new RuleError(`${MAX_ITEMS} rounds is the most one game holds.`)
  const ids = new Set<string>()
  return input.map((raw: Record<string, unknown> | null) => {
    const base = { id: tidy(raw?.id, 40), text: tidy(raw?.text, TEXT_LIMIT) }
    if (!raw || !base.id || ids.has(base.id)) throw new RuleError("That running order didn't make sense.")
    ids.add(base.id)
    if (raw.format === 'final') return { ...base, format: 'final' as const, text: base.text || 'The final' }
    if (!FORMAT_IDS.includes(raw.format as FormatId)) throw new RuleError("That kind of round doesn't exist.")
    return FORMATS[raw.format as FormatId].clean(raw, base)
  })
}

function snapshot(game: Game): Snapshot {
  return structuredClone({
    scene: game.scene,
    finalText: game.finalText,
    teams: game.teams,
    round: game.round,
    history: game.history,
    buzzer: game.buzzer,
    seats: Object.fromEntries(game.players.map((player) => [player.id, player.teamId])),
    order: game.players.map((player) => player.id),
  })
}

function undo(game: Game) {
  const before = game.undo.pop()
  if (!before) throw new RuleError('Nothing left to undo.')
  const { seats, order, buzzer, ...table } = before
  Object.assign(game, table)
  // Keep taps that came in since. Never bring back a buzzer nobody had pressed yet, or it would open with no warning.
  if (buzzer?.id === game.buzzer?.id) game.buzzer = game.buzzer && buzzer && { ...game.buzzer, up: buzzer.up }
  else game.buzzer = buzzer?.settled ? buzzer : null
  for (const player of game.players) {
    const seat = seats[player.id]
    if (seat !== undefined) player.teamId = seat
    if (player.teamId && !game.teams.some((candidate) => candidate.id === player.teamId)) player.teamId = null
  }
  if (order) {
    // Anyone who joined since goes last.
    const place = ({ id }: Player) => (order.includes(id) ? order.indexOf(id) : order.length)
    game.players.sort((a, b) => place(a) - place(b))
  }
}

/** Moves one thing ahead of another, or to the end. */
function moveBefore<T extends { id: string }>(list: T[], thing: T, before: string | null): T[] {
  if (before === thing.id) return list
  const rest = list.filter((each) => each !== thing)
  const at = rest.findIndex((each) => each.id === before)
  rest.splice(at < 0 ? rest.length : at, 0, thing)
  return rest
}

/** Teams in the order the host put them, which is left to right on the big screen. */
const inOrder = (game: Game, ids: string[]) => game.teams.filter((each) => ids.includes(each.id)).map((each) => each.id)

/** Runs one thing the host tapped. Throws a RuleError when it can't be done. */
export function act(game: Game, action: Action, now: number, newId: NewId, random: Random = Math.random): Effect[] {
  if (action.do === 'sound') return action.kind === 'strike' ? [{ kind: 'strike', count: 1 }] : [{ kind: 'reveal' }]
  if (action.do === 'undo') {
    undo(game)
    return []
  }
  const before = snapshot(game)
  const effects = run(game, action, now, newId, random)
  // The running order and removed people aren't in the snapshot, so undoing them would only confuse.
  if (action.do !== 'items' && action.do !== 'removePlayer') game.undo = [...game.undo, before].slice(-UNDO_STEPS)
  return effects
}

const lower = (game: Game) => {
  if (game.buzzer) game.buzzer.up = false
}

function run(game: Game, action: Action, now: number, newId: NewId, random: Random): Effect[] {
  switch (action.do) {
    case 'addTeam':
      addTeam(game, newId)
      return []

    case 'editTeam': {
      const target = team(game, action.teamId)
      if (action.style !== undefined && !STYLE_IDS.includes(action.style)) throw new RuleError("That look doesn't exist.")
      if (action.name !== undefined) {
        const name = tidy(action.name, TEAM_NAME_LIMIT)
        if (!name) throw new RuleError('A team needs a name.')
        target.name = name
      }
      if (action.style !== undefined) target.style = action.style
      return []
    }

    case 'removeTeam': {
      const target = team(game, action.teamId)
      if (game.teams.length === 1) throw new RuleError('You need at least one team.')
      if (game.round?.teams.includes(target.id)) throw new RuleError("They're playing right now. Leave the round first.")
      game.teams = game.teams.filter((candidate) => candidate !== target)
      for (const player of game.players) if (player.teamId === target.id) player.teamId = null
      return []
    }

    case 'moveTeam':
      game.teams = moveBefore(game.teams, team(game, action.teamId), action.before)
      if (game.round) game.round.teams = inOrder(game, game.round.teams)
      return []

    case 'score':
      setScore(team(game, action.teamId), action.score)
      return []

    case 'points': {
      const target = team(game, action.teamId)
      setScore(target, target.score + action.points)
      return action.points > 0 ? [{ kind: 'award' }] : []
    }

    case 'seat': {
      const player = game.players.find((candidate) => candidate.id === action.playerId)
      if (!player) throw new RuleError('That person has gone.')
      player.teamId = action.teamId === null ? null : team(game, action.teamId).id
      if (action.before !== undefined) game.players = moveBefore(game.players, player, action.before)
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

    case 'items':
      game.items = cleanItems(action.items)
      return []

    case 'start': {
      const item = game.items.find((candidate) => candidate.id === action.itemId)
      if (!item) throw new RuleError('Pick a round.')
      if (item.format === 'final') {
        lower(game)
        game.round = null
        game.scene = 'final'
        game.finalText = item.text
        game.history.push({ itemId: item.id, format: 'final', teams: [] })
        return [{ kind: 'final' }]
      }
      const teams = inOrder(game, action.teams.map((id) => team(game, id).id))
      if (!teams.length) throw new RuleError('Pick at least one team.')
      // The last round's winner would only confuse this one.
      game.buzzer = null
      const format = FORMATS[item.format]
      const copy = structuredClone(item)
      game.round = {
        id: newId(),
        item: copy,
        teams,
        showAt: format.instant ? now : null,
        control: null,
        state: format.start(copy, random),
      }
      game.scene = 'round'
      game.history.push({ itemId: item.id, format: item.format, teams })
      return [{ kind: 'teams' }]
    }

    case 'show': {
      const round = live(game)
      round.showAt ??= now
      return []
    }

    case 'control': {
      const round = live(game)
      if (action.teamId !== null && !round.teams.includes(action.teamId)) throw new RuleError("That team isn't in this round.")
      round.control = action.teamId
      return []
    }

    case 'move': {
      const round = live(game)
      const effects = FORMATS[round.item.format].move(contextOf(game, round), action.move)
      round.showAt ??= now
      // Whatever the host just did belongs on the big screen, so the buzzer gets out of the way. A plain X doesn't.
      if (action.move.kind !== 'strike') lower(game)
      return effects
    }

    case 'arm': {
      const contestants = [...new Set(action.contestants)]
      if (!contestants.length) throw new RuleError('Pick who is buzzing.')
      const players = contestants.map((id) => game.players.find((candidate) => candidate.id === id))
      if (players.some((player) => !player)) throw new RuleError('One of those people has gone.')
      if (!action.again) for (const player of players) player!.turns++
      const openAt = now + COUNTDOWN_MS
      game.buzzer = { id: newId(), contestants, openAt, buzzes: [], settleAt: null, settled: false, up: true }
      if (game.round && FORMATS[game.round.item.format].buzzerShows) game.round.showAt ??= openAt
      return []
    }

    case 'clearBuzzer':
      lower(game)
      return []

    case 'scene':
      if (!['lobby', 'scores', 'winner'].includes(action.scene)) throw new RuleError("That screen doesn't exist.")
      lower(game)
      game.round = null
      game.scene = action.scene
      return action.scene === 'winner' ? [{ kind: 'winner' }] : []

    case 'newNight':
      for (const each of game.teams) each.score = 0
      for (const player of game.players) player.turns = 0
      game.history = []
      game.guesses = {}
      game.buzzer = null
      game.round = null
      game.scene = 'lobby'
      return []

    default:
      throw new RuleError("That button doesn't do anything.")
  }
}

/** Takes a secret guess from a phone. They can change it until the host stops the guessing. */
export function guess(game: Game, playerId: string, roundId: unknown, value: unknown) {
  const round = game.round
  const format = round && FORMATS[round.item.format]
  if (!round || round.id !== roundId || round.showAt === null || !format?.takesGuesses?.(round.state)) {
    throw new RuleError('Guessing has closed.')
  }
  if (!contextOf(game, round).players.some((player) => player.id === playerId)) throw new RuleError("Your team isn't in this round.")
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > BIGGEST) throw new RuleError('Type a number.')
  ;(game.guesses[round.id] ??= {})[playerId] = value
}

/** Takes a tap from a phone. Returns false when it doesn't count, such as a second tap. */
export function buzz(game: Game, playerId: string, buzzerId: unknown, ms: unknown, now: number): boolean {
  const { buzzer } = game
  if (!buzzer?.up || buzzer.id !== buzzerId || !buzzer.contestants.includes(playerId)) return false
  if (buzzer.buzzes.some((known) => known.playerId === playerId)) return false
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return false
  const elapsed = now - buzzer.openAt
  // Clocks are only matched to within a few milliseconds, so allow a little either side.
  if (elapsed < -250) return false
  const fair = Math.round(Math.max(0, Math.min(Math.max(ms, elapsed - MAX_LAG_MS), Math.max(0, elapsed) + 250)))
  buzzer.buzzes.push({ playerId, ms: fair })
  if (!buzzer.settled) {
    buzzer.buzzes.sort((a, b) => a.ms - b.ms)
    buzzer.settleAt ??= now + SETTLE_MS
    if (buzzer.buzzes.length === buzzer.contestants.length) buzzer.settleAt = now
  }
  return true
}

/** Makes the buzzer order final once the wait is over. Returns true at the moment it does. */
export function settle(game: Game, now: number): boolean {
  const { buzzer } = game
  if (!buzzer || buzzer.settled || buzzer.settleAt === null || now < buzzer.settleAt) return false
  buzzer.settled = true
  return true
}

/** Who has the highest score. More than one when it's a draw. */
export function leaders(teams: Team[]): Team[] {
  const best = Math.max(...teams.map((each) => each.score))
  return teams.filter((each) => each.score === best)
}

/** What's next in the running order: the first one after the latest that hasn't been played, or else the first anywhere. */
export function nextItem(items: Item[], history: Played[]): Item | null {
  const fresh = (item: Item) => !history.some((past) => past.itemId === item.id)
  const at = items.findIndex((item) => item.id === history[history.length - 1]?.itemId)
  return items.slice(at + 1).find(fresh) ?? items.find(fresh) ?? null
}

/** The two who should meet next: whoever has played least, then whoever hasn't met yet. */
export function suggestPair(teams: Team[], history: Played[]): string[] {
  if (teams.length < 2) return teams.map((each) => each.id)
  const past = history.filter((each) => each.format === 'feud')
  const played = (id: string) => past.filter((each) => each.teams.includes(id)).length
  let best: string[] = []
  let bestCost = Infinity
  teams.forEach((a, i) =>
    teams.slice(i + 1).forEach((b) => {
      const met = past.filter((each) => each.teams.includes(a.id) && each.teams.includes(b.id)).length
      const cost = (played(a.id) + played(b.id)) * 100 + met
      if (cost < bestCost) {
        bestCost = cost
        best = [a.id, b.id]
      }
    }),
  )
  return best
}
