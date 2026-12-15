import { describe, expect, it } from 'vitest'

import { COUNTDOWN_MS, MAX_LAG_MS, RuleError, SETTLE_MS, act, buzz, createGame, join, leaders, settle, suggestTeams } from './engine'
import type { Action, Game, Played } from './engine'
import { viewFor } from './protocol'

let count = 0
const newId = () => `id${++count}`
const NOW = 1_000_000

function setUp() {
  const game = createGame('ABCD', newId)
  for (const name of ['Ann', 'Bo', 'Cy', 'Di']) join(game, name.toLowerCase(), name)
  const go = (action: Action, now = NOW) => act(game, action, now, newId, () => 0.5)
  go({
    do: 'questions',
    questions: [
      { id: 'q1', text: 'Desert island?', answers: [{ text: 'Spock', points: 40 }, { text: 'The Doctor', points: 38 }, { text: 'Ripley', points: 12 }, { text: 'Data', points: 10 }] },
      { id: 'q2', text: 'One answer?', answers: [{ text: 'Yes', points: 100 }] },
    ],
  })
  const [a, b] = game.teams.map((team) => team.id) as [string, string]
  go({ do: 'seat', playerId: 'ann', teamId: a })
  go({ do: 'seat', playerId: 'bo', teamId: b })
  return { game, go, a, b }
}

function armed() {
  const table = setUp()
  table.go({ do: 'startRound', questionId: 'q1', teams: [table.a, table.b] })
  table.go({ do: 'arm', contestants: ['ann', 'bo'] })
  return { ...table, faceoff: table.game.round!.faceoff!, open: NOW + COUNTDOWN_MS }
}

const score = (game: Game, id: string) => game.teams.find((team) => team.id === id)!.score

describe('the buzzer', () => {
  it('ranks by reaction time, not by which message arrived first', () => {
    const { game, faceoff, open } = armed()
    expect(buzz(game, 'ann', faceoff.id, 400, open + 420)).toBe(true)
    expect(settle(game, open + 430)).toBe(false)
    expect(buzz(game, 'bo', faceoff.id, 250, open + 900)).toBe(true)
    expect(settle(game, open + 900)).toBe(true)
    expect(faceoff.buzzes).toEqual([{ playerId: 'bo', ms: 250 }, { playerId: 'ann', ms: 400 }])
  })

  it('waits a moment, then stops a late tap from changing the winner', () => {
    const { game, faceoff, open } = armed()
    buzz(game, 'ann', faceoff.id, 400, open + 420)
    expect(settle(game, open + 420 + SETTLE_MS)).toBe(true)
    buzz(game, 'bo', faceoff.id, 100, open + 2000)
    expect(faceoff.buzzes.map((each) => each.playerId)).toEqual(['ann', 'bo'])
  })

  it('ignores taps that are early, repeated, from the audience or from an old face-off', () => {
    const { game, faceoff, open } = armed()
    expect(buzz(game, 'ann', faceoff.id, 0, open - 1000)).toBe(false)
    expect(buzz(game, 'cy', faceoff.id, 100, open + 200)).toBe(false)
    expect(buzz(game, 'ann', 'old', 100, open + 200)).toBe(false)
    expect(buzz(game, 'ann', faceoff.id, 'fast', open + 200)).toBe(false)
    expect(buzz(game, 'ann', faceoff.id, 100, open + 200)).toBe(true)
    expect(buzz(game, 'ann', faceoff.id, 50, open + 300)).toBe(false)
  })

  it("doesn't believe a time that is impossible", () => {
    const { game, faceoff, open } = armed()
    buzz(game, 'ann', faceoff.id, 1, open + 5000)
    expect(faceoff.buzzes[0]!.ms).toBe(5000 - MAX_LAG_MS)
  })
})

describe('a round', () => {
  it('gives every revealed point to the team that wins', () => {
    const { game, go, a, b, open } = armed()
    go({ do: 'reveal', index: 1 }, open + 1)
    go({ do: 'play', teamId: a })
    go({ do: 'reveal', index: 0 })
    expect(game.round!.bank).toBe(78)
    go({ do: 'award', teamId: a })
    go({ do: 'reveal', index: 3 })
    expect([score(game, a), score(game, b), game.round!.bank]).toEqual([78, 0, 78])
  })

  it('opens a steal after three strikes', () => {
    const { game, go, a, b } = armed()
    expect(go({ do: 'strike' })).toEqual([{ kind: 'strike', count: 1 }])
    expect(game.round!.strikes).toBe(0)
    go({ do: 'play', teamId: a })
    go({ do: 'reveal', index: 0 })
    go({ do: 'strike' })
    go({ do: 'strike' })
    expect(go({ do: 'strike' })).toEqual([{ kind: 'strike', count: 3 }])
    expect(game.round!.stage).toBe('steal')
    go({ do: 'reveal', index: 1 })
    go({ do: 'award', teamId: b })
    expect(score(game, b)).toBe(78)
  })

  it('works with one team, where three strikes just end it', () => {
    const { game, go, a } = setUp()
    go({ do: 'startRound', questionId: 'q2', teams: [a] })
    go({ do: 'play', teamId: a })
    for (let i = 0; i < 3; i++) go({ do: 'strike' })
    expect(game.round!.stage).toBe('play')
    expect(() => go({ do: 'strike' })).toThrow(RuleError)
  })

  it('undoes a wrong tap, including points already given', () => {
    const { game, go, a } = armed()
    go({ do: 'play', teamId: a })
    go({ do: 'reveal', index: 0 })
    go({ do: 'award', teamId: a })
    go({ do: 'undo' })
    expect([score(game, a), game.round!.stage, game.history.length]).toEqual([0, 'play', 0])
    go({ do: 'undo' })
    expect(game.round!.revealed).toEqual([])
  })

  it('refuses to reveal during the countdown', () => {
    const { go } = armed()
    expect(() => go({ do: 'reveal', index: 0 })).toThrow('countdown')
  })
})

describe('teams', () => {
  it('splits everyone evenly', () => {
    const { game, go } = setUp()
    go({ do: 'addTeam' })
    go({ do: 'shuffle' })
    const sizes = game.teams.map((team) => game.players.filter((player) => player.teamId === team.id).length)
    expect(sizes.sort()).toEqual([1, 1, 2])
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
    for (let i = 0; i < 4; i++) history.push({ questionId: `q${i}`, teams: suggestTeams(teams, history), winner: null, points: 0 })
    expect(new Set(history.map((past) => past.teams.join())).size).toBe(4)
    for (const { id } of teams) expect(history.filter((past) => past.teams.includes(id))).toHaveLength(2)
  })

  it('knows a draw', () => {
    const { game } = setUp()
    expect(leaders(game.teams)).toHaveLength(2)
  })
})

describe('what each page can see', () => {
  it('keeps hidden answers away from everyone but the host', () => {
    const { game, go, open } = armed()
    go({ do: 'reveal', index: 1 }, open + 1)
    const seen = JSON.stringify([viewFor(game, 'screen', null, new Set()), viewFor(game, 'player', 'ann', new Set())])
    expect(seen).toContain('The Doctor')
    for (const secret of ['Spock', 'Ripley', 'Data', 'One answer?']) expect(seen).not.toContain(secret)
    expect(JSON.stringify(viewFor(game, 'host', null, new Set()))).toContain('Ripley')
  })

  it("doesn't send the question before the buzzers are armed", () => {
    const { game, go, a, b } = setUp()
    go({ do: 'startRound', questionId: 'q1', teams: [a, b] })
    expect(JSON.stringify(viewFor(game, 'screen', null, new Set()))).not.toContain('Desert')
  })
})
