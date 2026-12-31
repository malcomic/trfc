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
import { getCoachKpiSplit, saveCoachKpiTargets } from '../../utils/coachKpiPhase2.js'
import { closeCoachKpiMonth, reopenCoachKpiMonth } from '../../utils/coachKpiPhase3.js'
import { closeKpiMonth, isKpiMonthClosed } from '../../utils/kpiPhase3.js'
import { loadKpiChanges } from '../../utils/kpiPhase2.js'

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const COACH = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const PROGRAM = 'strength'
const AFTER_JANUARY = new Date('2027-02-02T00:00:00+03:00')
const DURING_JANUARY = new Date('2027-01-20T12:00:00+03:00')

type CoachCloseRow = {
  status: string
  snapshot?: unknown
  closed_by?: string
  closed_at?: Date
  closed_by_name?: string
}

function snapshotRow(key: string, actual: number | null, noData = false) {
  return {
    key,
    label: key,
    kind: 'flow',
    unit: 'count',
    actual,
    noData,
    previousActual: null,
    previousNoData: true,
    floor: null,
    realistic: null,
    stretch: null,
    colour: null,
  }
}

function frozenView(month: string, previousMonth: string | null, actual: number) {
  return {
    month,
    previousMonth,
    headlines: [snapshotRow('checkinRate', actual)],
    stock: [snapshotRow('activeMembers', actual)],
    metrics: [snapshotRow('quiet', actual)],
    care: [snapshotRow('notMessaged', actual)],
    group: [snapshotRow('groupPosts', actual)],
    places: [{ coachId: COACH, name: 'Coach Amina', used: actual, limit: 70 }],
    changes: [],
  }
}

function mockCoachPhase3Db(opts: {
  coachCloses?: Record<string, CoachCloseRow>
  kpiCloses?: Record<string, { status: string }>
  liveCheckin?: number
  assignedCoach?: string
  changes?: string[]
  changeRows?: Array<{ field: string }>
} = {}) {
  const assignedCoach = opts.assignedCoach ?? COACH
  vi.mocked(query).mockImplementation(async (text: string, params?: unknown[]) => {
    const sql = String(text)
    if (sql.includes('FROM coach_kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      const row = opts.coachCloses?.[month]
      return { rows: row ? [{ month, ...row }] : [] }
    }
    if (sql.includes('INSERT INTO coach_kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      opts.coachCloses = opts.coachCloses ?? {}
      opts.coachCloses[month] = {
        status: 'closed',
        snapshot: JSON.parse(String(params?.[1] ?? '{}')),
        closed_by: String(params?.[2] ?? ''),
        closed_at: new Date(),
        closed_by_name: 'Admin',
      }
      return { rows: [] }
    }
    if (sql.includes('UPDATE coach_kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      if (opts.coachCloses?.[month]) opts.coachCloses[month].status = 'open'
      return { rows: [] }
    }
    if (sql.includes('FROM kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      const row = opts.kpiCloses?.[month]
      return { rows: row ? [{ month, ...row }] : [] }
    }
    if (sql.includes('INSERT INTO kpi_changes')) {
      opts.changes?.push(String(params?.[1] ?? ''))
      return { rows: [] }
    }
    if (sql.includes('FROM kpi_changes')) {
      const board = String(params?.[1] ?? 'captains')
      const rows = (opts.changeRows ?? opts.changes?.map((field) => ({ field })) ?? []).filter((row) =>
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
          new_value: 'closed',
          changed_by: ADMIN,
          changed_by_name: 'Admin',
          created_at: new Date('2027-02-02T12:00:00+03:00'),
        })),
      }
    }
    if (sql.includes('FROM coach_program_assignments')) {
      return { rows: [{ program_id: PROGRAM, coach_id: assignedCoach }] }
    }
    if (sql.includes('FROM signups') && sql.includes('COUNT(*)')) return { rows: [{ n: opts.liveCheckin ?? 2 }] }
    if (sql.includes('FROM signups') && sql.includes('SUM(amount)')) return { rows: [{ n: 4000 }] }
    if (sql.includes('FROM coach_commissions')) return { rows: [{ n: 1200 }] }
    if (sql.includes('FROM program_enrollments')) {
      return {
        rows: [
          {
            user_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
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
    if (sql.includes('FROM program_checkins') && sql.includes('COUNT(*)::int AS cnt')) {
      return {
        rows: [{ user_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', program: PROGRAM, cnt: 1, last_at: DURING_JANUARY }],
      }
    }
    if (sql.includes('SELECT DISTINCT user_id') && sql.includes('FROM program_checkins')) {
      return { rows: [{ user_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' }] }
    }
    if (sql.includes('FROM users WHERE id')) return { rows: [{ id: assignedCoach, name: assignedCoach === COACH ? 'Coach Amina' : 'Coach B' }] }
    if (sql.includes('FROM programs')) return { rows: [{ id: PROGRAM, name: PROGRAM }] }
    if (sql.includes('INSERT INTO kpi_targets')) return { rows: [] }
    if (sql.includes('FROM kpi_targets')) return { rows: [] }
    return { rows: [] }
  })
}

beforeEach(() => {
  vi.mocked(query).mockReset()
})

describe('Coaches KPI close, snapshot, reopen, and locks', () => {
  it('refuses coaches close while the Nairobi month is still open', async () => {
    mockCoachPhase3Db()
    await expect(closeCoachKpiMonth('2027-01', ADMIN, DURING_JANUARY)).rejects.toThrow('after it has ended')
  })

  it('refuses February close while January coaches is still open', async () => {
    mockCoachPhase3Db()
    await expect(closeCoachKpiMonth('2027-02', ADMIN, new Date('2027-03-02T00:00:00+03:00'))).rejects.toThrow(
      'previous coaches KPI month'
    )
  })

  it('closes January coaches without requiring captain close', async () => {
    const changes: string[] = []
    const opts = { coachCloses: {} as Record<string, CoachCloseRow>, kpiCloses: {}, changes }
    mockCoachPhase3Db(opts)
    const result = await closeCoachKpiMonth('2027-01', ADMIN, AFTER_JANUARY)
    expect(result.status).toBe('closed')
    expect(opts.coachCloses['2027-01']?.status).toBe('closed')
    expect(await isKpiMonthClosed('2027-01')).toBe(false)
    expect(changes).toContain('coach_month_status')
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('INSERT INTO kpi_month_closes'))).toBe(false)
  })

  it('returns the snapshot after later live numbers or coach assignment change', async () => {
    const opts = {
      liveCheckin: 1,
      assignedCoach: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      coachCloses: {
        '2027-01': {
          status: 'closed',
          snapshot: {
            view: frozenView('2027-01', null, 99),
            splits: {
              checkinRate: {
                month: '2027-01',
                metric: 'checkinRate',
                coaches: [{ id: COACH, name: 'Coach Amina', value: 99 }],
                programs: [{ id: PROGRAM, name: PROGRAM, value: 99 }],
              },
            },
          },
        },
      },
    }
    mockCoachPhase3Db(opts)
    const view = await getCoachKpiMonth('2027-01', AFTER_JANUARY)
    expect(view.headlines[0].actual).toBe(99)
    expect(view.places[0].used).toBe(99)
    const split = await getCoachKpiSplit('2027-01', 'checkinRate', AFTER_JANUARY)
    expect(split.coaches[0]?.name).toBe('Coach Amina')
    expect(split.coaches[0]?.value).toBe(99)
  })

  it('refuses coaches target saves while the coaches month is closed', async () => {
    mockCoachPhase3Db({
      coachCloses: { '2027-01': { status: 'closed', snapshot: { view: frozenView('2027-01', null, 1), splits: {} } } },
    })
    await expect(
      saveCoachKpiTargets('2027-01', [{ metricKey: 'coach_checkin_rate', floor: 50, realistic: 70, stretch: 90 }], ADMIN)
    ).rejects.toMatchObject({ status: 409 })
  })

  it('still allows coaches targets when the captain month is closed and the coaches month is open', async () => {
    mockCoachPhase3Db({ kpiCloses: { '2027-01': { status: 'closed' } } })
    await saveCoachKpiTargets('2027-01', [{ metricKey: 'coach_checkin_rate', floor: 50, realistic: 70, stretch: 90 }], ADMIN)
    const inserts = vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO kpi_targets'))
    expect(inserts).toHaveLength(1)
  })

  it('logs coach_month_status on reopen and calculates the month live again', async () => {
    const changes: string[] = []
    const opts = {
      liveCheckin: 4,
      changes,
      coachCloses: {
        '2027-01': {
          status: 'closed',
          snapshot: { view: frozenView('2027-01', null, 99), splits: {} },
        },
      },
    }
    mockCoachPhase3Db(opts)
    await reopenCoachKpiMonth('2027-01', ADMIN)
    expect(changes).toContain('coach_month_status')
    const view = await getCoachKpiMonth('2027-01', DURING_JANUARY)
    expect(view.headlines.find((row) => row.key === 'checkinRate')?.actual).not.toBe(99)
    expect(view.close?.status).toBe('open')
  })

  it('uses the closed previous coaches snapshot for comparison', async () => {
    mockCoachPhase3Db({
      coachCloses: {
        '2027-01': {
          status: 'closed',
          snapshot: { view: frozenView('2027-01', null, 77), splits: {} },
        },
      },
    })
    const view = await getCoachKpiMonth('2027-02', new Date('2027-02-10T12:00:00+03:00'))
    expect(view.headlines.find((row) => row.key === 'checkinRate')?.previousActual).toBe(77)
    expect(view.metrics.find((row) => row.key === 'quiet')?.previousActual).toBe(77)
    expect(view.care.find((row) => row.key === 'notMessaged')?.previousActual).toBe(77)
    expect(view.group.find((row) => row.key === 'groupPosts')?.previousActual).toBe(77)
  })

  it('hides coach_month_status from the captain change log and shows it on coaches', async () => {
    mockCoachPhase3Db({
      changeRows: [{ field: 'month_status' }, { field: 'coach_month_status' }, { field: 'target:coach_checkin_rate' }],
    })
    const captains = await loadKpiChanges('2027-01', 'captains')
    const coaches = await loadKpiChanges('2027-01', 'coaches')
    expect(captains.map((item) => item.field)).toEqual(['month_status'])
    expect(coaches.map((item) => item.field).sort()).toEqual(['coach_month_status', 'target:coach_checkin_rate'])
  })

  it('does not let coaches close change captain close', async () => {
    mockCoachPhase3Db({
      coachCloses: {
        '2027-01': { status: 'closed', snapshot: { view: frozenView('2027-01', null, 1), splits: {} } },
      },
    })
    expect(await isKpiMonthClosed('2027-01')).toBe(false)
    await expect(closeKpiMonth('2027-01', ADMIN, AFTER_JANUARY)).rejects.toThrow('previous KPI month')
  })
})
