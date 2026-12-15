import type { Action } from '../game/engine'
import type { FormatMove } from '../game/formats'
import type { View } from '../game/protocol'
import { STYLES } from '../game/styles'

/** What every remote gets. */
export interface RemoteProps {
  view: View
  act: (action: Action) => void
}

export const teamOf = (view: View, id: string | null | undefined) => view.teams.find((team) => team.id === id) ?? null

export const chip = (view: View, id: string | null | undefined) => {
  const team = teamOf(view, id)
  return team ? { background: STYLES[team.style].solid, borderColor: STYLES[team.style].solid, color: '#fff' } : {}
}

export const mover =
  (props: RemoteProps) =>
  (move: FormatMove) =>
    props.act({ do: 'move', move })
