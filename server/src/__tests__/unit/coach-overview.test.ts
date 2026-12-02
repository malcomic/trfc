import { describe, it, expect, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { checkinCounts, isNewThisWeek, isNotMessagedLately } from '../../controllers/coachOverviewController.js'
import { placesFromRoster, summarizeRoster, type RosterMember } from '../../utils/coachRoster.js'
import { describeDay } from '../../utils/nairobiDate.js'

const NOW = new Date('2026-11-10T09:00:00Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000)

function member(overrides: Partial<RosterMember> = {}): RosterMember {
  return {
    userId: 'u1',
    name: 'Amina',
    gender: 'woman',
    programId: 'foundations',
    stage: 'active',
    quiet: false,
    daysSinceActivity: 0,
    enrolledAt: daysAgo(30),
    lastCheckinAt: null,
    lastCoachMessageAt: null,
    openWeek: 1,
    graduated: false,
    ...overrides,
  } as RosterMember
}

describe('isNotMessagedLately', () => {
  it('flags active members the coach has not written to for a week', () => {
    expect(isNotMessagedLately(member({ lastCoachMessageAt: daysAgo(8) }), NOW)).toBe(true)
    expect(isNotMessagedLately(member({ lastCoachMessageAt: daysAgo(2) }), NOW)).toBe(false)
  })

  it('counts from the join date when the coach never wrote', () => {
    expect(isNotMessagedLately(member({ enrolledAt: daysAgo(10) }), NOW)).toBe(true)
    expect(isNotMessagedLately(member({ enrolledAt: daysAgo(3) }), NOW)).toBe(false)
  })

  it('ignores members who are not active', () => {
    expect(isNotMessagedLately(member({ stage: 'frozen', enrolledAt: daysAgo(30) }), NOW)).toBe(false)
    expect(isNotMessagedLately(member({ stage: 'dropped', enrolledAt: daysAgo(30) }), NOW)).toBe(false)
  })
})

describe('isNewThisWeek', () => {
  it('is true for people who joined in the last 7 days and still hold a place', () => {
    expect(isNewThisWeek(member({ enrolledAt: daysAgo(2) }), NOW)).toBe(true)
    expect(isNewThisWeek(member({ enrolledAt: daysAgo(9) }), NOW)).toBe(false)
    expect(isNewThisWeek(member({ enrolledAt: daysAgo(2), stage: 'dropped' }), NOW)).toBe(false)
  })
})

describe('checkinCounts', () => {
  it('counts active members in an open week and who sent a check-in in the last 7 days', () => {
    const counts = checkinCounts(
      [
        member({ userId: 'a', lastCheckinAt: daysAgo(3) }),
        member({ userId: 'b', lastCheckinAt: daysAgo(12) }),
        member({ userId: 'c' }),
        member({ userId: 'd', openWeek: 0 }),
        member({ userId: 'e', stage: 'frozen' }),
        member({ userId: 'f', graduated: true }),
      ],
      NOW
    )
    expect(counts).toEqual({ due: 3, done: 1 })
  })
})

describe('roster summaries', () => {
  const roster = [
    member({ userId: 'a', programId: 'p1', gender: 'woman' }),
    member({ userId: 'b', programId: 'p1', gender: 'man', quiet: true }),
    member({ userId: 'c', programId: 'p2', gender: null, stage: 'registered' }),
    member({ userId: 'd', programId: 'p2', gender: 'man', stage: 'dropped' }),
    member({ userId: 'e', programId: 'p2', gender: 'woman', stage: 'finished' }),
  ]

  it('counts stages, genders and quiet members', () => {
    const counts = summarizeRoster(roster)
    expect(counts.total).toBe(5)
    expect(counts.byStage).toEqual({ registered: 1, active: 2, frozen: 0, finished: 1, dropped: 1 })
    expect(counts.byGender).toEqual({ woman: 2, man: 2, unknown: 1 })
    expect(counts.quiet).toBe(1)
  })

  it('only active and registered members use a place, out of 70', () => {
    const places = placesFromRoster(roster)
    expect(places.limit).toBe(70)
    expect(places.used).toBe(3)
    expect(places.byProgram).toEqual({ p1: 2, p2: 1 })
  })
})

describe('describeDay', () => {
  it('writes a day for people', () => {
    expect(describeDay('2026-12-12')).toBe('Saturday 12 December')
  })

  it('returns the input when it is not a day', () => {
    expect(describeDay('soon')).toBe('soon')
  })
})
