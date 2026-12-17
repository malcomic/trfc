import { describe, it, expect, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import {
  checkinCounts,
  isNewThisWeek,
  isNotMessagedLately,
  isPhaseEnding,
  overdueReplies,
  painFlagMembers,
} from '../../controllers/coachOverviewController.js'
import { groupPostsProgress } from '../../utils/coachWeek.js'
import { buildActivitySeries, mondayOf, weekStarts } from '../../utils/coachActivity.js'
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

describe('isPhaseEnding', () => {
  const TODAY = '2026-11-10'
  const base = { totalWeeks: 8, expectedWeek: 3 }

  it('is true in the last two weeks of the program', () => {
    expect(isPhaseEnding(member({ ...base, expectedWeek: 7 }), TODAY)).toBe(true)
    expect(isPhaseEnding(member({ ...base, expectedWeek: 8 }), TODAY)).toBe(true)
    expect(isPhaseEnding(member({ ...base, expectedWeek: 6 }), TODAY)).toBe(false)
  })

  it('is true within 14 days of graduation', () => {
    const batch = (graduationDate: string) => ({ graduationDate }) as any
    expect(isPhaseEnding(member({ ...base, batch: batch('2026-11-20') }), TODAY)).toBe(true)
    expect(isPhaseEnding(member({ ...base, batch: batch('2026-12-20') }), TODAY)).toBe(false)
    expect(isPhaseEnding(member({ ...base, batch: batch('2026-11-01') }), TODAY)).toBe(false)
  })

  it('leaves out members who are not active, finished or in a program with no weeks', () => {
    expect(isPhaseEnding(member({ ...base, expectedWeek: 8, stage: 'frozen' }), TODAY)).toBe(false)
    expect(isPhaseEnding(member({ ...base, expectedWeek: 8, graduated: true }), TODAY)).toBe(false)
    expect(isPhaseEnding(member({ totalWeeks: 0, expectedWeek: 1 }), TODAY)).toBe(false)
  })
})

describe('overdueReplies', () => {
  const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 60 * 60 * 1000)

  it('lists members waiting longer than the reply target, longest wait first', () => {
    const list = overdueReplies(
      [
        member({ userId: 'fresh', waitingSince: hoursAgo(2) } as any),
        member({ userId: 'late', waitingSince: hoursAgo(8) } as any),
        member({ userId: 'later', waitingSince: hoursAgo(30) } as any),
        member({ userId: 'none', waitingSince: null } as any),
      ],
      NOW
    )
    expect(list.map((m) => m.userId)).toEqual(['later', 'late'])
  })
})

describe('activity series', () => {
  it('finds the Monday of a week', () => {
    expect(mondayOf('2026-11-10')).toBe('2026-11-09')
    expect(mondayOf('2026-11-09')).toBe('2026-11-09')
    expect(mondayOf('2026-11-15')).toBe('2026-11-09')
  })

  it('lists eight Mondays ending with this week', () => {
    const starts = weekStarts('2026-11-10')
    expect(starts).toHaveLength(8)
    expect(starts[7]).toBe('2026-11-09')
    expect(starts[0]).toBe('2026-09-21')
  })

  it('fills weeks with no data with zeros and joins the workouts and sign-ins', () => {
    const starts = weekStarts('2026-11-10', 3)
    const series = buildActivitySeries(
      starts,
      new Map([['2026-11-02', 12]]),
      [{ weekStart: '2026-11-02', members: 4, activeDays: 9 }],
      '2026-10-20',
      '2026-11-10'
    )
    expect(series.weeks).toEqual([
      { weekStart: '2026-10-26', workouts: 0, signedInMembers: 0, activeDays: 0 },
      { weekStart: '2026-11-02', workouts: 12, signedInMembers: 4, activeDays: 9 },
      { weekStart: '2026-11-09', workouts: 0, signedInMembers: 0, activeDays: 0 },
    ])
  })

  it('shows the sign-ins line only once 14 days of log exist', () => {
    const starts = weekStarts('2026-11-10', 2)
    expect(buildActivitySeries(starts, new Map(), [], null, '2026-11-10').showSignIns).toBe(false)
    expect(buildActivitySeries(starts, new Map(), [], '2026-11-10', '2026-11-10').showSignIns).toBe(false)
    expect(buildActivitySeries(starts, new Map(), [], '2026-11-01', '2026-11-10').showSignIns).toBe(false)
    expect(buildActivitySeries(starts, new Map(), [], '2026-10-27', '2026-11-10').showSignIns).toBe(true)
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

describe('painFlagMembers', () => {
  it('returns only members with an open pain flag', () => {
    const rows = painFlagMembers([
      member({ userId: 'a', openPainFlag: true }),
      member({ userId: 'b', openPainFlag: false }),
      member({ userId: 'c', openPainFlag: true }),
    ])
    expect(rows.map((m) => m.userId)).toEqual(['a', 'c'])
  })
})

describe('groupPostsProgress on overview', () => {
  it('matches the My week posts shape', () => {
    expect(groupPostsProgress(1, 3)).toEqual({ count: 1, target: 3, remaining: 2, met: false })
    expect(groupPostsProgress(3, 3).met).toBe(true)
  })
})
