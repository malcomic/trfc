import { describe, it, expect, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/programCatalog.js', () => ({ getPublishedContent: vi.fn(), findProgram: vi.fn() }))

import { buildWins, parseWinKey, type WinMember } from '../../utils/coachWins.js'

const NOW = new Date('2026-11-10T09:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000)

const day = (n: number, kind: string) => ({ day: n, kind, title: '', steps: { warmUp: [], coolDown: [] } })
const content = {
  weeks: [1, 2, 3, 4].map((week) => ({
    week,
    days: [day(1, 'run'), day(2, 'rest'), day(3, 'strength')],
  })),
} as any

function member(overrides: Partial<WinMember> = {}): WinMember {
  return {
    userId: 'u1',
    userName: 'Amina',
    programId: 'foundations',
    programName: 'Foundations',
    enrolledAt: daysAgo(60),
    totalWeeks: 4,
    checkins: [],
    sessions: [],
    content,
    ...overrides,
  }
}

const types = (members: WinMember[], replied: string[] = []) =>
  buildWins(members, NOW, new Set(replied)).map((w) => w.type)

describe('buildWins', () => {
  it('shows a member who joined in the last two weeks', () => {
    expect(types([member({ enrolledAt: daysAgo(3) })])).toEqual(['joined'])
    expect(types([member({ enrolledAt: daysAgo(30) })])).toEqual([])
  })

  it('shows the first finished session', () => {
    const wins = buildWins(
      [member({ sessions: [{ week: 1, day: 1, at: daysAgo(2) }, { week: 1, day: 3, at: daysAgo(1) }] })],
      NOW
    )
    expect(wins.filter((w) => w.type === 'first_session')).toHaveLength(1)
    expect(wins.find((w) => w.type === 'first_session')?.at).toEqual(daysAgo(2))
  })

  it('does not show a first session that was long ago', () => {
    expect(types([member({ sessions: [{ week: 1, day: 1, at: daysAgo(40) }] })])).toEqual([])
  })

  it('shows a sent check-in', () => {
    const wins = buildWins([member({ checkins: [{ week: 2, at: daysAgo(1) }] })], NOW)
    expect(wins).toMatchObject([{ type: 'checkin', week: 2, key: 'checkin:foundations:u1:2' }])
  })

  it('shows a full week of sessions, rest days left out', () => {
    const sessions = [
      { week: 2, day: 1, at: daysAgo(3) },
      { week: 2, day: 3, at: daysAgo(2) },
    ]
    const wins = buildWins([member({ sessions })], NOW)
    expect(wins.find((w) => w.type === 'full_week')).toMatchObject({ week: 2, at: daysAgo(2) })
  })

  it('does not show a week with a session missing', () => {
    expect(types([member({ sessions: [{ week: 2, day: 1, at: daysAgo(3) }] })])).not.toContain('full_week')
  })

  it('shows a streak instead of a plain check-in from three in a row', () => {
    const checkins = [
      { week: 1, at: daysAgo(30) },
      { week: 2, at: daysAgo(20) },
      { week: 3, at: daysAgo(1) },
    ]
    const wins = buildWins([member({ checkins })], NOW)
    expect(wins.map((w) => w.type)).toEqual(['streak'])
    expect(wins[0].streak).toBe(3)
  })

  it('shows finishing the program', () => {
    const checkins = [1, 2, 3, 4].map((week) => ({ week, at: daysAgo(10 - week * 2) }))
    expect(types([member({ checkins })])).toContain('finished')
  })

  it('drops a win the coach has replied to', () => {
    const m = member({ checkins: [{ week: 2, at: daysAgo(1) }] })
    expect(types([m], ['checkin:foundations:u1:2'])).toEqual([])
  })

  it('lists the newest wins first and stops at the limit', () => {
    const members = ['a', 'b', 'c'].map((id, i) =>
      member({ userId: id, enrolledAt: daysAgo(i + 1) })
    )
    const wins = buildWins(members, NOW, new Set(), 2)
    expect(wins.map((w) => w.userId)).toEqual(['a', 'b'])
  })
})

describe('parseWinKey', () => {
  it('reads keys with and without a week', () => {
    expect(parseWinKey('joined:foundations:u1')).toEqual({ type: 'joined', programId: 'foundations', userId: 'u1', week: null })
    expect(parseWinKey('checkin:foundations:u1:3')).toEqual({ type: 'checkin', programId: 'foundations', userId: 'u1', week: 3 })
  })

  it('rejects anything else', () => {
    expect(parseWinKey('nonsense')).toBeNull()
    expect(parseWinKey('joined:foundations')).toBeNull()
    expect(parseWinKey('checkin:foundations:u1:x')).toBeNull()
    expect(parseWinKey(5)).toBeNull()
  })
})
