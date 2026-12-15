/** The big screen half of each format. */

import type { Component } from 'vue'

import type { FormatId } from '../game/formats'
import AverageBoard from './AverageBoard.vue'
import DangerBoard from './DangerBoard.vue'
import FeudBank from './FeudBank.vue'
import FeudBoard from './FeudBoard.vue'
import FeudFoot from './FeudFoot.vue'
import FreestyleBoard from './FreestyleBoard.vue'

export const BOARDS: Record<FormatId, { board: Component; /** Sits in the window over the board. */ bank?: Component; foot?: Component; /** The board shows the words itself, so leave the question bar out. */ ownTitle?: boolean }> = {
  feud: { board: FeudBoard, bank: FeudBank, foot: FeudFoot },
  danger: { board: DangerBoard },
  average: { board: AverageBoard },
  freestyle: { board: FreestyleBoard, ownTitle: true },
}
