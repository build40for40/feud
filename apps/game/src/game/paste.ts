/** Turning rows pasted from a spreadsheet into a running order. */

import type { Item } from './engine'
import { FORMATS } from './formats'
import { ROUND_POINTS, fit, rank, total } from './formats/feud'
import { ENTRY_LIMIT, MAX_ENTRIES, TEXT_LIMIT } from './formats/format'
import { readNumber } from './numbers'

/** An item that hasn't been given an id yet. */
export type Draft = Item extends infer Each ? (Each extends Item ? Omit<Each, 'id'> : never) : never

const WORDS: Record<string, { format: Item['format']; trap?: boolean }> = {
  feud: { format: 'feud' },
  danger: { format: 'danger', trap: true },
  'danger board': { format: 'danger', trap: true },
  climb: { format: 'danger', trap: false },
  'the climb': { format: 'danger', trap: false },
  average: { format: 'average' },
  'team average': { format: 'average' },
  freestyle: { format: 'freestyle' },
  final: { format: 'final' },
  'the final': { format: 'final' },
}

/** Splits pasted cells, including quoted cells with commas or line breaks inside. */
export function cells(text: string): string[][] {
  const separator = text.includes('\t') ? '\t' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && cell === '') quoted = true
    else if (char === separator) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      rows.push([...row, cell])
      row = []
      cell = ''
    } else cell += char
  }
  if (cell || row.length) rows.push([...row, cell])
  return rows.map((columns) => columns.map((value) => value.replace(/\s+/g, ' ').trim()))
}

export interface Parsed {
  drafts: Draft[]
  problems: string[]
  /** Things that were changed on the way in. */
  notes: string[]
}

function isHeader(row: string[]) {
  const filled = row.filter(Boolean)
  return row[0]?.toLowerCase() === 'format' || (filled.length > 1 && /^(number|points?|score|fans|votes|count)s?$/i.test(filled[filled.length - 1]!))
}

/**
 * Four columns: format, question, answer, number. Format and question can be left blank until they change.
 * The first version's three columns (question, answer, points) still work, and always mean Feud.
 */
export function parsePaste(text: string): Parsed {
  const all = cells(text)
  const problems: string[] = []
  const first = all.findIndex((row) => row.some(Boolean))
  const header = first >= 0 && isHeader(all[first]!) ? first : -1
  const wide = all.some((row, index) => {
    if (index === header) return row[0]?.toLowerCase() === 'format'
    return !!row[3] || (row[0] ?? '').toLowerCase() in WORDS
  })

  const drafts: Draft[] = []
  let kind = WORDS.feud!
  let current: Draft | null = null
  /** Averages that have been given their number, or already told off for a bad one. */
  const answered = new Set<Draft>()
  const notes: string[] = []

  all.forEach((cellsInRow, index) => {
    if (index === header || !cellsInRow.some(Boolean)) return
    const row = index + 1
    const [format = '', question = '', answer = '', number = ''] = wide ? cellsInRow : ['', ...cellsInRow]

    const named = format ? WORDS[format.toLowerCase()] : undefined
    if (format && !named) {
      problems.push(`Row ${row}: "${format}" isn't a kind of round. Use Feud, Danger, Climb, Average, Freestyle or Final.`)
      current = null
      return
    }
    const changed = !!named && (named.format !== kind.format || named.trap !== kind.trap)
    if (named) kind = named

    const same = !changed && current?.text.toLowerCase() === question.toLowerCase()
    const starts = kind.format === 'final' ? !!named : question ? !same || (!!current && kind.format === 'average' && answered.has(current)) : changed
    if (starts) {
      const words = question.slice(0, TEXT_LIMIT)
      if (kind.format === 'final') current = { format: 'final', text: words || 'The final' }
      else {
        current = { ...FORMATS[kind.format].blank(), text: words } as Draft
        if (current.format === 'danger') current.trap = kind.trap !== false
        if (!words) problems.push(`Row ${row} starts a ${FORMATS[kind.format].label} round with no question.`)
      }
      drafts.push(current)
    }
    if (!answer && !number) return
    if (!current) {
      problems.push(`Row ${row} has an answer but no question above it.`)
      return
    }

    const amount = readNumber(number)
    if (current.format === 'feud' || current.format === 'danger') {
      if (!answer) problems.push(`Row ${row} has a number but no answer.`)
      else if (!amount || (current.format === 'feud' && amount.value <= 0)) problems.push(`Row ${row}, "${answer}", needs a number.`)
      else current.entries.push({ text: answer.slice(0, ENTRY_LIMIT), ...amount })
    } else if (current.format === 'average') {
      if (!amount) problems.push(`Row ${row}: "${current.text}" needs a number for its answer.`)
      else current.answer = amount
      answered.add(current)
    }
  })

  drafts.forEach((draft, index) => {
    if (draft.format === 'feud' || draft.format === 'danger') {
      if (!draft.entries.length) problems.push(`"${draft.text}" has no answers.`)
      if (draft.entries.length > MAX_ENTRIES) problems.push(`"${draft.text}" has ${draft.entries.length} answers. The board fits ${MAX_ENTRIES}.`)
    }
    if (draft.format === 'average' && !answered.has(draft)) problems.push(`"${draft.text}" needs a number for its answer.`)
    if (draft.format === 'feud') {
      const sum = total(draft.entries)
      if (draft.entries.length && sum !== ROUND_POINTS) notes.push(`"${draft.text}" added up to ${sum}, so it's been scaled to ${ROUND_POINTS}.`)
      drafts[index] = { ...draft, entries: rank(fit(draft.entries)) }
    }
  })
  return { drafts, problems, notes }
}
