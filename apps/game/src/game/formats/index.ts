import { average } from './average'
import type { AverageItem, AverageMove, AverageState, AverageView } from './average'
import { danger } from './danger'
import type { DangerItem, DangerMove, DangerState, DangerView } from './danger'
import { feud } from './feud'
import type { FeudItem, FeudMove, FeudState, FeudView } from './feud'
import type { Format } from './format'
import { freestyle } from './freestyle'
import type { FreestyleItem, FreestyleMove, FreestyleState, FreestyleView } from './freestyle'

export type RoundItem = FeudItem | DangerItem | AverageItem | FreestyleItem
export type FormatId = RoundItem['format']
export type FormatState = FeudState | DangerState | AverageState | FreestyleState
export type FormatMove = FeudMove | DangerMove | AverageMove | FreestyleMove
export type FormatView = FeudView | DangerView | AverageView | FreestyleView

/** The engine only ever pairs a format with its own item and state, so it can treat them all alike. */
export type AnyFormat = Format<RoundItem, FormatState, FormatMove, FormatView>

export const FORMATS = { feud, danger, average, freestyle } as unknown as Record<FormatId, AnyFormat>
export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[]

/** What to call a round. The climb is a danger board with its trap turned off. */
export const nameOf = (item: RoundItem) => (item.format === 'danger' && !item.trap ? 'The climb' : FORMATS[item.format].label)
