import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/programCatalog.js', () => ({
  getPublishedContent: vi.fn(async () => ({ weeks: Array.from({ length: 8 }, (_, i) => ({ week: i + 1 })) })),
}))
vi.mock('../../utils/programBatches.js', async () => {
  const actual = await vi.importActual<typeof import('../../utils/programBatches.js')>('../../utils/programBatches.js')
  return {
    ...actual,
    loadBatches: vi.fn(async () => new Map()),
  }
})

import { query } from '../../config/db.js'
import {
  completedReplies,
  getCoachKpiMonth,
  parseCoachKpiMonth,
  reachingCheckinAt,
  sundaysInMonth,
} from '../../utils/coachKpiDashboard.js'

const MEMBER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const PROGRAM = 'strength'
const NOW = new Date('2027-01-20T12:00:00+03:00')

function mockCoachDb(opts: {
  assigned?: boolean
  paidSignups?: number
  unpaidIgnored?: boolean
  signupSales?: number
  commissions?: number
  enrollments?: Array<{ user_id: string; program: string; status: string; enrolled_at: Date }>
  checkins?: Array<{ user_id: string; program: string; submitted_at: Date }>
  monthCheckins?: Array<{ user_id: string }>
  messages?: Array<{ conversation_id: string; from_member: boolean; created_at: Date; kind: string }>
  sundayEnabled?: boolean
  sundayZoom?: string | null
  occurrences?: Array<{ program_id: string; call_date: string; held_at: Date | null }>
} = {}) {
  const assigned = opts.assigned !== false
  vi.mocked(query).mockImplementation(async (text: string) => {
    const sql = String(text)
    if (sql.includes('FROM coach_program_assignments')) {
      return { rows: assigned ? [{ program_id: PROGRAM, coach_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }] : [] }
    }
    if (sql.includes('FROM signups') && sql.includes('COUNT(*)')) {
      return { rows: [{ n: opts.paidSignups ?? 2 }] }
    }
    if (sql.includes('FROM signups') && sql.includes('SUM(amount)')) {
      return { rows: [{ n: opts.signupSales ?? 4000 }] }
    }
    if (sql.includes('FROM coach_commissions')) {
      return { rows: [{ n: opts.commissions ?? 1200 }] }
    }
    if (sql.includes('FROM program_enrollments')) {
      return {
        rows:
          opts.enrollments ??
          [
            {
              user_id: MEMBER,
              program: PROGRAM,
              status: 'active',
              enrolled_at: new Date('2027-01-02T10:00:00+03:00'),
              batch_id: null,
              freeze_starts_on: null,
              freeze_ends_on: null,
            },
          ],
      }
    }
    if (sql.includes('FROM program_session_progress')) {
      return { rows: [] }
    }
    if (sql.includes('SELECT DISTINCT user_id') && sql.includes('FROM program_checkins')) {
      return { rows: opts.monthCheckins ?? [{ user_id: MEMBER }] }
    }
    if (sql.includes('COUNT(*)::int AS cnt') && sql.includes('FROM program_checkins')) {
      const rows = opts.checkins ?? [{ user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-10T10:00:00+03:00') }]
      return {
        rows: [
          {
            user_id: MEMBER,
            program: PROGRAM,
            cnt: rows.length,
            last_at: rows[rows.length - 1]?.submitted_at ?? null,
          },
        ],
      }
    }
    if (sql.includes('FROM program_checkins')) {
      return {
        rows: (opts.checkins ?? [{ user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-10T10:00:00+03:00') }]).map(
          (row) => ({
            user_id: row.user_id,
            program: row.program,
            submitted_at: row.submitted_at,
          })
        ),
      }
    }
    if (sql.includes('FROM coach_messages')) {
      return { rows: opts.messages ?? [] }
    }
    if (sql.includes('FROM coach_sunday_settings')) {
      return {
        rows: [
          {
            program_id: PROGRAM,
            zoom_link: opts.sundayZoom === undefined ? 'https://zoom.example/coach' : opts.sundayZoom,
            enabled: opts.sundayEnabled ?? true,
          },
        ],
      }
    }
    if (sql.includes('FROM coach_sunday_occurrences')) {
      return { rows: opts.occurrences ?? [] }
    }
    return { rows: [] }
  })
}

beforeEach(() => {
  vi.mocked(query).mockReset()
})

describe('Coaches KPI helpers', () => {
  it('rejects months before January 2027', () => {
    expect(() => parseCoachKpiMonth('2026-12')).toThrow('January 2027')
    expect(parseCoachKpiMonth('2027-01')).toBe('2027-01')
  })

  it('lists Sundays in a month', () => {
    expect(sundaysInMonth('2027-01')).toEqual(['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'])
  })

  it('finds the check-in that first reaches a needed count', () => {
    const times = [
      new Date('2027-01-03T10:00:00+03:00'),
      new Date('2027-01-10T10:00:00+03:00'),
      new Date('2027-01-17T10:00:00+03:00'),
    ]
    expect(reachingCheckinAt(times, 3)?.toISOString()).toBe(new Date('2027-01-17T10:00:00+03:00').toISOString())
    expect(reachingCheckinAt(times, 4)).toBeNull()
  })

  it('does not treat a welcome message as a coach reply', () => {
    const replies = completedReplies([
      { fromMember: true, createdAt: new Date('2027-01-04T10:00:00+03:00') },
      { fromMember: false, createdAt: new Date('2027-01-04T12:00:00+03:00') },
    ])
    expect(replies).toHaveLength(1)
    expect(replies[0].hours).toBe(2)
  })
})

describe('Coaches KPI month', () => {
  it('ignores unpaid sign-ups in the paid member count SQL', async () => {
    mockCoachDb()
    await getCoachKpiMonth('2027-01', NOW)
    const signupSql = vi.mocked(query).mock.calls.map(([sql]) => String(sql)).find((sql) => sql.includes('FROM signups') && sql.includes('COUNT(*)'))
    expect(signupSql).toContain("payment_status = 'paid'")
    expect(signupSql).toContain('COALESCE(amount, 0) > 0')
  })

  it('calculates check-in rate from members still in the program', async () => {
    mockCoachDb()
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(view.headlines.find((row) => row.key === 'checkinRate')?.actual).toBe(100)
    expect(view.stock.find((row) => row.key === 'activeMembers')?.actual).toBe(1)
  })

  it('returns no data for check-in rate when nobody is still in the program', async () => {
    mockCoachDb({ enrollments: [], monthCheckins: [], checkins: [] })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(view.headlines.find((row) => row.key === 'checkinRate')?.noData).toBe(true)
  })

  it('counts halfway and finish only when the reaching check-in is in the month', async () => {
    mockCoachDb({
      checkins: [
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2026-12-20T10:00:00+03:00') },
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2026-12-27T10:00:00+03:00') },
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-05T10:00:00+03:00') },
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-08T10:00:00+03:00') },
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-10T10:00:00+03:00') },
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-12T10:00:00+03:00') },
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-14T10:00:00+03:00') },
        { user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-16T10:00:00+03:00') },
      ],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(view.headlines.find((row) => row.key === 'halfway')?.actual).toBe(1)
    expect(view.headlines.find((row) => row.key === 'finished')?.actual).toBe(1)
  })

  it('returns no data for reply rate when no reply finished, and ignores welcome messages', async () => {
    mockCoachDb({
      messages: [
        {
          conversation_id: 'conv-1',
          from_member: true,
          created_at: new Date('2027-01-04T10:00:00+03:00'),
          kind: 'message',
        },
        {
          conversation_id: 'conv-1',
          from_member: false,
          created_at: new Date('2027-01-04T11:00:00+03:00'),
          kind: 'welcome',
        },
      ],
    })
    const empty = await getCoachKpiMonth('2027-01', NOW)
    expect(empty.headlines.find((row) => row.key === 'replyRate')?.noData).toBe(true)

    mockCoachDb({
      messages: [
        {
          conversation_id: 'conv-1',
          from_member: true,
          created_at: new Date('2027-01-04T10:00:00+03:00'),
          kind: 'message',
        },
        {
          conversation_id: 'conv-1',
          from_member: false,
          created_at: new Date('2027-01-04T11:00:00+03:00'),
          kind: 'welcome',
        },
        {
          conversation_id: 'conv-1',
          from_member: false,
          created_at: new Date('2027-01-04T12:00:00+03:00'),
          kind: 'message',
        },
      ],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(view.headlines.find((row) => row.key === 'replyRate')?.actual).toBe(100)
  })

  it('counts held Sundays only after they start, and skips disabled programs', async () => {
    mockCoachDb({
      occurrences: [
        { program_id: PROGRAM, call_date: '2027-01-03', held_at: new Date('2027-01-03T20:10:00+03:00') },
        { program_id: PROGRAM, call_date: '2027-01-10', held_at: null },
      ],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    const sunday = view.headlines.find((row) => row.key === 'sundayHeld')
    expect(sunday?.held).toBe(1)
    expect(sunday?.started).toBe(3)

    mockCoachDb({ sundayEnabled: false, occurrences: [{ program_id: PROGRAM, call_date: '2027-01-03', held_at: new Date() }] })
    const skipped = await getCoachKpiMonth('2027-01', NOW)
    expect(skipped.headlines.find((row) => row.key === 'sundayHeld')?.started).toBe(0)
  })

  it('keeps reversed commissions out of payout share', async () => {
    mockCoachDb({ signupSales: 4000, commissions: 1200 })
    await getCoachKpiMonth('2027-01', NOW)
    const commissionSql = vi.mocked(query).mock.calls.map(([sql]) => String(sql)).find((sql) => sql.includes('FROM coach_commissions'))
    expect(commissionSql).toContain("status IN ('pending', 'approved', 'paid')")
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(view.stock.find((row) => row.key === 'payoutShare')?.actual).toBe(30)
  })

  it('still counts sales when no coach is assigned, and marks coach-care headlines as no data', async () => {
    mockCoachDb({ assigned: false, paidSignups: 3, signupSales: 6000 })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(view.headlines.find((row) => row.key === 'newPaidMembers')?.actual).toBe(3)
    expect(view.stock.find((row) => row.key === 'programSales')?.actual).toBe(6000)
    expect(view.headlines.find((row) => row.key === 'checkinRate')?.noData).toBe(true)
    expect(view.headlines.find((row) => row.key === 'replyRate')?.noData).toBe(true)
    expect(view.stock.find((row) => row.key === 'activeMembers')?.noData).toBe(true)
  })
})
