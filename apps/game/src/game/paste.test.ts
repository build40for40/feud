import { describe, expect, it } from 'vitest'

import { scale, total } from './formats/feud'
import { readNumber, showAverage, showNumber } from './numbers'
import { parsePaste } from './paste'

describe('numbers', () => {
  it('reads what people type in sheets', () => {
    const read = (text: string) => readNumber(text)?.value
    expect(['880', '1,234.5', '£2.9bn', '$ 5 million', '327 episodes', '880+', '8.7/10', '-4', '.5', '40%'].map(read)).toEqual([880, 1234.5, 2.9e9, 5e6, 327, 880, 8.7, -4, 0.5, 40])
    expect(['', 'lots', '7 or 8', '1,5', '1.2.3'].map(read)).toEqual([undefined, undefined, undefined, undefined, undefined])
  })

  it('shows them the way they were written', () => {
    expect(showNumber(readNumber('£2.9bn')!)).toBe('£2.9bn')
    expect(showNumber(readNumber('2900000')!)).toBe('2,900,000')
    expect([showAverage(8.666), showAverage(880.44), showAverage(12345.6)]).toEqual(['8.67', '880.4', '12,346'])
  })
})

describe('scale', () => {
  it('always lands on exactly 100', () => {
    const entries = (...points: number[]) => points.map((value, index) => ({ text: `A${index}`, value }))
    expect(scale(entries(20, 19, 6, 5)).map((each) => each.value)).toEqual([40, 38, 12, 10])
    for (const points of [[1, 1, 1], [7, 5, 3, 2, 2, 1], [29, 3], [13]]) expect(total(scale(entries(...points)))).toBe(100)
  })
})

describe('parsePaste', () => {
  it('builds a mixed running order in sheet order', () => {
    const { drafts, problems } = parsePaste(
      [
        'Format\tQuestion\tAnswer\tNumber',
        'Feud\tDesert island?\tSpock\t20',
        '\t\tThe Doctor\t19',
        '\t\tRipley\t11',
        '\tToo fanatical?\tAll of them\t100',
        'Danger\tMost episodes?\tDoctor Who\t880+',
        '\t\tSmallville\t217',
        'Climb\tBest rated?\tAlien\t8.5',
        '\t\t\t',
        'Final\t\t\t',
        'Average\tHow many Doctors?\t\t15',
        '\tHow many Enterprises?\t\t1,234',
        'Freestyle\tSing a theme tune\t\t',
      ].join('\n'),
    )
    expect(problems).toEqual([])
    expect(drafts.map((draft) => draft.format)).toEqual(['feud', 'feud', 'danger', 'danger', 'final', 'average', 'average', 'freestyle'])
    expect(drafts[0]).toMatchObject({ entries: [{ text: 'Spock', value: 40 }, { value: 38 }, { value: 22 }] })
    expect(drafts[2]).toMatchObject({ trap: true, entries: [{ value: 880, shown: '880+' }, { value: 217 }] })
    expect(drafts[3]).toMatchObject({ trap: false })
    expect(drafts[6]).toMatchObject({ text: 'How many Enterprises?', answer: { value: 1234 } })
  })

  it('works without a header, and with the format and question on every row', () => {
    const { drafts } = parsePaste('Danger\tQ?\tA\t1\nDanger\tQ?\tB\t2\nAverage\tHow many?\t\t7')
    expect(drafts).toHaveLength(2)
    expect(drafts[0]).toMatchObject({ entries: [{ text: 'A' }, { text: 'B' }] })
  })

  it('still reads the first version, three columns of Feud', () => {
    const { drafts, problems, notes } = parsePaste('Question\tAnswer\tFans\nDesert island?\tRipley\t12\n\tSpock\t28\n\nToo fanatical?\tAll of them\t100\n')
    expect(problems).toEqual([])
    expect(drafts.map((draft) => draft.format)).toEqual(['feud', 'feud'])
    expect(drafts[0]).toMatchObject({ entries: [{ text: 'Spock', value: 70 }, { text: 'Ripley', value: 30 }] })
    expect(notes[0]).toContain('added up to 40')
    expect(parsePaste('"Who, exactly?",Spock,60\n,"Khan, the first",40').drafts[0]).toMatchObject({ text: 'Who, exactly?', entries: [{}, { text: 'Khan, the first' }] })
  })

  it('says which row is wrong', () => {
    const problem = (text: string) => parsePaste(text).problems[0]
    expect(problem('Fued\tQ?\tA\t1')).toContain('"Fued"')
    expect(problem('Feud\tQ?\tSpock\tlots')).toContain('Row 1')
    expect(problem('\t\tSpock\t4')).toContain('no question')
    expect(problem('Average\tHow many?\t\t')).toContain('needs a number')
    expect(problem('Danger\tWhich?\t\t')).toContain('no answers')
    expect(problem(`Danger\tQ?\tA\t1${'\n\t\tB\t1'.repeat(10)}`)).toContain('11 answers')
  })
})
