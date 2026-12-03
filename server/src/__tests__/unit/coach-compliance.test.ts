import { describe, it, expect } from 'vitest'
import { buildWeekCompliance, plannedDays } from '../../utils/coachCompliance.js'

const day = (n: number, kind: string) => ({ day: n, kind, title: '', steps: { warmUp: [], coolDown: [] } })
const weekOf = (week: number) => ({
  week,
  title: '',
  summary: '',
  purpose: '',
  coachNote: '',
  voiceNoteUrl: null,
  tip: '',
  // Four sessions and three rest days.
  days: [day(1, 'run'), day(2, 'rest'), day(3, 'strength'), day(4, 'rest'), day(5, 'run'), day(6, 'community'), day(7, 'rest')],
})
const content = { weeks: [1, 2, 3, 4, 5, 6].map(weekOf) } as any

const base = {
  content,
  stage: 'active' as const,
  expectedWeek: 5,
  openWeek: 5,
  totalWeeks: 6,
  checkinWeeks: [] as number[],
  doneKeys: [] as string[],
}

const all = (week: number) => [1, 3, 5, 6].map((d) => `${week}:${d}`)

describe('plannedDays', () => {
  it('leaves rest days out', () => {
    expect(plannedDays(content, 1)).toEqual([1, 3, 5, 6])
  })

  it('is empty for a week that is not in the content', () => {
    expect(plannedDays(content, 20)).toEqual([])
    expect(plannedDays(null, 1)).toEqual([])
  })
})

describe('buildWeekCompliance', () => {
  it('shows the last four weeks ending at the calendar week', () => {
    const cells = buildWeekCompliance(base)
    expect(cells.map((c) => c.week)).toEqual([2, 3, 4, 5])
    expect(cells[3].state).toBe('current')
  })

  it('starts at week 1 for a new member', () => {
    const cells = buildWeekCompliance({ ...base, expectedWeek: 2, openWeek: 2 })
    expect(cells.map((c) => c.week)).toEqual([1, 2])
  })

  it('marks a finished week done when every session and the check-in are in', () => {
    const cells = buildWeekCompliance({ ...base, doneKeys: all(4), checkinWeeks: [4] })
    expect(cells.find((c) => c.week === 4)?.state).toBe('done')
  })

  it('marks a finished week missed with under half the sessions and no check-in', () => {
    const cells = buildWeekCompliance({ ...base, doneKeys: ['3:1'], checkinWeeks: [] })
    expect(cells.find((c) => c.week === 3)?.state).toBe('missed')
  })

  it('marks a finished week partial in between', () => {
    const onlyCheckin = buildWeekCompliance({ ...base, checkinWeeks: [3] })
    expect(onlyCheckin.find((c) => c.week === 3)?.state).toBe('partial')
    const sessionsNoCheckin = buildWeekCompliance({ ...base, doneKeys: all(3) })
    expect(sessionsNoCheckin.find((c) => c.week === 3)?.state).toBe('partial')
  })

  it('does not count rest days as missed sessions', () => {
    const cells = buildWeekCompliance({ ...base, doneKeys: all(4), checkinWeeks: [4] })
    expect(cells.find((c) => c.week === 4)).toMatchObject({ planned: 4, done: 4 })
  })

  it('shows the current week as frozen while the member is frozen', () => {
    const cells = buildWeekCompliance({ ...base, stage: 'frozen' })
    expect(cells[cells.length - 1].state).toBe('frozen')
  })

  it('shows not open for a registered member', () => {
    const cells = buildWeekCompliance({ ...base, stage: 'registered', expectedWeek: 1, openWeek: 0 })
    expect(cells.map((c) => c.state)).toEqual(['not_open'])
  })

  it('returns nothing when the program has no weeks', () => {
    expect(buildWeekCompliance({ ...base, totalWeeks: 0 })).toEqual([])
  })

  it('never goes past the last week of the program', () => {
    const cells = buildWeekCompliance({ ...base, expectedWeek: 9 })
    expect(cells[cells.length - 1].week).toBe(6)
  })
})
