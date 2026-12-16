import { describe, expect, it } from 'vitest'

import { COUNTDOWN_MS, MAX_LAG_MS, RuleError, SETTLE_MS, act, buzz, createGame, guess, join, leaders, nextItem, settle, suggestPair } from './engine'
import type { Action, Game, Item, Played } from './engine'
import type { FormatMove } from './formats'
import { danger } from './formats/danger'
import type { DangerItem } from './formats/danger'
import { viewFor } from './protocol'

let count = 0
const newId = () => `id${++count}`
const NOW = 1_000_000

const ITEMS: Item[] = [
  { id: 'feud', format: 'feud', text: 'Desert island?', entries: [{ text: 'Spock', value: 40 }, { text: 'The Doctor', value: 38 }, { text: 'Ripley', value: 12 }, { text: 'Data', value: 10 }] },
  { id: 'danger', format: 'danger', text: 'Most episodes?', trap: true, entries: [{ text: 'Doctor Who', value: 880, shown: '880+' }, { text: 'Smallville', value: 217 }, { text: 'TNG', value: 178 }] },
  { id: 'climb', format: 'danger', text: 'Best rated?', trap: false, entries: [{ text: 'Alien', value: 8.5 }, { text: 'Dune', value: 6.3 }] },
  { id: 'final', format: 'final', text: 'The final' },
  { id: 'average', format: 'average', text: 'How many Doctors?', answer: { value: 4321 } },
  { id: 'free', format: 'freestyle', text: 'Sing a theme tune' },
]

function setUp(teams = 2) {
  const game = createGame('ABCD', newId)
  const go = (action: Action, now = NOW) => act(game, action, now, newId, () => 0.5)
  for (let i = 2; i < teams; i++) go({ do: 'addTeam' })
  go({ do: 'items', items: ITEMS })
  const ids = game.teams.map((team) => team.id)
  ;['ann', 'bo', 'cy', 'di'].forEach((name, index) => {
    join(game, name, name)
    go({ do: 'seat', playerId: name, teamId: ids[index % teams]! })
  })
  const move = (next: FormatMove, now = NOW) => go({ do: 'move', move: next }, now)
  const start = (itemId: string, who = ids) => go({ do: 'start', itemId, teams: who })
  const score = (id: string) => game.teams.find((team) => team.id === id)!.score
  return { game, go, move, start, score, ids, a: ids[0]!, b: ids[1]! }
}

const everyoneSees = (game: Game) => JSON.stringify([viewFor(game, 'screen', null, new Set()), viewFor(game, 'player', 'ann', new Set())])

describe('the buzzer', () => {
  function armed() {
    const table = setUp()
    table.start('feud')
    table.go({ do: 'arm', contestants: ['ann', 'bo'] })
    return { ...table, buzzer: table.game.buzzer!, open: NOW + COUNTDOWN_MS }
  }

  it('ranks by reaction time, not by which message arrived first', () => {
    const { game, buzzer, open } = armed()
    expect(buzz(game, 'ann', buzzer.id, 400, open + 420)).toBe(true)
    expect(settle(game, open + 430)).toBe(false)
    expect(buzz(game, 'bo', buzzer.id, 250, open + 900)).toBe(true)
    expect(settle(game, open + 900)).toBe(true)
    expect(buzzer.buzzes).toEqual([{ playerId: 'bo', ms: 250 }, { playerId: 'ann', ms: 400 }])
  })

  it('waits a moment, then stops a late tap from changing the winner', () => {
    const { game, buzzer, open } = armed()
    buzz(game, 'ann', buzzer.id, 400, open + 420)
    expect(settle(game, open + 420 + SETTLE_MS)).toBe(true)
    buzz(game, 'bo', buzzer.id, 100, open + 2000)
    expect(buzzer.buzzes.map((each) => each.playerId)).toEqual(['ann', 'bo'])
  })

  it('ignores taps that are early, repeated, from the audience or for an old buzzer', () => {
    const { game, buzzer, open } = armed()
    expect(buzz(game, 'ann', buzzer.id, 0, open - 1000)).toBe(false)
    expect(buzz(game, 'cy', buzzer.id, 100, open + 200)).toBe(false)
    expect(buzz(game, 'ann', 'old', 100, open + 200)).toBe(false)
    expect(buzz(game, 'ann', buzzer.id, 'fast', open + 200)).toBe(false)
    expect(buzz(game, 'ann', buzzer.id, 100, open + 200)).toBe(true)
    expect(buzz(game, 'ann', buzzer.id, 50, open + 300)).toBe(false)
  })

  it("doesn't believe a time that is impossible", () => {
    const { game, buzzer, open } = armed()
    buzz(game, 'ann', buzzer.id, 1, open + 5000)
    expect(buzzer.buzzes[0]!.ms).toBe(5000 - MAX_LAG_MS)
  })

  it('works with no round at all, and in a danger board without giving it away', () => {
    const { game, go, start } = setUp()
    go({ do: 'arm', contestants: ['cy'] })
    expect(viewFor(game, 'screen', null, new Set()).buzzer!.contestants).toEqual(['cy'])
    start('danger')
    go({ do: 'arm', contestants: ['ann', 'bo', 'cy', 'di'] })
    expect(game.round!.showAt).toBe(null)
    expect(everyoneSees(game)).not.toContain('Smallville')
  })

  it("forgets who was first when the next round starts, unless that's undone", () => {
    const { game, go, start, buzzer, open } = armed()
    buzz(game, 'ann', buzzer.id, 300, open + 300)
    settle(game, open + 300 + SETTLE_MS)
    start('danger')
    expect(game.buzzer).toBe(null)
    go({ do: 'undo' })
    expect(game.buzzer!.buzzes[0]!.playerId).toBe('ann')
  })

  it('keeps taps through an undo, and never reopens an unpressed buzzer', () => {
    const { game, go, a, buzzer, open } = armed()
    go({ do: 'points', teamId: a, points: 10 })
    buzz(game, 'ann', buzzer.id, 300, open + 300)
    go({ do: 'undo' })
    expect(game.buzzer!.buzzes).toHaveLength(1)
    const fresh = armed()
    fresh.go({ do: 'arm', contestants: ['ann'], again: true })
    fresh.go({ do: 'undo' })
    expect(fresh.game.buzzer).toBe(null)
  })
})

describe('feud', () => {
  it('gives every revealed point to the team that wins', () => {
    const { game, start, move, score, a, b } = setUp()
    start('feud')
    move({ kind: 'reveal', index: 1 })
    move({ kind: 'play', teamId: a })
    move({ kind: 'reveal', index: 0 })
    move({ kind: 'award', teamId: a })
    move({ kind: 'reveal', index: 3 })
    expect([score(a), score(b)]).toEqual([78, 0])
    expect(game.round!.state).toMatchObject({ stage: 'over', bank: 78 })
  })

  it('opens a steal after three strikes, and lights up the team stealing', () => {
    const { game, start, move, a, b } = setUp()
    start('feud')
    expect(move({ kind: 'strike' })).toEqual([{ kind: 'strike', count: 1 }])
    move({ kind: 'play', teamId: a })
    move({ kind: 'strike' })
    move({ kind: 'strike' })
    expect(move({ kind: 'strike' })).toEqual([{ kind: 'strike', count: 3 }])
    expect(game.round!.state).toMatchObject({ stage: 'steal' })
    expect(viewFor(game, 'screen', null, new Set()).round!.lead).toBe(b)
  })

  it('works with one team and with four', () => {
    const { game, start, move, score, ids, a } = setUp(4)
    start('feud', [a])
    move({ kind: 'play', teamId: a })
    for (let i = 0; i < 4; i++) move({ kind: 'strike' })
    expect(game.round!.state).toMatchObject({ stage: 'play', strikes: 3 })
    start('feud')
    move({ kind: 'play', teamId: ids[3]! })
    move({ kind: 'reveal', index: 0 })
    move({ kind: 'award', teamId: ids[2]! })
    expect(score(ids[2]!)).toBe(40)
  })

  it('takes whatever points the host wrote, and banks them as they are', () => {
    const { go, start, move, score, a } = setUp()
    const entries = [{ text: 'A', value: 31 }, { text: 'B', value: 19 }]
    go({ do: 'items', items: [{ id: 'x', format: 'feud', text: 'Q', entries }] })
    start('x')
    move({ kind: 'reveal', index: 0 })
    move({ kind: 'reveal', index: 1 })
    move({ kind: 'award', teamId: a })
    expect(score(a)).toBe(50)
    expect(() => go({ do: 'items', items: [{ id: 'x', format: 'feud', text: 'Q', entries: [{ text: 'A', value: 1.5 }] }] })).toThrow('whole number')
  })

  it('lets the host pick the number of strikes, up or down', () => {
    const { game, start, move, a } = setUp()
    start('feud')
    expect(move({ kind: 'strike', count: 3 })).toEqual([{ kind: 'strike', count: 1 }])
    move({ kind: 'play', teamId: a })
    expect(move({ kind: 'strike', count: 2 })).toEqual([{ kind: 'strike', count: 2 }])
    move({ kind: 'strike', count: 1 })
    expect(game.round!.state).toMatchObject({ stage: 'play', strikes: 1 })
    expect(() => move({ kind: 'strike', count: 4 })).toThrow(RuleError)
    move({ kind: 'strike', count: 3 })
    expect(game.round!.state).toMatchObject({ stage: 'steal', strikes: 3 })
  })

  it('keeps hidden answers away from everyone but the host', () => {
    const { game, start, go, move } = setUp()
    start('feud')
    expect(everyoneSees(game)).not.toContain('Desert')
    go({ do: 'show' })
    move({ kind: 'reveal', index: 1 })
    const seen = everyoneSees(game)
    expect(seen).toContain('The Doctor')
    for (const secret of ['Spock', 'Ripley', 'Data', 'Smallville', 'Doctors']) expect(seen).not.toContain(secret)
    expect(JSON.stringify(viewFor(game, 'host', null, new Set()))).toContain('Ripley')
  })
})

describe('danger board', () => {
  it('rings for a safe pick and buzzes for the trap, then lets the host carry on', () => {
    const { game, start, move } = setUp()
    start('danger')
    expect(move({ kind: 'reveal', index: 1 })).toEqual([{ kind: 'reveal' }])
    expect(move({ kind: 'reveal', index: 2 })).toEqual([{ kind: 'strike', count: 1 }])
    expect(game.round!.state).toMatchObject({ sprung: true })
    expect(move({ kind: 'reveal', index: 0 })).toEqual([{ kind: 'reveal' }])
  })

  it('gives no X on the climb, where the lowest is a good start', () => {
    const { start, move } = setUp()
    start('climb')
    expect(move({ kind: 'reveal', index: 1 })).toEqual([{ kind: 'reveal' }])
    expect(move({ kind: 'reveal', index: 0 })).toEqual([{ kind: 'reveal' }])
  })

  it('keeps pictures, throws away anything that only looks like one, and waits for the board', () => {
    const picture = 'a'.repeat(32)
    const { game, go, start } = setUp()
    go({ do: 'items', items: [{ id: 'p', format: 'danger', text: 'Lightest?', trap: true, entries: [{ text: 'A', value: 2, picture }, { text: 'B', value: 1, picture: '../secret' }, { text: 'C', value: 3 }] }] })
    expect((game.items[0] as DangerItem).entries.map((entry) => entry.picture)).toEqual([picture, undefined, undefined])
    start('p')
    expect(everyoneSees(game)).not.toContain(picture)
    go({ do: 'show' })
    expect(everyoneSees(game)).toContain(picture)
  })

  it('takes a picture for a whole round, and waits for that one too', () => {
    const picture = 'b'.repeat(32)
    const { game, go, start, move } = setUp()
    go({ do: 'items', items: [{ id: 'avg', format: 'average', text: 'How many?', answer: { value: 5 }, picture }, { id: 'f', format: 'freestyle', text: 'Who?', picture }, { id: 'no', format: 'freestyle', text: 'Who?', picture: 'https://example.com/x.jpg' }] })
    expect(game.items.map((item) => 'picture' in item)).toEqual([true, true, false])
    start('avg')
    expect(everyoneSees(game)).not.toContain(picture)
    go({ do: 'show' })
    expect(everyoneSees(game)).toContain(picture)
    start('f')
    move({ kind: 'text', text: 'Still here' })
    expect(viewFor(game, 'screen', null, new Set()).round!.data).toEqual({ text: 'Still here', picture })
  })

  it('mixes the names up, unless the host chose the order', () => {
    const entries = Array.from({ length: 10 }, (_, index) => ({ text: `Show ${index}`, value: 100 - index }))
    const inOrder = entries.map((_, index) => index)
    const item = danger.clean({ entries }, { id: 'd', text: 'Most?' })
    expect(danger.start(item, () => 0).order).not.toEqual(inOrder)
    expect(danger.start({ ...item, shuffle: undefined }, () => 0).order).not.toEqual(inOrder)
    expect(danger.start(danger.clean({ ...item, shuffle: false }, { id: 'd', text: 'Most?' }), () => 0).order).toEqual(inOrder)
  })

  it('shows every name but hides the numbers, and which one is the trap', () => {
    const { game, start, go, move } = setUp()
    start('danger')
    go({ do: 'show' })
    move({ kind: 'reveal', index: 1 })
    const seen = everyoneSees(game)
    for (const name of ['Doctor Who', 'Smallville', 'TNG', '217']) expect(seen).toContain(name)
    for (const secret of ['880', '178', '"trap":true']) expect(seen).not.toContain(secret)
  })
})

describe('team average', () => {
  function guessing() {
    const table = setUp()
    table.start('average')
    table.go({ do: 'show' })
    const round = table.game.round!.id
    // ann and cy are one team, bo and di the other.
    guess(table.game, 'ann', round, 4000)
    guess(table.game, 'bo', round, 98765)
    guess(table.game, 'cy', round, 4600)
    return { ...table, round }
  }

  it('picks the closest average, counting only people who guessed', () => {
    const { game, move, a, b } = guessing()
    move({ kind: 'averages' })
    move({ kind: 'answer' })
    expect(viewFor(game, 'screen', null, new Set()).round!.data).toMatchObject({
      answer: { value: 4321 },
      teams: [{ teamId: a, average: 4300, count: 2, closest: true }, { teamId: b, average: 98765, count: 1, closest: false }],
    })
  })

  it("keeps guesses and the answer secret, even from each other's phones", () => {
    const { game, move } = guessing()
    const bo = JSON.stringify(viewFor(game, 'player', 'bo', new Set()))
    expect(bo).toContain('98765')
    for (const secret of ['4000', '4600', '4321']) expect(bo).not.toContain(secret)
    expect(everyoneSees(game)).not.toContain('98765')
    move({ kind: 'averages' })
    expect(everyoneSees(game)).not.toContain('4321')
    expect(everyoneSees(game)).not.toContain('closest":true')
  })

  it('takes changes until guessing stops, and only from teams that are playing', () => {
    const { game, move, start, go, round, a } = guessing()
    guess(game, 'ann', round, 5)
    expect(game.guesses[round]!.ann).toBe(5)
    expect(() => guess(game, 'ann', round, 'lots')).toThrow('number')
    move({ kind: 'averages' })
    expect(() => guess(game, 'ann', round, 6)).toThrow('closed')
    move({ kind: 'reopen' })
    guess(game, 'ann', round, 6)
    start('average', [a])
    expect(() => guess(game, 'bo', game.round!.id, 6)).toThrow('closed')
    go({ do: 'show' })
    expect(() => guess(game, 'bo', game.round!.id, 6)).toThrow("isn't in this round")
  })

  it("doesn't lose guesses that arrive before an undo", () => {
    const { game, go, round, a } = guessing()
    go({ do: 'points', teamId: a, points: 50 })
    guess(game, 'di', round, 7)
    go({ do: 'undo' })
    expect(game.guesses[round]!.di).toBe(7)
  })
})

describe('freestyle', () => {
  it('goes straight up, and the words can change', () => {
    const { game, start, move } = setUp()
    start('free')
    expect(everyoneSees(game)).toContain('Sing a theme tune')
    move({ kind: 'text', text: 'Now backwards' })
    expect(viewFor(game, 'screen', null, new Set()).round!.data).toEqual({ text: 'Now backwards', picture: null })
  })
})

describe('the host is the referee', () => {
  it('leaves any round at any point, and can come back', () => {
    const { game, start, go, move, a } = setUp()
    start('feud')
    move({ kind: 'play', teamId: a })
    start('danger')
    go({ do: 'scene', scene: 'scores' })
    start('average')
    start('final')
    expect([game.scene, game.round]).toEqual(['final', null])
    for (let i = 0; i < 4; i++) go({ do: 'undo' })
    expect(game.round!.state).toMatchObject({ stage: 'play' })
  })

  it('gives and takes points at any time', () => {
    const { go, score, a } = setUp()
    expect(go({ do: 'points', teamId: a, points: 50 })).toEqual([{ kind: 'award' }])
    expect(go({ do: 'points', teamId: a, points: -80 })).toEqual([])
    expect(score(a)).toBe(-30)
    expect(() => go({ do: 'points', teamId: a, points: 0.5 })).toThrow(RuleError)
  })

  it('plays the bell and the X on demand without using up an undo', () => {
    const { game, go } = setUp()
    const steps = game.undo.length
    expect(go({ do: 'sound', kind: 'strike' })).toEqual([{ kind: 'strike', count: 1 }])
    expect(go({ do: 'sound', kind: 'reveal' })).toEqual([{ kind: 'reveal' }])
    expect(game.undo.length).toBe(steps)
  })

  it("doesn't disturb the live round when the running order changes", () => {
    const { game, start, go, move } = setUp()
    start('danger')
    go({ do: 'items', items: [] })
    move({ kind: 'reveal', index: 0 })
    expect(everyoneSees(game)).toContain('880+')
  })

  it('works down the running order, whatever was skipped', () => {
    const order = ITEMS.map((item) => item.id)
    const played = (...ids: string[]): Played[] => ids.map((itemId) => ({ itemId, format: 'feud', teams: [] }))
    expect(nextItem(ITEMS, [])!.id).toBe(order[0])
    expect(nextItem(ITEMS, played('danger'))!.id).toBe('climb')
    expect(nextItem(ITEMS, played('danger', 'free'))!.id).toBe('feud')
    expect(nextItem(ITEMS, played(...order))).toBe(null)
  })

  it('starts a new night with the same teams, people and running order', () => {
    const { game, start, go, a } = setUp()
    go({ do: 'editTeam', teamId: a, name: 'Redshirts', style: 'time' })
    start('feud')
    go({ do: 'points', teamId: a, points: 50 })
    go({ do: 'newNight' })
    expect(game.teams[0]).toMatchObject({ name: 'Redshirts', style: 'time', score: 0 })
    expect([game.history, game.round, game.players.length, game.items.length]).toEqual([[], null, 4, 6])
  })
})

describe('teams', () => {
  it('splits everyone evenly', () => {
    const { game, go } = setUp(3)
    go({ do: 'shuffle' })
    const sizes = game.teams.map((team) => game.players.filter((player) => player.teamId === team.id).length)
    expect(sizes.sort()).toEqual([1, 1, 2])
  })

  it('moves people within and between teams, and puts them back on undo', () => {
    const { game, go, a, b } = setUp()
    const names = (id: string) => game.players.filter((player) => player.teamId === id).map((player) => player.id).join()
    expect([names(a), names(b)]).toEqual(['ann,cy', 'bo,di'])
    go({ do: 'seat', playerId: 'cy', teamId: a, before: 'ann' })
    expect(names(a)).toBe('cy,ann')
    go({ do: 'seat', playerId: 'ann', teamId: b, before: 'di' })
    expect([names(a), names(b)]).toEqual(['cy', 'bo,ann,di'])
    go({ do: 'seat', playerId: 'bo', teamId: b, before: null })
    expect(names(b)).toBe('ann,di,bo')
    join(game, 'eve', 'eve')
    for (let i = 0; i < 3; i++) go({ do: 'undo' })
    expect([names(a), names(b)]).toEqual(['ann,cy', 'bo,di'])
    expect(game.players[4]!.id).toBe('eve')
  })

  it('puts teams on the big screen in the order the host chose, even mid round', () => {
    const { game, go, start, ids } = setUp(3)
    const [a, b, c] = ids as [string, string, string]
    go({ do: 'moveTeam', teamId: c, before: a })
    start('feud', [a, c])
    expect(game.round!.teams).toEqual([c, a])
    go({ do: 'moveTeam', teamId: c, before: null })
    expect([game.teams.map((team) => team.id), game.round!.teams]).toEqual([[a, b, c], [a, c]])
    go({ do: 'undo' })
    expect(game.round!.teams).toEqual([c, a])
  })

  it('frees the players of a removed team, and puts them back on undo', () => {
    const { game, go, b } = setUp()
    go({ do: 'removeTeam', teamId: b })
    expect(game.players.find((player) => player.id === 'bo')!.teamId).toBe(null)
    go({ do: 'undo' })
    expect(game.players.find((player) => player.id === 'bo')!.teamId).toBe(b)
  })

  it('gives four teams two games each, all against different opponents', () => {
    const teams = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, style: 'flight' as const, score: 0 }))
    const history: Played[] = []
    for (let i = 0; i < 4; i++) history.push({ itemId: `q${i}`, format: 'feud', teams: suggestPair(teams, history) })
    expect(new Set(history.map((past) => past.teams.join())).size).toBe(4)
    for (const { id } of teams) expect(history.filter((past) => past.teams.includes(id))).toHaveLength(2)
  })

  it('knows a draw', () => {
    expect(leaders(setUp().game.teams)).toHaveLength(2)
  })
})
