/**
 * What the host should do next. One line to follow and one obvious button, worked out from where the game is,
 * so nobody has to remember the rules while twenty people are watching. It only ever suggests: everything else
 * on the remote still works at any moment.
 */

import type { Action, Item } from '../game/engine'
import { averages } from '../game/formats/average'
import type { AverageItem, AverageState } from '../game/formats/average'
import type { DangerItem, DangerState } from '../game/formats/danger'
import { MAX_STRIKES } from '../game/formats/feud'
import type { FeudItem, FeudState } from '../game/formats/feud'
import type { FormatId, FormatMove } from '../game/formats'
import type { View } from '../game/protocol'

/** Things the remote does itself, rather than asking the room. */
export type Here = 'next' | 'arm' | 'points' | 'buzzer' | 'finish' | 'resume' | 'teams' | 'rounds'

export interface CueButton {
  label: string
  /** What it says out loud, when the label is only a symbol. */
  spoken?: string
  run: Action[] | Here
  /** main is the obvious one. A team's button takes that team's colour. */
  look?: 'main' | 'wrong'
  team?: string
  /** Pressing it also finishes the round, so it can't be pressed twice by mistake. */
  finish?: boolean
  /** Sits in a row with the others instead of getting the full width. */
  small?: boolean
}

export interface Cue {
  say: string
  buttons: CueButton[]
}

export interface CueInput {
  view: View
  now: number
  next: Item | null
  /** The teams picked for the next round. */
  picked: string[]
  /** Who is going on the buzzers. */
  contestants: string[]
  /** The host has said this round is done. */
  finished: boolean
}

export const AVERAGE_POINTS = 50

const teamName = (view: View, id: string | null | undefined) => view.teams.find((team) => team.id === id)?.name ?? 'They'
const player = (view: View, id: string | undefined) => view.players.find((each) => each.id === id)
const move = (next: FormatMove): Action[] => [{ do: 'move', move: next }]
const list = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** One person from each team: whoever is here and has had the fewest goes, in line-up order. */
export function fairPick(view: View): string[] {
  const ids = view.round?.teams ?? view.teams.map((team) => team.id)
  return ids.flatMap((id) => {
    const [first] = view.players.filter((each) => each.teamId === id).sort((a, b) => Number(b.online) - Number(a.online) || a.turns - b.turns)
    return first ? [first.id] : []
  })
}

/** Moving on: the next round, the final, or the winner. */
function between({ view, next, picked }: CueInput): Cue {
  const { host, scene, players } = view
  const started = !!host?.history.length
  if (!host?.items.length) return { say: 'Add some rounds first.', buttons: [{ label: 'Go to rounds', run: 'rounds', look: 'main' }] }
  // Unless they've picked another one to play.
  if (scene === 'winner' && !next) return { say: "That's the night. Take a bow.", buttons: [{ label: 'Show the scores', run: [{ do: 'scene', scene: 'scores' }] }] }

  const scores: CueButton[] = started && scene !== 'scores' ? [{ label: 'Show the scores', run: [{ do: 'scene', scene: 'scores' }], small: true }] : []
  if (!next) return { say: "That's every round played.", buttons: [{ label: 'Crown the winner', run: [{ do: 'scene', scene: 'winner' }], look: 'main', small: true }, ...scores] }
  if (next.format === 'final') return { say: 'Time for the final. This shows the title and the scores.', buttons: [{ label: 'Start the final', run: 'next', look: 'main', small: true }, ...scores] }

  const go: CueButton = { label: started ? 'Start the next round' : 'Start the first round', run: 'next', look: 'main', small: started }
  if (!picked.length) return { say: 'Pick who plays the next round.', buttons: scores }
  const who = picked.length === view.teams.length && picked.length > 2 ? 'everyone' : picked.length === 2 ? picked.map((id) => teamName(view, id)).join(' against ') : list(picked.map((id) => teamName(view, id)))
  const waiting = players.filter((each) => !each.teamId).length
  if (!started && (!players.length || waiting)) {
    const say = players.length ? `${waiting} ${waiting === 1 ? 'person still needs' : 'people still need'} a team.` : "Nobody's joined yet. Share the big screen so they can scan the code."
    return { say, buttons: [{ label: 'Sort out the teams', run: 'teams', look: 'main' }, { ...go, look: undefined }] }
  }
  return { say: `Next up: ${who}.`, buttons: [go, ...scores] }
}

const CANCEL: CueButton = { label: 'Cancel the buzzer', run: [{ do: 'clearBuzzer' }] }

/** While the buzzer is up. Null once somebody has won it in a Feud face-off, because the answer comes next. */
function buzzing({ view, now }: CueInput): Cue | null {
  const { buzzer, round } = view
  if (!buzzer?.up) return null
  const faceoff = round?.format === 'feud' && (view.host!.round!.state as FeudState).stage === 'faceoff'
  if (now < buzzer.openAt) return { say: faceoff ? 'Counting down. Get ready to read the question out.' : 'Counting down.', buttons: [CANCEL] }
  if (!buzzer.settled) return { say: faceoff ? 'Read the question out! Waiting for a buzz.' : 'Buzzers are open. Waiting for a buzz.', buttons: [CANCEL] }
  if (faceoff) return null
  const first = player(view, buzzer.buzzes[0]?.playerId)
  return {
    say: first ? `${first.name} was first, for ${teamName(view, first.teamId)}.` : 'Somebody buzzed.',
    buttons: [{ label: 'Back to the board', run: [{ do: 'clearBuzzer' }], look: 'main' }],
  }
}

/** Who answers in the face-off and who has won it. Teams take turns, starting with whoever buzzed first. */
export function faceoff(view: View) {
  const state = view.host!.round!.state as FeudState
  const tries = state.tries ?? []
  const buzzes = view.buzzer?.settled ? view.buzzer.buzzes : []
  const up = view.buzzer?.contestants ?? []
  const teamOf = (id: string) => player(view, id)?.teamId
  const order = [...new Set([...buzzes.map((buzz) => teamOf(buzz.playerId)), ...view.round!.teams])].filter((id): id is string => !!id && view.round!.teams.includes(id))
  const turn = order[tries.length % order.length]
  // The people at the buzzers answer first. After that it goes down the line, and the host knows who's next.
  const person = tries.length < order.length ? player(view, [...buzzes.map((buzz) => buzz.playerId), ...up].find((id) => teamOf(id) === turn))?.name : undefined
  const best = tries.reduce<number | null>((low, each) => (each === null ? low : low === null ? each : Math.min(low, each)), null)
  const settled = best !== null && (best === 0 || tries.length > 1 || order.length === 1)
  return { known: buzzes.length > 0 || order.length === 1, tries, turn, person, best, winner: settled ? order[tries.indexOf(best) % order.length] : undefined }
}

const FORMAT_CUES: Record<FormatId, (input: CueInput) => Cue> = {
  feud(input) {
    const { view } = input
    const round = view.round!
    const { entries } = view.host!.round!.item as FeudItem
    const { stage, revealed, bank, strikes, winner, steal } = view.host!.round!.state as FeudState
    const name = (id: string | null | undefined) => teamName(view, id)
    const play = (id: string, main = false): CueButton => ({ label: `${name(id)} play`, run: move({ kind: 'play', teamId: id }), team: id, look: main ? 'main' : undefined, small: true })
    const give = (id: string, main = false): CueButton => ({ label: `${name(id)} get ${bank}`, run: move({ kind: 'award', teamId: id }), team: id, look: main ? 'main' : undefined, small: true })
    const wrong: CueButton = { label: 'Wrong', spoken: 'Wrong, one X', run: move({ kind: 'strike' }), look: 'wrong' }
    const others = round.teams.filter((id) => id !== round.control)
    const left = entries.map((_, index) => index).filter((index) => !revealed.includes(index))

    if (stage === 'faceoff') {
      const { known, tries, turn, person, best, winner: won } = faceoff(view)
      if (won) {
        const rest = round.teams.filter((id) => id !== won)
        return { say: rest.length ? `${name(won)} won it. Do they want to play or pass?` : `${name(won)} are playing.`, buttons: [play(won, true), ...rest.map((id) => play(id))] }
      }
      const who = person ? `${person} from ${name(turn)}` : name(turn)
      if (!known) return { say: 'Take an answer and tap it, or tap Wrong. Then choose who plays.', buttons: [wrong, ...round.teams.map((id) => play(id))] }
      if (best !== null) return { say: `That's number ${best + 1}. Can ${who} beat it?`, buttons: [wrong] }
      return { say: tries.length ? `Now ${who}. Tap the answer, or tap Wrong.` : `${view.buzzer?.settled ? `${who} buzzed first` : `${who} to answer`}. Tap the answer, or tap Wrong.`, buttons: [wrong] }
    }

    if (stage === 'play') {
      const team = round.control!
      if (!left.length) return { say: `${name(team)} cleared the board!`, buttons: [give(team, true)] }
      if (strikes >= MAX_STRIKES) return { say: "Three strikes. That's the round.", buttons: [give(team, true), { label: 'No points', run: move({ kind: 'award', teamId: null }), small: true }] }
      return {
        say: `${name(team)} are guessing. ${['Tap the answer, or tap X.', 'One strike so far.', others.length ? 'Two strikes. One more and it can be stolen.' : 'Two strikes. One more and it ends.'][strikes]}`,
        buttons: [1, 2, 3].map((count) => ({
          label: 'X'.repeat(count),
          spoken: `${count} ${count === 1 ? 'strike' : 'strikes'}${count === strikes + 1 ? ', next' : ''}`,
          run: move({ kind: 'strike', count }),
          look: count === strikes + 1 ? 'wrong' : undefined,
          small: true,
        })),
      }
    }

    if (stage === 'steal') {
      const stealer = others.length === 1 ? name(others[0]) : 'The other teams'
      if (steal === 'hit') return { say: 'They stole it!', buttons: others.map((id) => give(id, true)) }
      if (steal === 'miss') return { say: `No steal. ${name(round.control)} keep the points.`, buttons: [give(round.control!, true)] }
      return { say: `${stealer} can steal. One guess. Tap the answer, or tap Wrong.`, buttons: [wrong] }
    }

    if (left.length) {
      const index = left[left.length - 1]!
      return {
        say: `${winner ? `${bank} to ${name(winner)}. ` : ''}Show the ${left.length === 1 ? 'one' : `${left.length}`} nobody got.`,
        buttons: [{ label: `Show number ${index + 1}`, run: move({ kind: 'reveal', index }), look: 'main' }],
      }
    }
    return between(input)
  },

  danger({ view }) {
    const round = view.round!
    const { entries } = view.host!.round!.item as DangerItem
    const { revealed, sprung, trap } = view.host!.round!.state as DangerState
    const finish: CueButton = { label: 'Finish the round', run: 'finish', small: true }
    if (revealed.length === entries.length) return { say: "That's the whole board. Give out any points.", buttons: [{ label: 'Give points', run: 'points', small: true }, { ...finish, look: 'main' }] }
    if (sprung) return { say: `${round.control ? teamName(view, round.control) : 'They'} found the trap! Call the penalty.`, buttons: [{ label: 'Show the rest', run: move({ kind: 'rest' }), look: 'main' }, { label: 'Give points', run: 'points', small: true }, finish] }
    const at = round.teams.indexOf(round.control ?? '')
    const after = round.teams[(at + 1) % round.teams.length]!
    const turn: CueButton[] = round.teams.length > 1 ? [{ label: at < 0 ? `${teamName(view, after)} go first` : `Next turn: ${teamName(view, after)}`, run: [{ do: 'control', teamId: after }], team: after, look: 'main', small: true }] : []
    const say = at < 0 && round.teams.length > 1 ? 'Who goes first?' : `${teamName(view, round.control ?? round.teams[0])} to pick. Tap the one they say.${trap ? '' : ' It has to beat the last one.'}`
    return { say, buttons: [...turn, finish] }
  },

  average({ view }) {
    const round = view.round!
    const { item, state, guesses } = view.host!.round!
    const { averages: shown, answer } = state as AverageState
    const people = view.players.flatMap(({ id, name, teamId }) => (teamId && round.teams.includes(teamId) ? [{ id, name, teamId }] : []))
    if (!shown) {
      const missing = people.filter((each) => !(each.id in guesses)).map((each) => each.name)
      const say = !missing.length ? 'Everyone has guessed.' : missing.length > 3 ? `Read it out. ${people.length - missing.length} of ${people.length} guesses are in.` : `Waiting for ${list(missing)}.`
      return { say, buttons: [{ label: missing.length ? 'Stop there, show the averages' : 'Show the averages', run: move({ kind: 'averages' }), look: missing.length ? undefined : 'main' }] }
    }
    if (!answer) return { say: 'Talk through the guesses, then show the real answer.', buttons: [{ label: 'Show the answer', run: move({ kind: 'answer' }), look: 'main' }] }
    const closest = averages(round.teams, people, guesses, (item as AverageItem).answer.value).filter((row) => row.closest)
    const pay: CueButton[] = closest.map(({ teamId }) => ({ label: `${teamName(view, teamId)} get ${AVERAGE_POINTS}`, run: [{ do: 'points', teamId, points: AVERAGE_POINTS }], team: teamId, look: 'main', finish: closest.length === 1 }))
    const names = list(closest.map((row) => teamName(view, row.teamId)))
    return {
      say: names ? `${names} ${closest.length > 1 ? 'tied for' : 'were'} closest.` : 'Nobody guessed.',
      buttons: [...pay, { label: 'Other points', run: 'points', small: true }, { label: 'Finish the round', run: 'finish', small: true }],
    }
  },

  freestyle: () => ({
    say: "It's on the big screen. Run it however you like.",
    buttons: [{ label: 'Finish the round', run: 'finish', look: 'main' }, { label: 'Open the buzzer', run: 'buzzer', small: true }, { label: 'Give points', run: 'points', small: true }],
  }),
}

export function cueFor(input: CueInput): Cue {
  const { view, contestants, finished } = input
  const { round } = view
  const buzzer = buzzing(input)
  if (buzzer) return buzzer
  if (!round || !view.host?.round) return between(input)
  if (finished) {
    const on = between(input)
    return { ...on, buttons: [...on.buttons, { label: 'Back to this round', run: 'resume', small: true }] }
  }
  if (round.showAt === null) {
    if (round.format !== 'feud') return { say: 'Introduce the round, then show it.', buttons: [{ label: 'Show it to everyone', run: [{ do: 'show' }], look: 'main' }] }
    const names = contestants.flatMap((id) => player(view, id)?.name ?? [])
    if (!names.length) return { say: 'Pick who goes on the buzzers.', buttons: [{ label: 'Show it without the buzzer', run: [{ do: 'show' }] }] }
    return { say: `${names.length === 2 ? names.join(' against ') : list(names)} on the buzzers. Ready?`, buttons: [{ label: 'Start the countdown', run: 'arm', look: 'main' }] }
  }
  return FORMAT_CUES[round.format](input)
}
