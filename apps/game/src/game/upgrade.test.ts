import { describe, expect, it } from 'vitest'

import { act } from './engine'
import { viewFor } from './protocol'
import { upgrade } from './upgrade'

/** The shape the first version saved, halfway through a round. */
const old = (round: object | null, scene = 'round') => ({
  code: 'ABCD',
  scene,
  teams: [{ id: 'a', name: 'Flight', style: 'flight', score: 90 }, { id: 'b', name: 'Strength', style: 'strength', score: 0 }],
  players: [{ id: 'p1', name: 'Ann', teamId: 'a', turns: 1 }],
  questions: [
    { id: 'q1', text: 'First?', answers: [{ text: 'Yes', points: 60 }, { text: 'No', points: 40 }] },
    { id: 'q2', text: 'Second?', answers: [{ text: 'Maybe', points: 100 }] },
  ],
  history: [{ questionId: 'q2', teams: ['a', 'b'], winner: 'a', points: 90 }],
  round,
  undo: [{ scene: 'lobby' }],
})
const round = (stage: string) => ({
  questionId: 'q1',
  teams: ['a', 'b'],
  stage,
  revealed: [0],
  bank: 60,
  strikes: 1,
  control: 'a',
  winner: null,
  faceoff: { id: 'f', contestants: ['p1'], openAt: 5, buzzes: [{ playerId: 'p1', ms: 300 }], settleAt: 9, settled: true },
})

describe('a game saved by the first version', () => {
  it('carries on from the middle of a round', () => {
    const game = upgrade(old(round('play')))
    expect(viewFor(game, 'screen', null, new Set()).round).toMatchObject({ number: 2, question: 'First?', data: { bank: 60, strikes: 1, board: [{ text: 'Yes', value: 60 }, null] } })
    act(game, { do: 'move', move: { kind: 'award', teamId: 'a' } }, 10, () => 'x')
    expect(game.teams[0]!.score).toBe(150)
    act(game, { do: 'undo' }, 10, () => 'x')
    expect(game.teams[0]!.score).toBe(90)
  })

  it('keeps an unseen question unseen, and copes with no round', () => {
    expect(viewFor(upgrade(old({ ...round('ready'), revealed: [], faceoff: null })), 'screen', null, new Set()).round!.question).toBe(null)
    const lobby = upgrade(old(null, 'lobby'))
    expect([lobby.scene, lobby.items.length, lobby.history.length]).toEqual(['lobby', 2, 1])
    expect(upgrade(lobby)).toBe(lobby)
  })
})
