import { describe, expect, it } from 'vitest'

import { COUNTDOWN_MS, SETTLE_MS, act, buzz, createGame, guess, join, nextItem, settle } from '../game/engine'
import type { Action, Item } from '../game/engine'
import { viewFor } from '../game/protocol'
import { cueFor, fairPick } from './cue'
import type { CueButton } from './cue'

const ITEMS: Item[] = [
  { id: 'feud', format: 'feud', text: 'Best captain?', entries: [{ text: 'Picard', value: 40 }, { text: 'Kirk', value: 30 }, { text: 'Janeway', value: 20 }] },
  { id: 'danger', format: 'danger', text: 'Most episodes?', trap: true, entries: [{ text: 'A', value: 3 }, { text: 'B', value: 2 }, { text: 'C', value: 1 }] },
  { id: 'average', format: 'average', text: 'How many?', answer: { value: 100 } },
  { id: 'free', format: 'freestyle', text: 'Hum' },
  { id: 'final', format: 'final', text: 'The final' },
]

/** Plays by only ever doing what the remote suggests, unless told otherwise. */
function host(teams = 2) {
  let count = 0
  const newId = () => `id${++count}`
  const game = createGame('ABCD', newId)
  let now = 1_000_000
  let finished = false
  const go = (action: Action) => act(game, action, now, newId, () => 0.5)
  for (let i = 2; i < teams; i++) go({ do: 'addTeam' })
  go({ do: 'items', items: ITEMS })
  const ids = game.teams.map((team) => team.id)
  ;['Ann', 'Bo', 'Cy', 'Di'].forEach((name, index) => {
    join(game, name, name)
    go({ do: 'seat', playerId: name, teamId: ids[index % teams]! })
  })
  const view = () => viewFor(game, 'host', null, new Set())
  const next = () => nextItem(game.items, game.history)
  const cue = () => cueFor({ view: view(), now, next: next(), picked: ids, contestants: fairPick(view()), finished })
  const press = (button: CueButton) => {
    if (button.run === 'next') {
      finished = false
      go({ do: 'start', itemId: next()!.id, teams: ids })
    } else if (button.run === 'arm') go({ do: 'arm', contestants: fairPick(view()) })
    else if (button.run === 'finish') finished = true
    else if (Array.isArray(button.run)) button.run.forEach(go)
    if (button.finish) finished = true
  }
  return {
    game,
    go,
    cue,
    ids,
    tap: (label: string) => {
      const button = cue().buttons.find((each) => each.label === label)
      if (!button) throw new Error(`No "${label}" in ${cue().buttons.map((each) => each.label).join(', ')}`)
      press(button)
    },
    main: () => cue().buttons.find((button) => button.look === 'main')?.label,
    reveal: (index: number) => go({ do: 'move', move: { kind: 'reveal', index } }),
    race: (...order: string[]) => {
      now += COUNTDOWN_MS
      order.forEach((id, index) => buzz(game, id, game.buzzer!.id, 200 + index * 50, now + 300))
      now += 300 + SETTLE_MS
      settle(game, now)
    },
    start: (itemId: string) => go({ do: 'start', itemId, teams: ids }),
  }
}

const score = (night: ReturnType<typeof host>) => night.game.teams.map((team) => team.score)

describe('the next step', () => {
  it('walks the host through a whole Feud round', () => {
    const night = host()
    expect(night.cue().say).toBe('Next up: Flight against Invisibility.')
    night.tap('Start the first round')
    expect(night.cue().say).toBe('Ann against Bo on the buzzers. Ready?')
    night.tap('Start the countdown')
    expect(night.cue().say).toContain('Counting down')
    night.race('Bo', 'Ann')
    expect(night.cue().say).toBe('Bo from Invisibility buzzed first. Tap the answer, or tap Wrong.')
    night.tap('Wrong')
    expect(night.cue().say).toContain('Now Ann from Flight')
    night.reveal(1)
    expect(night.cue().say).toBe('Flight won it. Do they want to play or pass?')
    expect(night.main()).toBe('Flight play')
    night.tap('Flight play')
    for (const strike of ['X', 'XX', 'XXX']) {
      expect(night.cue().buttons.find((button) => button.look === 'wrong')!.label).toBe(strike)
      night.tap(strike)
    }
    expect(night.cue().say).toContain('Invisibility can steal')
    night.reveal(0)
    expect(night.main()).toBe('Invisibility get 70')
    night.tap('Invisibility get 70')
    expect(score(night)).toEqual([0, 70])
    night.tap('Show number 3')
    expect(night.main()).toBe('Start the next round')
  })

  it('gives the other team a go at beating an answer that is not the top one', () => {
    const night = host()
    night.tap('Start the first round')
    night.tap('Start the countdown')
    night.race('Ann', 'Bo')
    night.reveal(2)
    expect(night.cue().say).toBe("That's number 3. Can Bo from Invisibility beat it?")
    night.reveal(1)
    expect(night.main()).toBe('Invisibility play')
    night.go({ do: 'undo' })
    night.tap('Wrong')
    expect(night.main()).toBe('Flight play')
    night.go({ do: 'undo' })
    night.go({ do: 'undo' })
    night.reveal(0)
    expect(night.main()).toBe('Flight play')
  })

  it('keeps the points with the team that earned them when the steal fails', () => {
    const night = host()
    night.start('feud')
    night.reveal(0)
    night.go({ do: 'move', move: { kind: 'play', teamId: night.ids[0]! } })
    night.tap('XXX')
    night.tap('Wrong')
    night.tap('Flight get 40')
    expect(score(night)).toEqual([40, 0])
  })

  it('passes the turn round on a danger board, then owns up to the trap', () => {
    const night = host(3)
    night.start('danger')
    night.tap('Show it to everyone')
    night.tap('Flight go first')
    expect(night.main()).toBe('Next turn: Invisibility')
    night.tap('Next turn: Invisibility')
    night.reveal(2)
    expect(night.cue().say).toBe('Invisibility found the trap! Call the penalty.')
    night.tap('Show the rest')
    night.tap('Finish the round')
    expect(night.main()).toBe('Start the next round')
  })

  it('waits for guesses, then pays the closest team', () => {
    const night = host()
    night.start('average')
    night.tap('Show it to everyone')
    expect(night.main()).toBe(undefined)
    for (const [name, value] of [['Ann', 90], ['Cy', 100], ['Bo', 1], ['Di', 2]] as const) guess(night.game, name, night.game.round!.id, value)
    night.tap('Show the averages')
    night.tap('Show the answer')
    night.tap('Flight get 50')
    expect(score(night)).toEqual([50, 0])
    expect(night.main()).toBe('Start the next round')
  })

  it('can still start a round after the winner', () => {
    const night = host()
    night.start('feud')
    night.go({ do: 'scene', scene: 'winner' })
    expect(night.main()).toBe('Start the next round')
  })

  it('always has something to say, right up to the winner', () => {
    const night = host()
    for (const id of ['feud', 'danger', 'average', 'free']) {
      night.start(id)
      expect(night.cue().buttons.length).toBeGreaterThan(0)
      night.go({ do: 'scene', scene: 'scores' })
    }
    night.tap('Start the final')
    night.tap('Crown the winner')
    expect(night.cue().say).toContain("That's the night")
  })
})
