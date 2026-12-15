/** Turning rows pasted from a spreadsheet into questions whose answers add up to 100. */

export interface Answer {
  text: string
  points: number
}

export interface Question {
  id: string
  text: string
  answers: Answer[]
}

export const ROUND_POINTS = 100
export const MAX_ANSWERS = 10
export const MAX_QUESTIONS = 60
export const QUESTION_LIMIT = 200
export const ANSWER_LIMIT = 60

export function total(answers: Answer[]): number {
  return answers.reduce((sum, answer) => sum + answer.points, 0)
}

/** Scales the points so they come to exactly 100, handing the rounding leftovers to whoever lost the most. */
export function scale(answers: Answer[]): Answer[] {
  const sum = total(answers)
  if (sum <= 0) return answers
  const exact = answers.map((answer) => (answer.points * ROUND_POINTS) / sum)
  const points = exact.map(Math.floor)
  const left = ROUND_POINTS - points.reduce((a, b) => a + b, 0)
  exact
    .map((value, index) => ({ index, lost: value - Math.floor(value) }))
    .sort((a, b) => b.lost - a.lost || a.index - b.index)
    .slice(0, left)
    .forEach(({ index }) => points[index]!++)
  return answers.map((answer, index) => ({ ...answer, points: points[index]! }))
}

/** Biggest answer first, the way the board shows them. Ties keep the order they came in. */
export function rank(answers: Answer[]): Answer[] {
  return [...answers].sort((a, b) => b.points - a.points)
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

function toPoints(cell: string | undefined): number | null {
  const match = /^(\d+(?:\.\d+)?)\s*(?:%|points?|pts?|fans?|votes?)?$/i.exec(cell ?? '')
  return match ? Number(match[1]) : null
}

export interface Parsed {
  questions: Omit<Question, 'id'>[]
  problems: string[]
}

/** Three columns: question, answer, points. The question only needs to be on its first row. */
export function parsePaste(text: string): Parsed {
  const questions: Parsed['questions'] = []
  const problems: string[] = []
  let current: Parsed['questions'][number] | undefined
  cells(text).forEach(([question = '', answer = '', points], index) => {
    const row = index + 1
    if (!question && !answer && !points) return
    const value = toPoints(points)
    if (index === 0 && value === null && /point|score|fans|votes|count/i.test(points ?? '')) return
    if (question) {
      current = questions.find((known) => known.text.toLowerCase() === question.toLowerCase())
      if (!current) {
        current = { text: question.slice(0, QUESTION_LIMIT), answers: [] }
        questions.push(current)
      }
    }
    if (!answer && value === null) return
    if (!current) problems.push(`Row ${row} has an answer but no question above it.`)
    else if (!answer) problems.push(`Row ${row} has points but no answer.`)
    else if (value === null || value <= 0) problems.push(`Row ${row}, "${answer}", needs a number in the third column.`)
    else current.answers.push({ text: answer.slice(0, ANSWER_LIMIT), points: value })
  })
  for (const question of questions) {
    if (!question.answers.length) problems.push(`"${question.text}" has no answers.`)
    if (question.answers.length > MAX_ANSWERS) {
      problems.push(`"${question.text}" has ${question.answers.length} answers. The board fits ${MAX_ANSWERS}.`)
    }
    question.answers = rank(question.answers)
  }
  return { questions, problems }
}
