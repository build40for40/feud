import { describe, expect, it } from 'vitest'

import { parsePaste, scale, total } from './questions'

const answers = (...points: number[]) => points.map((value, index) => ({ text: `A${index}`, points: value }))

describe('scale', () => {
  it('always lands on exactly 100', () => {
    expect(scale(answers(20, 19, 6, 5)).map((each) => each.points)).toEqual([40, 38, 12, 10])
    for (const points of [[1, 1, 1], [7, 5, 3, 2, 2, 1], [29, 3], [13]]) expect(total(scale(answers(...points)))).toBe(100)
  })
})

describe('parsePaste', () => {
  it('reads sheet rows with a header, blank question cells and any number of answers', () => {
    const { questions, problems } = parsePaste(
      'Question\tAnswer\tPoints\nDesert island?\tRipley\t12\n\tSpock\t40\n\tThe Doctor\t38 points\n\tData\t10%\n\nToo fanatical?\tAll of them\t100\n',
    )
    expect(problems).toEqual([])
    expect(questions.map((question) => question.answers.length)).toEqual([4, 1])
    expect(questions[0]!.answers[0]).toEqual({ text: 'Spock', points: 40 })
  })

  it('accepts the question repeated on every row, and quoted commas', () => {
    const { questions } = parsePaste('"Who, exactly?",Spock,60\n"Who, exactly?","Khan, the first",40')
    expect(questions).toEqual([{ text: 'Who, exactly?', answers: [{ text: 'Spock', points: 60 }, { text: 'Khan, the first', points: 40 }] }])
  })

  it('says which row is wrong', () => {
    expect(parsePaste('Q?\tSpock\tlots').problems[0]).toContain('Row 1')
    expect(parsePaste('\tSpock\t4').problems[0]).toContain('no question')
    expect(parsePaste(`Q?\tA\t1${'\n\tB\t1'.repeat(10)}`).problems[0]).toContain('11 answers')
  })
})
