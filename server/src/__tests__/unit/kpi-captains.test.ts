import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/programProgress.js', () => ({
  getTotalWeeks: vi.fn(async () => 8),
}))

import { query } from '../../config/db.js'
import { invalidateCaptainPointsSettingsCache } from '../../utils/captainPoints.js'
import { getKpiCaptainBoard, getKpiCaptainTable } from '../../utils/kpiCaptains.js'

const AMINA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const BEN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const INACTIVE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

function mockCaptainTableDb(opts: {
  monthClosed?: boolean
  livePoints?: Array<{ id: string; value: number }>
  closedPoints?: Array<{ id: string; value: number }>
  signups?: Array<{ id: string | null; value: number }>
  paid?: Array<{ id: string | null; value: number }>
  saturdays?: Array<{ id: string | null; value: number }>
  programSales?: Array<{ id: string | null; value: number }>
  tickets?: Array<{ id: string | null; value: number }>
  sql?: string[]
  kpiCloses?: Record<string, { status: string; snapshot?: unknown }>
} = {}) {
  vi.mocked(query).mockImplementation(async (text: string, params?: unknown[]) => {
    const sql = String(text)
    opts.sql?.push(sql)
    if (sql.includes('FROM kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      const row = opts.kpiCloses?.[month]
      return { rows: row ? [{ month, ...row }] : [] }
    }
    if (sql.includes('FROM captain_points_settings')) {
      return { rows: [{ monthly_safe_line: 100, points_start_month: '2026-12' }] }
    }
    if (sql.includes('FROM captains c') && sql.includes('r.name AS zone')) {
      return {
        rows: [
          { user_id: AMINA, name: 'Amina', zone: 'Westlands' },
          { user_id: BEN, name: 'Ben', zone: 'Kilimani' },
        ],
      }
    }
    if (sql.includes('FROM captain_month_closes')) {
      return { rows: opts.monthClosed ? [{ status: 'closed' }] : [] }
    }
    if (sql.includes('FROM captain_month_results') && sql.includes('month_score')) {
      return {
        rows: (opts.closedPoints ?? [{ id: AMINA, value: 120 }, { id: BEN, value: 80 }]).map((row) => ({
          id: row.id,
          value: row.value,
        })),
      }
    }
    if (sql.includes('FROM captains c') && sql.includes('captain_points_ledger')) {
      return {
        rows: (opts.livePoints ?? [{ id: AMINA, value: 90 }, { id: BEN, value: 110 }]).map((row) => ({
          id: row.id,
          value: row.value,
        })),
      }
    }
    if (sql.includes('u.role IN (\'member\', \'captain\')') && sql.includes('GROUP BY u.captain_id')) {
      return {
        rows: opts.signups ?? [
          { id: AMINA, value: 3 },
          { id: null, value: 2 },
          { id: INACTIVE, value: 9 },
        ],
      }
    }
    if (sql.includes('first_paid')) {
      return {
        rows: opts.paid ?? [
          { id: AMINA, value: 1 },
          { id: null, value: 4 },
        ],
      }
    }
    if (sql.includes('HAVING COUNT(*) >= 3')) {
      return {
        rows: opts.saturdays ?? [
          { id: AMINA, value: 2 },
          { id: null, value: 1 },
        ],
      }
    }
    if (sql.includes('FROM signups s')) {
      return {
        rows: opts.programSales ?? [
          { id: AMINA, value: 1500 },
          { id: null, value: 500 },
        ],
      }
    }
    if (sql.includes('t.referral_captain_id')) {
      return {
        rows: opts.tickets ?? [
          { id: AMINA, value: 6 },
          { id: null, value: 3 },
          { id: INACTIVE, value: 8 },
        ],
      }
    }
    return { rows: [] }
  })
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  invalidateCaptainPointsSettingsCache()
})

describe('KPI captain table', () => {
  it('lists active captains with zone, points, and headlines, plus No captain last', async () => {
    mockCaptainTableDb()
    const view = await getKpiCaptainTable('2026-12')
    expect(view.month).toBe('2026-12')
    expect(view.captains.map((row) => row.name)).toEqual(['Amina', 'Ben', 'No captain'])
    expect(view.captains[0]).toMatchObject({
      captainId: AMINA,
      zone: 'Westlands',
      points: 90,
      reachedSafeLine: false,
      newFreeSignups: 3,
      newPaidMemberships: 1,
      saturday3Plus: 2,
      programSalesKes: 1500,
      ticketsSold: 6,
    })
    expect(view.captains[1]).toMatchObject({
      captainId: BEN,
      zone: 'Kilimani',
      points: 110,
      reachedSafeLine: true,
      newFreeSignups: 0,
      ticketsSold: 0,
    })
  })

  it('puts unassigned records on No captain and ignores inactive captains', async () => {
    mockCaptainTableDb()
    const view = await getKpiCaptainTable('2026-12')
    const none = view.captains.find((row) => row.captainId == null)
    expect(none).toMatchObject({
      name: 'No captain',
      zone: null,
      points: null,
      reachedSafeLine: null,
      newFreeSignups: 2,
      newPaidMemberships: 4,
      saturday3Plus: 1,
      programSalesKes: 500,
      ticketsSold: 3,
    })
    expect(view.captains.some((row) => row.captainId === INACTIVE)).toBe(false)
    expect(view.captains.find((row) => row.captainId === AMINA)?.newFreeSignups).toBe(3)
  })

  it('keeps a captain row even when every headline is zero', async () => {
    mockCaptainTableDb({
      signups: [],
      paid: [],
      saturdays: [],
      programSales: [],
      tickets: [],
      livePoints: [
        { id: AMINA, value: 0 },
        { id: BEN, value: 0 },
      ],
    })
    const view = await getKpiCaptainTable('2027-01')
    expect(view.captains).toHaveLength(3)
    expect(view.captains[0]).toMatchObject({
      name: 'Amina',
      newFreeSignups: 0,
      newPaidMemberships: 0,
      saturday3Plus: 0,
      programSalesKes: 0,
      ticketsSold: 0,
    })
  })

  it('uses live ledger scores while captain month close is open', async () => {
    const sql: string[] = []
    mockCaptainTableDb({
      sql,
      monthClosed: false,
      livePoints: [{ id: AMINA, value: 90 }, { id: BEN, value: 110 }],
      closedPoints: [{ id: AMINA, value: 10 }, { id: BEN, value: 10 }],
    })
    const view = await getKpiCaptainTable('2026-12')
    expect(sql.some((text) => text.includes('captain_points_ledger'))).toBe(true)
    expect(sql.some((text) => text.includes('FROM captain_month_results'))).toBe(false)
    expect(view.captains.find((row) => row.captainId === AMINA)?.points).toBe(90)
    expect(view.captains.find((row) => row.captainId === BEN)?.reachedSafeLine).toBe(true)
  })

  it('uses captain_month_results after captain month close', async () => {
    const sql: string[] = []
    mockCaptainTableDb({
      sql,
      monthClosed: true,
      livePoints: [{ id: AMINA, value: 10 }, { id: BEN, value: 10 }],
      closedPoints: [{ id: AMINA, value: 120 }, { id: BEN, value: 80 }],
    })
    const view = await getKpiCaptainTable('2026-12')
    expect(sql.some((text) => text.includes('FROM captain_month_results'))).toBe(true)
    expect(view.captains.find((row) => row.captainId === AMINA)).toMatchObject({
      points: 120,
      reachedSafeLine: true,
    })
    expect(view.captains.find((row) => row.captainId === BEN)?.reachedSafeLine).toBe(false)
    expect(view.captains.find((row) => row.captainId == null)?.points).toBeNull()
  })

  it('returns live captain headlines when the closed month has no captain snapshot', async () => {
    const sql: string[] = []
    mockCaptainTableDb({
      sql,
      kpiCloses: { '2026-12': { status: 'closed', snapshot: { view: {}, splits: {} } } },
    })
    const view = await getKpiCaptainTable('2026-12')
    expect(view.frozen).toBe(false)
    expect(sql.some((text) => text.includes('kpi_month_closes'))).toBe(true)
    expect(sql.some((text) => text.includes('FROM users u'))).toBe(true)
    expect(view.captains.find((row) => row.captainId === AMINA)?.ticketsSold).toBe(6)
    expect(view.captains.find((row) => row.captainId == null)?.ticketsSold).toBe(3)
  })

  it('returns the frozen captain table after later live values change', async () => {
    const sql: string[] = []
    mockCaptainTableDb({
      sql,
      tickets: [{ id: AMINA, value: 99 }],
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: {
            view: {},
            splits: {},
            captains: {
              month: '2026-12',
              frozen: false,
              captains: [
                {
                  captainId: AMINA,
                  name: 'Amina',
                  zone: 'Westlands',
                  points: 90,
                  reachedSafeLine: false,
                  newFreeSignups: 3,
                  newPaidMemberships: 1,
                  saturday3Plus: 2,
                  programSalesKes: 1500,
                  ticketsSold: 6,
                },
                {
                  captainId: null,
                  name: 'No captain',
                  zone: null,
                  points: null,
                  reachedSafeLine: null,
                  newFreeSignups: 2,
                  newPaidMemberships: 4,
                  saturday3Plus: 1,
                  programSalesKes: 500,
                  ticketsSold: 3,
                },
              ],
            },
          },
        },
      },
    })
    const view = await getKpiCaptainTable('2026-12')
    expect(view.frozen).toBe(true)
    expect(view.captains.find((row) => row.captainId === AMINA)?.ticketsSold).toBe(6)
    expect(sql.some((text) => text.includes('FROM users u'))).toBe(false)
  })

  it('keeps a captain frozen at close even after that captain is later omitted from live rows', async () => {
    mockCaptainTableDb({
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: {
            view: {},
            splits: {},
            captains: {
              month: '2026-12',
              captains: [
                {
                  captainId: AMINA,
                  name: 'Amina',
                  zone: 'Westlands',
                  points: 90,
                  reachedSafeLine: false,
                  newFreeSignups: 3,
                  newPaidMemberships: 1,
                  saturday3Plus: 2,
                  programSalesKes: 1500,
                  ticketsSold: 6,
                },
                {
                  captainId: INACTIVE,
                  name: 'Cara',
                  zone: 'Kilimani',
                  points: 40,
                  reachedSafeLine: false,
                  newFreeSignups: 1,
                  newPaidMemberships: 0,
                  saturday3Plus: 0,
                  programSalesKes: 0,
                  ticketsSold: 1,
                },
              ],
            },
          },
        },
      },
    })
    const view = await getKpiCaptainTable('2026-12')
    expect(view.captains.map((row) => row.captainId)).toEqual([AMINA, INACTIVE])
  })

  it('returns the live captain table again after reopen', async () => {
    mockCaptainTableDb({
      tickets: [{ id: AMINA, value: 6 }],
      kpiCloses: {
        '2026-12': {
          status: 'open',
          snapshot: {
            view: {},
            splits: {},
            captains: {
              month: '2026-12',
              captains: [{ captainId: AMINA, name: 'Amina', ticketsSold: 99 }],
            },
          },
        },
      },
    })
    const view = await getKpiCaptainTable('2026-12')
    expect(view.frozen).toBe(false)
    expect(view.captains.find((row) => row.captainId === AMINA)?.ticketsSold).toBe(6)
  })
})

function mockCaptainBoardDb(opts: {
  sql?: string[]
  active?: boolean
  whatsappHeadcount?: number | null
  issueTotal?: number
  issueSolved?: number
  payoutRevenue?: number
  commissions?: number
  noneTickets?: number
  captainTickets?: number
  kpiCloses?: Record<string, { status: string; snapshot?: unknown }>
} = {}) {
  vi.mocked(query).mockImplementation(async (text: string, params?: unknown[]) => {
    const sql = String(text)
    opts.sql?.push(sql)
    const captainKey = String(params?.[1] ?? params?.[0] ?? '')
    const none = captainKey === 'none'
    if (sql.includes('FROM kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      const row = opts.kpiCloses?.[month]
      return { rows: row ? [{ month, ...row }] : [] }
    }
    if (sql.includes('FROM captain_points_settings')) {
      return { rows: [{ monthly_safe_line: 100, points_start_month: '2026-12' }] }
    }
    if (sql.includes('FROM captains c') && sql.includes("c.status = 'active'") && sql.includes('c.user_id = $1')) {
      if (opts.active === false || captainKey !== AMINA) return { rows: [] }
      return { rows: [{ user_id: AMINA, name: 'Amina', zone: 'Westlands' }] }
    }
    if (sql.includes('FROM captain_month_closes')) {
      return { rows: [] }
    }
    if (sql.includes('FROM captain_points_ledger')) {
      return { rows: [{ n: 90 }] }
    }
    if (sql.includes('FROM captain_whatsapp_group_sizes')) {
      if (opts.whatsappHeadcount == null) return { rows: [] }
      return { rows: [{ headcount: opts.whatsappHeadcount }] }
    }
    if (sql.includes('FROM users') && sql.includes("role = 'member'") && sql.includes('captain_id = $1')) {
      return { rows: [{ n: 40 }] }
    }
    if (sql.includes('FROM member_issues') && sql.includes('solved_at')) {
      return { rows: [{ total: opts.issueTotal ?? 0, solved: opts.issueSolved ?? 0 }] }
    }
    if (sql.includes('FROM captain_commissions')) {
      return { rows: [{ n: opts.commissions ?? 0 }] }
    }
    if (opts.payoutRevenue === 0 && (sql.includes('unit_price') || sql.includes('FROM memberships') || sql.includes('FROM signups') || sql.includes('FROM orders'))) {
      return { rows: [{ n: 0 }] }
    }
    if (sql.includes('unit_price')) {
      return { rows: [{ n: opts.payoutRevenue ?? 0 }] }
    }
    if (sql.includes('AS at_risk')) {
      return { rows: [{ at_risk: none ? 1 : 2, flagged: 0, removed: 0 }] }
    }
    if (sql.includes('FROM program_checkins')) {
      return { rows: [] }
    }
    if (sql.includes('t.referral_captain_id') && sql.includes('COUNT(*)')) {
      return { rows: [{ n: none ? opts.noneTickets ?? 3 : opts.captainTickets ?? 6 }] }
    }
    if (sql.includes('first_paid')) {
      return { rows: [{ n: none ? 4 : 1 }] }
    }
    if (sql.includes('HAVING COUNT(*) >= 3')) {
      return { rows: [{ n: none ? 1 : 2 }] }
    }
    if (sql.includes('FROM signups s') && sql.includes('SUM')) {
      return { rows: [{ n: none ? 500 : 1500 }] }
    }
    if (sql.includes("role IN ('member', 'captain')") && sql.includes('created_at >=')) {
      return { rows: [{ n: none ? 2 : 3 }] }
    }
    if (sql.includes('COUNT(*)') || sql.includes('COALESCE(SUM') || sql.includes('COUNT(DISTINCT')) {
      return { rows: [{ n: none ? 1 : 2 }] }
    }
    return { rows: [{ n: 0 }] }
  })
}

describe('KPI captain board', () => {
  it('returns headlines, stock, metrics, care, points, and previous month', async () => {
    mockCaptainBoardDb()
    const view = await getKpiCaptainBoard('2027-01', AMINA)
    expect(view.month).toBe('2027-01')
    expect(view.previousMonth).toBe('2026-12')
    expect(view).toMatchObject({
      captainId: AMINA,
      name: 'Amina',
      zone: 'Westlands',
      points: 90,
      reachedSafeLine: false,
    })
    expect(view.headlines.map((row) => row.key)).toEqual([
      'new_free_signups',
      'new_paid_memberships',
      'saturday_3plus',
      'program_sales_kes',
      'tickets_sold',
      'captain_points',
    ])
    expect(view.headlines.find((row) => row.key === 'new_free_signups')?.actual).toBe(3)
    expect(view.headlines.find((row) => row.key === 'tickets_sold')?.actual).toBe(6)
    expect(view.headlines.find((row) => row.key === 'captain_points')?.colour).toBe('red')
    expect(view.stock.map((row) => row.key)).toEqual([
      'free_accounts',
      'paid_memberships',
      'whatsapp_share',
      'membership_revenue',
    ])
    expect(view.metrics.some((row) => row.key === 'meetings_attended')).toBe(true)
    expect(view.care.some((row) => row.key === 'care_at_risk')).toBe(true)
    expect(view.retention.key).toBe('march_retention')
    expect(view.headlines.every((row) => row.floor == null && row.realistic == null && row.stretch == null)).toBe(true)
  })

  it('counts only null-captain records on the No captain board and has no points', async () => {
    mockCaptainBoardDb({ noneTickets: 3, captainTickets: 6 })
    const view = await getKpiCaptainBoard('2026-12', 'none')
    expect(view.captainId).toBeNull()
    expect(view.name).toBe('No captain')
    expect(view.points).toBeNull()
    expect(view.reachedSafeLine).toBeNull()
    expect(view.whatsappHeadcount).toBeNull()
    expect(view.headlines.find((row) => row.key === 'tickets_sold')?.actual).toBe(3)
    expect(view.headlines.find((row) => row.key === 'new_free_signups')?.actual).toBe(2)
    expect(view.metrics.find((row) => row.key === 'meetings_attended')?.noData).toBe(true)
    expect(view.metrics.find((row) => row.key === 'reports_sent')?.noData).toBe(true)
    expect(view.headlines.find((row) => row.key === 'captain_points')?.noData).toBe(true)
  })

  it('returns 404 for an inactive or unknown captain', async () => {
    mockCaptainBoardDb({ active: false })
    await expect(getKpiCaptainBoard('2026-12', AMINA)).rejects.toMatchObject({ status: 404 })
    await expect(getKpiCaptainBoard('2026-12', INACTIVE)).rejects.toMatchObject({ status: 404 })
    await expect(getKpiCaptainBoard('2026-12', 'not-a-captain')).rejects.toMatchObject({ status: 404 })
  })

  it('returns No data yet when WhatsApp size, issues, or payout revenue are missing', async () => {
    mockCaptainBoardDb({ whatsappHeadcount: null, issueTotal: 0, payoutRevenue: 0 })
    const view = await getKpiCaptainBoard('2026-12', AMINA)
    expect(view.stock.find((row) => row.key === 'whatsapp_share')?.noData).toBe(true)
    expect(view.metrics.find((row) => row.key === 'issues_solved_7d')?.noData).toBe(true)
    expect(view.metrics.find((row) => row.key === 'payout_share')?.noData).toBe(true)
  })

  it('stays live when the closed club month has no captain snapshot', async () => {
    const sql: string[] = []
    mockCaptainBoardDb({
      sql,
      captainTickets: 6,
      kpiCloses: { '2026-12': { status: 'closed', snapshot: { view: {}, splits: {} } } },
    })
    const view = await getKpiCaptainBoard('2026-12', AMINA)
    expect(view.frozen).toBe(false)
    expect(sql.some((text) => text.includes('kpi_month_closes'))).toBe(true)
    expect(view.previousMonth).toBeNull()
    expect(view.headlines.find((row) => row.key === 'tickets_sold')?.actual).toBe(6)
  })

  it('returns the frozen captain board after later live values change', async () => {
    const sql: string[] = []
    mockCaptainBoardDb({
      sql,
      captainTickets: 99,
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: {
            view: {},
            splits: {},
            captainBoards: {
              [AMINA]: {
                month: '2026-12',
                previousMonth: null,
                captainId: AMINA,
                name: 'Amina',
                zone: 'Westlands',
                points: 90,
                reachedSafeLine: false,
                frozen: false,
                headlines: [{ key: 'tickets_sold', actual: 6, noData: false, previousActual: null, previousNoData: false }],
                stock: [],
                metrics: [],
                care: [],
                retention: { key: 'march_retention', actual: null, noData: true, previousActual: null, previousNoData: false },
                whatsappHeadcount: 40,
              },
            },
          },
        },
      },
    })
    const view = await getKpiCaptainBoard('2026-12', AMINA)
    expect(view.frozen).toBe(true)
    expect(view.headlines.find((row) => row.key === 'tickets_sold')?.actual).toBe(6)
    expect(sql.some((text) => text.includes("c.status = 'active'") && text.includes('c.user_id = $1'))).toBe(false)
  })

  it('opens a captain frozen at close even if that captain is no longer active', async () => {
    mockCaptainBoardDb({
      active: false,
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: {
            view: {},
            splits: {},
            captainBoards: {
              [AMINA]: {
                month: '2026-12',
                previousMonth: null,
                captainId: AMINA,
                name: 'Amina',
                zone: 'Westlands',
                points: 90,
                reachedSafeLine: false,
                headlines: [{ key: 'tickets_sold', actual: 6, noData: false }],
                stock: [],
                metrics: [],
                care: [],
                retention: { key: 'march_retention', actual: null, noData: true },
                whatsappHeadcount: 40,
              },
            },
          },
        },
      },
    })
    const view = await getKpiCaptainBoard('2026-12', AMINA)
    expect(view.name).toBe('Amina')
    expect(view.frozen).toBe(true)
  })

  it('returns 404 for a captain missing from a frozen snapshot', async () => {
    mockCaptainBoardDb({
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: { view: {}, splits: {}, captainBoards: { none: { month: '2026-12', name: 'No captain' } } },
        },
      },
    })
    await expect(getKpiCaptainBoard('2026-12', AMINA)).rejects.toMatchObject({ status: 404 })
  })

  it('uses the previous captain snapshot for comparison when that month has one', async () => {
    mockCaptainBoardDb({
      captainTickets: 6,
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: {
            view: {},
            splits: {},
            captainBoards: {
              [AMINA]: {
                month: '2026-12',
                previousMonth: null,
                captainId: AMINA,
                name: 'Amina',
                zone: 'Westlands',
                points: 90,
                reachedSafeLine: false,
                headlines: [{ key: 'tickets_sold', actual: 4, noData: false }],
                stock: [],
                metrics: [],
                care: [],
                retention: { key: 'march_retention', actual: null, noData: true },
                whatsappHeadcount: 40,
              },
            },
          },
        },
      },
    })
    const view = await getKpiCaptainBoard('2027-01', AMINA)
    expect(view.frozen).toBe(false)
    expect(view.headlines.find((row) => row.key === 'tickets_sold')?.previousActual).toBe(4)
  })

  it('keeps live previous comparison when the previous month has no captain snapshot', async () => {
    mockCaptainBoardDb({
      captainTickets: 6,
      kpiCloses: { '2026-12': { status: 'closed', snapshot: { view: {}, splits: {} } } },
    })
    const view = await getKpiCaptainBoard('2027-01', AMINA)
    expect(view.headlines.find((row) => row.key === 'tickets_sold')?.previousActual).toBe(6)
  })

  it('returns live captain numbers again after reopen', async () => {
    mockCaptainBoardDb({
      captainTickets: 6,
      kpiCloses: { '2026-12': { status: 'open', snapshot: { view: {}, splits: {}, captainBoards: { [AMINA]: { headlines: [{ key: 'tickets_sold', actual: 99 }] } } } } },
    })
    const view = await getKpiCaptainBoard('2026-12', AMINA)
    expect(view.frozen).toBe(false)
    expect(view.headlines.find((row) => row.key === 'tickets_sold')?.actual).toBe(6)
  })
})
