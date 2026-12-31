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
import { getCoachKpiMonth } from '../../utils/coachKpiDashboard.js'
import { coachKpiColour, getCoachKpiSplit, saveCoachKpiTargets } from '../../utils/coachKpiPhase2.js'
import { loadKpiChanges, saveKpiTargets } from '../../utils/kpiPhase2.js'

const MEMBER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const COACH = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const PROGRAM = 'strength'
const OTHER = 'endurance'
const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const NOW = new Date('2027-01-20T12:00:00+03:00')

type Enrollment = {
  user_id: string
  program: string
  status: string
  enrolled_at: Date
  freeze_starts_on?: string | null
  freeze_ends_on?: string | null
}

function mockPhase2Db(opts: {
  assigned?: Array<{ program_id: string; coach_id: string }>
  enrollments?: Enrollment[]
  checkins?: Array<{ user_id: string; program: string; submitted_at: Date }>
  sessionsCompleted?: number
  sessionLast?: Array<{ user_id: string; program: string; last_at: Date }>
  weighins?: Array<{ checkpoint: string; n: number }>
  messages?: Array<{
    conversation_id: string
    program_id?: string
    participant_id?: string
    from_member: boolean
    created_at: Date
    kind: string
  }>
  feedback?: Array<{ participant_id: string; program_id?: string; n?: number }>
  pain?: Array<{ program_id?: string; created_at: Date; handled_at: Date | null }>
  posts?: Array<{ sender_id: string; created_at: Date; program_id: string }>
  sundayMarks?: Array<{ program_id: string; status: string }>
  occurrences?: Array<{ id?: string; program_id: string; call_date: string; held_at: Date | null }>
  sundayAttendance?: Array<{ occurrence_id: string; participant_id: string; status: string }>
  sessions?: Array<{ id: string; program_id: string; kind: string; cancelled_at: Date | null }>
  sessionMarks?: Array<{ session_id: string; program_id?: string; status: string }>
  signups?: Array<{ program: string; n: number; sales?: number }>
  targets?: Array<{ metric_key: string; floor: number | null; realistic: number | null; stretch: number | null }>
  changes?: Array<{ field: string }>
  closed?: boolean
} = {}) {
  const assigned = opts.assigned ?? [{ program_id: PROGRAM, coach_id: COACH }]
  const enrollments =
    opts.enrollments ??
    [
      {
        user_id: MEMBER,
        program: PROGRAM,
        status: 'active',
        enrolled_at: new Date('2027-01-02T10:00:00+03:00'),
      },
    ]
  const checkins = opts.checkins ?? [{ user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-18T10:00:00+03:00') }]

  vi.mocked(query).mockImplementation(async (text: string, params?: unknown[]) => {
    const sql = String(text)
    if (sql.includes('FROM coach_program_assignments')) return { rows: assigned }
    if (sql.includes('FROM signups') && sql.includes('COUNT(*)') && sql.includes('GROUP BY program')) {
      return { rows: opts.signups ?? [] }
    }
    if (sql.includes('FROM signups') && sql.includes('COUNT(*)')) return { rows: [{ n: 2 }] }
    if (sql.includes('FROM signups') && sql.includes('SUM(amount)') && sql.includes('GROUP BY program')) {
      return { rows: (opts.signups ?? []).map((row) => ({ program: row.program, sales: row.sales ?? row.n })) }
    }
    if (sql.includes('FROM signups') && sql.includes('SUM(amount)')) return { rows: [{ n: 4000 }] }
    if (sql.includes('FROM signups') && sql.includes('DISTINCT program')) {
      return { rows: (opts.signups ?? []).map((row) => ({ program: row.program })) }
    }
    if (sql.includes('FROM coach_commissions')) return { rows: [{ n: 1200 }] }
    if (sql.includes('FROM program_enrollments')) {
      return {
        rows: enrollments.map((row) => ({
          ...row,
          batch_id: null,
          freeze_starts_on: row.freeze_starts_on ?? null,
          freeze_ends_on: row.freeze_ends_on ?? null,
        })),
      }
    }
    if (sql.includes('COUNT(*)::int AS n FROM program_session_progress')) {
      return { rows: [{ n: opts.sessionsCompleted ?? 0 }] }
    }
    if (sql.includes('FROM program_session_progress') && sql.includes('GROUP BY program')) {
      if (sql.includes('COUNT(*)')) return { rows: opts.sessionsCompleted ? [{ program: PROGRAM, n: opts.sessionsCompleted }] : [] }
      return { rows: opts.sessionLast ?? [] }
    }
    if (sql.includes('FROM program_session_progress')) return { rows: opts.sessionLast ?? [] }
    if (sql.includes('SELECT DISTINCT user_id') && sql.includes('FROM program_checkins')) {
      return { rows: checkins.map((row) => ({ user_id: row.user_id })) }
    }
    if (sql.includes('COUNT(*)::int AS cnt') && sql.includes('FROM program_checkins')) {
      const by = new Map<string, { user_id: string; program: string; cnt: number; last_at: Date | null }>()
      for (const row of checkins) {
        const key = `${row.program}:${row.user_id}`
        const current = by.get(key) ?? { user_id: row.user_id, program: row.program, cnt: 0, last_at: null }
        current.cnt += 1
        current.last_at = row.submitted_at
        by.set(key, current)
      }
      return { rows: [...by.values()] }
    }
    if (sql.includes('FROM program_checkins')) {
      return { rows: checkins.map((row) => ({ ...row, last_checkin: row.submitted_at })) }
    }
    if (sql.includes('FROM coach_messages')) {
      return {
        rows: (opts.messages ?? []).map((row) => ({
          conversation_id: row.conversation_id,
          program_id: row.program_id ?? PROGRAM,
          participant_id: row.participant_id ?? MEMBER,
          from_member: row.from_member,
          created_at: row.created_at,
          kind: row.kind,
          coach_at: row.from_member ? null : row.created_at,
        })),
      }
    }
    if (sql.includes('FROM coach_sunday_settings')) {
      return { rows: assigned.map((row) => ({ program_id: row.program_id, zoom_link: 'https://zoom.example/coach', enabled: true })) }
    }
    if (sql.includes('JOIN coach_sunday_attendance')) {
      return { rows: opts.sundayMarks ?? [] }
    }
    if (sql.includes('FROM coach_sunday_occurrences') && sql.includes('held_at IS NOT NULL') && sql.includes('ORDER BY')) {
      return { rows: (opts.occurrences ?? []).filter((row) => row.held_at).map((row) => ({ ...row, id: row.id ?? `occ-${row.call_date}` })) }
    }
    if (sql.includes('FROM coach_sunday_attendance') && sql.includes('occurrence_id = ANY')) {
      return { rows: opts.sundayAttendance ?? [] }
    }
    if (sql.includes('FROM coach_sunday_occurrences')) {
      return { rows: opts.occurrences ?? [] }
    }
    if (sql.includes('FROM member_progress_entries') && sql.includes('GROUP BY checkpoint')) {
      return { rows: opts.weighins ?? [] }
    }
    if (sql.includes('FROM member_progress_entries')) return { rows: [] }
    if (sql.includes('FROM coach_feedback')) {
      if (sql.includes('participant_id FROM')) return { rows: opts.feedback ?? [] }
      return { rows: (opts.feedback ?? []).map((row) => ({ participant_id: row.participant_id, n: row.n ?? 1 })) }
    }
    if (sql.includes('FROM coach_pain_flags')) return { rows: opts.pain ?? [] }
    if (sql.includes('FROM coach_group_messages')) {
      if (sql.includes('GROUP BY')) {
        const counts = new Map<string, number>()
        for (const row of opts.posts ?? []) {
          const key = `${row.program_id}:${row.sender_id}`
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
        return { rows: [...counts.entries()].map(([key, n]) => {
          const [program_id, sender_id] = key.split(':')
          return { program_id, sender_id, n }
        }) }
      }
      return { rows: opts.posts ?? [] }
    }
    if (sql.includes('FROM coach_sunday_attendance') || sql.includes('JOIN coach_sunday_attendance')) {
      return { rows: opts.sundayMarks ?? [] }
    }
    if (sql.includes('FROM coach_session_attendance') || sql.includes('JOIN coach_session_attendance')) {
      return { rows: opts.sessionMarks ?? [] }
    }
    if (sql.includes('FROM coach_sessions')) {
      return {
        rows: (opts.sessions ?? []).map((row) => ({
          ...row,
          starts_at: new Date('2027-01-08T10:00:00+03:00'),
        })),
      }
    }
    if (sql.includes('FROM users WHERE id')) return { rows: [{ id: COACH, name: 'Coach Amina' }] }
    if (sql.includes('FROM programs')) {
      return { rows: assigned.map((row) => ({ id: row.program_id, name: row.program_id })).concat(
        (opts.signups ?? []).filter((row) => !assigned.some((item) => item.program_id === row.program)).map((row) => ({ id: row.program, name: row.program }))
      ) }
    }
    if (sql.includes('FROM kpi_targets')) {
      if (sql.includes('metric_key = $2')) {
        return { rows: (opts.targets ?? []).filter((row) => row.metric_key === String(params?.[1] ?? '')) }
      }
      return { rows: opts.targets ?? [] }
    }
    if (sql.includes('FROM kpi_changes')) {
      const board = String(params?.[1] ?? 'captains')
      const rows = (opts.changes ?? []).filter((row) =>
        board === 'coaches'
          ? row.field.startsWith('target:coach_') || row.field === 'coach_month_status'
          : !row.field.startsWith('target:coach_') && row.field !== 'coach_month_status'
      )
      return {
        rows: rows.map((row, index) => ({
          id: `chg-${index}`,
          month: '2027-01',
          field: row.field,
          old_value: null,
          new_value: '{}',
          changed_by: ADMIN,
          changed_by_name: 'Admin',
          created_at: new Date('2027-01-20T12:00:00+03:00'),
        })),
      }
    }
    if (sql.includes('FROM kpi_month_closes')) {
      return { rows: opts.closed ? [{ status: 'closed' }] : [] }
    }
    if (sql.includes('INSERT INTO kpi_targets') || sql.includes('INSERT INTO kpi_changes')) return { rows: [] }
    return { rows: [] }
  })
}

function row(view: Awaited<ReturnType<typeof getCoachKpiMonth>>, key: string) {
  return [...view.headlines, ...view.stock, ...view.metrics, ...view.care, ...view.group].find((item) => item.key === key)
}

beforeEach(() => {
  vi.mocked(query).mockReset()
})

describe('Coaches KPI Phase 2 colour', () => {
  it('inverts colour when lower is better and stays off until both targets exist', () => {
    expect(coachKpiColour(4, 10, 5, true)).toBe('green')
    expect(coachKpiColour(8, 10, 5, true)).toBe('yellow')
    expect(coachKpiColour(12, 10, 5, true)).toBe('red')
    expect(coachKpiColour(12, null, 5, true)).toBeNull()
    expect(coachKpiColour(12, 8, 10, false)).toBe('green')
  })
})

describe('Coaches KPI Phase 2 month', () => {
  it('reconstructs quiet and dropped members at month end, including the Sunday quiet boost', async () => {
    mockPhase2Db({
      enrollments: [
        {
          user_id: MEMBER,
          program: PROGRAM,
          status: 'active',
          enrolled_at: new Date('2026-12-01T10:00:00+03:00'),
        },
      ],
      checkins: [],
      sessionLast: [{ user_id: MEMBER, program: PROGRAM, last_at: new Date('2027-01-18T10:00:00+03:00') }],
      occurrences: [
        { id: 'occ-new', program_id: PROGRAM, call_date: '2027-01-17', held_at: new Date('2027-01-17T20:10:00+03:00') },
        { id: 'occ-old', program_id: PROGRAM, call_date: '2027-01-10', held_at: new Date('2027-01-10T20:10:00+03:00') },
      ],
      sundayAttendance: [
        { occurrence_id: 'occ-new', participant_id: MEMBER, status: 'missed' },
        { occurrence_id: 'occ-old', participant_id: MEMBER, status: 'missed' },
      ],
    })
    const quietView = await getCoachKpiMonth('2027-01', NOW)
    expect(row(quietView, 'quiet')?.actual).toBe(1)

    mockPhase2Db({
      enrollments: [
        {
          user_id: MEMBER,
          program: PROGRAM,
          status: 'active',
          enrolled_at: new Date('2026-12-20T10:00:00+03:00'),
        },
      ],
      checkins: [],
    })
    const droppedView = await getCoachKpiMonth('2027-01', NOW)
    expect(row(droppedView, 'dropped')?.actual).toBe(1)
    expect(row(droppedView, 'quiet')?.actual).toBe(0)
  })

  it('counts session completions and weigh-ins only in the month, and leaves extras out', async () => {
    mockPhase2Db({
      sessionsCompleted: 3,
      weighins: [
        { checkpoint: 'start', n: 2 },
        { checkpoint: 'halfway', n: 1 },
        { checkpoint: 'finish', n: 1 },
      ],
    })
    await getCoachKpiMonth('2027-01', NOW)
    const sqls = vi.mocked(query).mock.calls.map(([sql]) => String(sql))
    expect(sqls.find((sql) => sql.includes('COUNT(*)::int AS n FROM program_session_progress'))).toContain('completed_at >=')
    expect(sqls.find((sql) => sql.includes('FROM member_progress_entries'))).toContain("checkpoint IN ('start', 'halfway', 'finish')")
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(row(view, 'sessionsCompleted')?.actual).toBe(3)
    expect(row(view, 'weighinStart')?.actual).toBe(2)
    expect(row(view, 'weighinHalfway')?.actual).toBe(1)
    expect(row(view, 'weighinFinish')?.actual).toBe(1)
  })

  it('keeps waiting replies open when only a welcome message was sent', async () => {
    mockPhase2Db({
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
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(row(view, 'waitingReplies')?.actual).toBe(1)
    expect(row(view, 'waitingOver6h')?.actual).toBe(1)
  })

  it('uses still-in members for the feedback share, and returns no data when nobody is still in', async () => {
    mockPhase2Db({
      feedback: [{ participant_id: MEMBER, n: 2 }],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(row(view, 'feedbackSent')?.actual).toBe(2)
    expect(row(view, 'feedbackShare')?.actual).toBe(100)

    mockPhase2Db({ enrollments: [], checkins: [], feedback: [] })
    const empty = await getCoachKpiMonth('2027-01', NOW)
    expect(row(empty, 'feedbackShare')?.noData).toBe(true)
  })

  it('splits pain flags into opened, handled, and still open at month end', async () => {
    mockPhase2Db({
      pain: [
        { created_at: new Date('2027-01-05T10:00:00+03:00'), handled_at: new Date('2027-01-06T10:00:00+03:00') },
        { created_at: new Date('2026-12-20T10:00:00+03:00'), handled_at: new Date('2027-01-08T10:00:00+03:00') },
        { created_at: new Date('2027-01-10T10:00:00+03:00'), handled_at: null },
      ],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(row(view, 'painOpened')?.actual).toBe(2)
    expect(row(view, 'painHandled')?.actual).toBe(2)
    expect(row(view, 'painOpen')?.actual).toBe(1)
  })

  it('ignores unmarked Sunday members and returns no data when nothing was marked', async () => {
    mockPhase2Db({
      sundayMarks: [
        { program_id: PROGRAM, status: 'joined_live' },
        { program_id: PROGRAM, status: 'missed' },
      ],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(row(view, 'sundayAttendance')?.actual).toBe(50)

    mockPhase2Db({ sundayMarks: [] })
    const empty = await getCoachKpiMonth('2027-01', NOW)
    expect(row(empty, 'sundayAttendance')?.noData).toBe(true)
  })

  it('counts a coach-week as 3 only from that coach’s non-removed posts, with Monday in the month', async () => {
    mockPhase2Db({
      posts: [
        { sender_id: COACH, program_id: PROGRAM, created_at: new Date('2027-01-04T10:00:00+03:00') },
        { sender_id: COACH, program_id: PROGRAM, created_at: new Date('2027-01-05T10:00:00+03:00') },
        { sender_id: COACH, program_id: PROGRAM, created_at: new Date('2027-01-06T10:00:00+03:00') },
        { sender_id: MEMBER, program_id: PROGRAM, created_at: new Date('2027-01-07T10:00:00+03:00') },
      ],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(row(view, 'groupPosts')?.actual).toBe(3)
    expect(row(view, 'weeks3Posts')?.held).toBe(1)
    expect(row(view, 'weeks3Posts')?.started).toBe(4)
    const sql = vi.mocked(query).mock.calls.map(([text]) => String(text)).find((text) => text.includes('FROM coach_group_messages'))
    expect(sql).toContain('removed_at IS NULL')
  })

  it('keeps cancelled sessions out of the held counts', async () => {
    mockPhase2Db({
      sessions: [
        { id: 's1', program_id: PROGRAM, kind: 'qa', cancelled_at: null },
        { id: 's2', program_id: PROGRAM, kind: 'qa', cancelled_at: new Date('2027-01-07T10:00:00+03:00') },
        { id: 's3', program_id: PROGRAM, kind: 'graduation', cancelled_at: null },
        { id: 's4', program_id: PROGRAM, kind: 'saturday_run', cancelled_at: null },
      ],
      sessionMarks: [{ session_id: 's1', status: 'attended' }],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(row(view, 'sessionsQa')?.actual).toBe(1)
    expect(row(view, 'sessionsGraduation')?.actual).toBe(1)
    expect(row(view, 'sessionsSaturday')?.actual).toBe(1)
    expect(row(view, 'sessionAttendance')?.actual).toBe(100)
  })

  it('counts places used from registered and active members, and leaves frozen members out', async () => {
    mockPhase2Db({
      enrollments: [
        { user_id: MEMBER, program: PROGRAM, status: 'active', enrolled_at: new Date('2027-01-02T10:00:00+03:00') },
        {
          user_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          program: PROGRAM,
          status: 'active',
          enrolled_at: new Date('2027-01-03T10:00:00+03:00'),
          freeze_starts_on: '2027-01-10',
          freeze_ends_on: '2027-01-24',
        },
      ],
      checkins: [{ user_id: MEMBER, program: PROGRAM, submitted_at: new Date('2027-01-18T10:00:00+03:00') }],
    })
    const view = await getCoachKpiMonth('2027-01', NOW)
    expect(view.places[0]?.used).toBe(1)
    expect(view.places[0]?.limit).toBe(70)
    expect(row(view, 'placesUsed')?.used).toBe(1)
  })
})

describe('Coaches KPI Phase 2 splits and writes', () => {
  it('puts unassigned program sales under No coach', async () => {
    mockPhase2Db({
      assigned: [{ program_id: PROGRAM, coach_id: COACH }],
      signups: [
        { program: PROGRAM, n: 1, sales: 2000 },
        { program: OTHER, n: 2, sales: 4000 },
      ],
    })
    const split = await getCoachKpiSplit('2027-01', 'programSales', NOW)
    expect(split.coaches.find((item) => item.name === 'No coach')?.value).toBe(4000)
    expect(split.coaches.find((item) => item.name === 'Coach Amina')?.value).toBe(2000)
  })

  it('rejects coaches targets that are not coach_ keys, and saves even when the captain month is closed', async () => {
    mockPhase2Db({ closed: true })
    await expect(
      saveCoachKpiTargets('2027-01', [{ metricKey: 'checkin_rate', floor: 1, realistic: 2, stretch: 3 }], ADMIN)
    ).rejects.toThrow('coach_')
    await saveCoachKpiTargets('2027-01', [{ metricKey: 'coach_checkin_rate', floor: 50, realistic: 70, stretch: 90 }], ADMIN)
    const inserts = vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO kpi_targets'))
    expect(inserts).toHaveLength(1)
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('FROM kpi_month_closes'))).toBe(false)
  })

  it('rejects captain targets that use a coach_ key, and hides coach rows from the captain change log', async () => {
    mockPhase2Db({
      changes: [{ field: 'target:free_accounts' }, { field: 'target:coach_checkin_rate' }],
    })
    await expect(
      saveKpiTargets('2027-01', [{ metricKey: 'coach_checkin_rate', floor: 1, realistic: 2, stretch: 3 }], ADMIN)
    ).rejects.toThrow('coach_')
    const captains = await loadKpiChanges('2027-01', 'captains')
    const coaches = await loadKpiChanges('2027-01', 'coaches')
    expect(captains.map((item) => item.field)).toEqual(['target:free_accounts'])
    expect(coaches.map((item) => item.field)).toEqual(['target:coach_checkin_rate'])
  })
})
