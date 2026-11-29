import { describe, expect, it } from 'vitest'
import {
  DEFAULT_COHORT_START,
  computeGoalWindow,
  parseStartsLabel,
} from '../../content/finder/goalWindow'
import type { FinderAnswers } from '../../content/finder/types'

describe('parseStartsLabel', () => {
  it('parses Monday 11 January 2027', () => {
    const d = parseStartsLabel('Monday 11 January 2027')
    expect(d?.getFullYear()).toBe(2027)
    expect(d?.getMonth()).toBe(0)
    expect(d?.getDate()).toBe(11)
  })
})

describe('computeGoalWindow', () => {
  it('maps 85 to 70 kg to 24–45 weeks June–November 2027 from cohort start', () => {
    const answers: FinderAnswers = {
      goal: 'lose_fat',
      sex: 'women',
      weightKg: 85,
      goalWeightKg: 70,
    }
    const window = computeGoalWindow(answers, {
      weekCount: 16,
      page: { startsLabel: 'Monday 11 January 2027', startsOn: DEFAULT_COHORT_START },
    })
    expect(window.weeksMin).toBe(24)
    expect(window.weeksMax).toBe(45)
    expect(window.goalLabel).toBe('70 kg')
    expect(window.earliestMonth).toBe('June')
    expect(window.latestMonthYear).toBe('November 2027')
    expect(window.startKg).toBe(85)
    expect(window.halfwayKg).toBe(77.5)
    expect(window.goalKg).toBe(70)
    expect(window.headline).toContain('70 kg')
    expect(window.headline).toContain('June')
    expect(window.headline).toContain('November 2027')
    expect(window.footnote).toContain('24 to 45 weeks')
  })

  it('uses program weekCount for non-fat-loss goals and adds 2 weeks for 2 run days', () => {
    const answers: FinderAnswers = {
      goal: 'longer_race',
      raceDistance: '10k',
      runDays: '2',
    }
    const window = computeGoalWindow(answers, {
      weekCount: 12,
      page: { startsLabel: 'Monday 11 January 2027' },
    })
    expect(window.weeksMin).toBe(14)
    expect(window.weeksMax).toBe(14)
    expect(window.goalLabel).toBe('your first 10K')
  })
})
