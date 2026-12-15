/** Opens games saved by the first version, which only knew Feud rounds. */

import type { Game, Played } from './engine'

interface OldFaceoff {
  id: string
  contestants: string[]
  openAt: number
  buzzes: { playerId: string; ms: number }[]
  settleAt: number | null
  settled: boolean
}

interface OldGame {
  code: string
  scene: 'lobby' | 'round' | 'scores' | 'winner'
  teams: Game['teams']
  players: Game['players']
  questions: { id: string; text: string; answers: { text: string; points: number }[] }[]
  history: { questionId: string; teams: string[] }[]
  round: {
    questionId: string
    teams: string[]
    stage: 'ready' | 'faceoff' | 'play' | 'steal' | 'over'
    revealed: number[]
    bank: number
    strikes: number
    control: string | null
    winner: string | null
    faceoff: OldFaceoff | null
  } | null
}

export function upgrade(saved: unknown): Game {
  if ((saved as Partial<Game>).version === 2) return saved as Game
  const old = saved as OldGame
  const items = old.questions.map(({ id, text, answers }) => ({
    id,
    format: 'feud' as const,
    text,
    entries: answers.map((answer) => ({ text: answer.text, value: answer.points })),
  }))
  const history: Played[] = old.history.map(({ questionId, teams }) => ({ itemId: questionId, format: 'feud', teams }))
  const past = old.round
  const item = items.find((each) => each.id === past?.questionId)
  let round: Game['round'] = null
  if (past && item) {
    round = {
      id: `old-${past.questionId}`,
      item: structuredClone(item),
      teams: past.teams,
      showAt: past.stage === 'ready' ? null : (past.faceoff?.openAt ?? 0),
      control: past.control,
      state: {
        stage: past.stage === 'ready' ? 'faceoff' : past.stage,
        revealed: past.revealed,
        bank: past.bank,
        strikes: past.strikes,
        winner: past.winner,
      },
    }
    // It used to go in the history when it finished. Now it goes in when it starts.
    if (past.stage !== 'over') history.push({ itemId: item.id, format: 'feud', teams: past.teams })
  }
  return {
    version: 2,
    code: old.code,
    scene: old.scene === 'round' && !round ? 'lobby' : old.scene,
    finalText: '',
    teams: old.teams,
    players: old.players,
    items,
    history,
    round,
    buzzer: past?.faceoff && round ? { ...past.faceoff, up: past.stage === 'faceoff' && !past.revealed.length } : null,
    guesses: {},
    // The old steps back don't fit the new shape.
    undo: [],
  }
}
