/** The host remote half of each format. */

import type { Component } from 'vue'

import type { FormatId } from '../game/formats'
import AverageRemote from './AverageRemote.vue'
import DangerRemote from './DangerRemote.vue'
import FeudRemote from './FeudRemote.vue'
import FreestyleRemote from './FreestyleRemote.vue'

export const REMOTES: Record<FormatId, Component> = { feud: FeudRemote, danger: DangerRemote, average: AverageRemote, freestyle: FreestyleRemote }
