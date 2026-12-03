import { describe, it, expect } from 'vitest'
import type { WeekCell } from '../../utils/coachCompliance.js'
import { computeFlags, type FlagInput } from '../../utils/memberFlags.js'

const NOW = new Date('2026-11-10T09:00:00Z')
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 60 * 60 * 1000)
const daysAgo = (d: number) => hoursAgo(d * 24)

const cell = (week: number, state: WeekCell['state'], done = 4, checkedIn = true): WeekCell => ({
  week,
  planned: 4,
  done,
  checkedIn,
  state,
})

const healthy: FlagInput = {
  stage: 'active',
  quiet: false,
  expectedWeek: 3,
  currentWeek: 3,
  weeks: [cell(1, 'done'), cell(2, 'done'), cell(3, 'current', 1, false)],
  hasOpenPainFlag: false,
  waitingSince: null,
  lastCoachMessageAt: daysAgo(1),
  enrolledAt: daysAgo(30),
  now: NOW,
}

const codes = (input: Partial<FlagInput>) => computeFlags({ ...healthy, ...input }).flags.map((f) => f.code)

describe('computeFlags', () => {
  it('flags nothing for a member who is on track', () => {
    expect(computeFlags(healthy)).toEqual({ red: 0, orange: 0, flags: [] })
  })

  it('flags red for a member who dropped', () => {
    expect(codes({ stage: 'dropped' })).toContain('dropped')
  })

  it('flags red after two finished weeks in a row with no check-in', () => {
    const weeks = [cell(1, 'done'), cell(2, 'missed', 0, false), cell(3, 'missed', 0, false), cell(4, 'current', 0, false)]
    expect(codes({ weeks, expectedWeek: 4, currentWeek: 2 })).toContain('missed_checkins')
  })

  it('does not flag one missed check-in as red', () => {
    const weeks = [cell(1, 'done'), cell(2, 'done'), cell(3, 'partial', 3, false), cell(4, 'current', 0, false)]
    expect(codes({ weeks, expectedWeek: 4, currentWeek: 4 })).not.toContain('missed_checkins')
  })

  it('flags red for an open pain flag', () => {
    expect(codes({ hasOpenPainFlag: true })).toContain('pain_flag')
  })

  it('flags red when a member message has waited over six hours', () => {
    expect(codes({ waitingSince: hoursAgo(7) })).toContain('reply_overdue')
    expect(codes({ waitingSince: hoursAgo(2) })).not.toContain('reply_overdue')
  })

  it('flags orange for a quiet member', () => {
    expect(computeFlags({ ...healthy, quiet: true })).toMatchObject({ red: 0, orange: 1 })
  })

  it('flags orange when behind the calendar by a week', () => {
    expect(codes({ expectedWeek: 4, currentWeek: 3 })).toContain('behind')
  })

  it('flags orange for under half the sessions in the last finished week', () => {
    const weeks = [cell(1, 'done'), cell(2, 'partial', 1, true), cell(3, 'current', 0, false)]
    expect(codes({ weeks })).toContain('low_sessions')
  })

  it('flags orange when the coach has not messaged for a week', () => {
    expect(codes({ lastCoachMessageAt: daysAgo(8) })).toContain('not_messaged')
    expect(codes({ lastCoachMessageAt: null, enrolledAt: daysAgo(10) })).toContain('not_messaged')
    expect(codes({ lastCoachMessageAt: null, enrolledAt: daysAgo(2) })).not.toContain('not_messaged')
  })

  it('never flags a finished member', () => {
    expect(
      computeFlags({ ...healthy, stage: 'finished', hasOpenPainFlag: true, waitingSince: hoursAgo(30), quiet: true })
    ).toEqual({ red: 0, orange: 0, flags: [] })
  })

  it('does not give orange flags to frozen or registered members, but keeps red ones', () => {
    expect(codes({ stage: 'frozen', quiet: true, lastCoachMessageAt: daysAgo(20) })).toEqual([])
    expect(codes({ stage: 'registered', hasOpenPainFlag: true })).toEqual(['pain_flag'])
  })

  it('counts red and orange separately', () => {
    const result = computeFlags({ ...healthy, hasOpenPainFlag: true, quiet: true, expectedWeek: 5 })
    expect(result.red).toBe(1)
    expect(result.orange).toBeGreaterThanOrEqual(2)
  })
})
