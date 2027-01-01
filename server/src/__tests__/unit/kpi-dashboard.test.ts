import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/eventPlanner.js', () => ({
  getEventPlanner: vi.fn(async () => ({
    live: { breakEvenTickets: 40, paidTickets: 50 },
    calc: { breakEven: { tickets: 40 } },
    event: { capacity: 80 },
    inputs: { previousProfit: 1000 },
  })),
}))
vi.mock('../../utils/programProgress.js', () => ({
  getTotalWeeks: vi.fn(async () => 8),
}))
vi.mock('../../utils/captainDuties.js', () => ({
  enterWhatsappGroupSize: vi.fn(async () => ({ awarded: false, share: 40, goal: 30, accountCount: 40 })),
  CaptainDutyError: class CaptainDutyError extends Error {
    status = 400
  },
}))

import { query } from '../../config/db.js'
import { invalidateCaptainPointsSettingsCache } from '../../utils/captainPoints.js'
import { getKpiMonth, kpiColour, parseKpiMonth } from '../../utils/kpiDashboard.js'
import { getKpiSplit, saveKpiAdSpend, saveKpiTargets, saveKpiWhatsappSize } from '../../utils/kpiPhase2.js'
import { closeKpiMonth, reopenKpiMonth } from '../../utils/kpiPhase3.js'

const CAPTAIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ADMIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function mockKpiDb(opts: {
  firstPaidSql?: string[]
  saturdaySql?: string[]
  merchSql?: string[]
  commissionSql?: string[]
  whatsappSql?: string[]
  careSql?: string[]
  paidEvents?: Array<{ event_date: Date; closed_at: Date | null; actual_trfc_keeps: number | null }>
  paidEventRows?: any[]
  monthClosed?: boolean
  closedCaptainScores?: number[]
  liveCaptainScores?: number[]
  whatsappSizes?: Array<{ captain_id: string; headcount: number }>
  whatsappAccounts?: number
  merch?: number
  commissions?: number
  splitCaptains?: Array<{ id: string | null; name: string; value: number }>
  changes?: string[]
  kpiCloses?: Record<string, { status: string; snapshot?: unknown; closed_by?: string; closed_at?: Date; closed_by_name?: string }>
  missingWhatsapp?: boolean
  openPaidEvents?: boolean
} = {}) {
  vi.mocked(query).mockImplementation(async (text: string, params?: unknown[]) => {
    const sql = String(text)
    if (sql.includes('FROM kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      const row = opts.kpiCloses?.[month]
      return { rows: row ? [{ month, ...row }] : [] }
    }
    if (sql.includes('INSERT INTO kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      opts.kpiCloses = opts.kpiCloses ?? {}
      opts.kpiCloses[month] = {
        status: 'closed',
        snapshot: JSON.parse(String(params?.[1] ?? '{}')),
        closed_by: String(params?.[2] ?? ''),
        closed_at: new Date(),
        closed_by_name: 'Admin',
      }
      return { rows: [] }
    }
    if (sql.includes('UPDATE kpi_month_closes')) {
      const month = String(params?.[0] ?? '')
      if (opts.kpiCloses?.[month]) opts.kpiCloses[month].status = 'open'
      return { rows: [] }
    }
    if (sql.includes('s.headcount IS NULL')) {
      return { rows: opts.missingWhatsapp ? [{ name: 'Amina' }] : [] }
    }
    if (sql.includes('p.closed_at IS NULL') && sql.includes('e.title')) {
      return { rows: opts.openPaidEvents ? [{ title: 'Fit Fest' }] : [] }
    }
    if (sql.includes('AS at_risk')) {
      opts.careSql?.push(sql)
      return { rows: [{ at_risk: 3, flagged: 2, removed: 1 }] }
    }
    if (sql.includes('INSERT INTO kpi_changes')) {
      opts.changes?.push(String(params?.[1] ?? ''))
      return { rows: [] }
    }
    if (sql.includes('FROM captain_points_settings')) {
      return { rows: [{ monthly_safe_line: 100, points_start_month: '2026-12' }] }
    }
    if (sql.includes('FROM kpi_targets')) {
      const rows = [
        { metric_key: 'saturday_3plus', floor: 100, realistic: 150, stretch: 200 },
        { metric_key: 'captains_100plus', floor: 8, realistic: 9, stretch: 11 },
      ]
      if (sql.includes('metric_key = $2')) {
        return { rows: rows.filter((row) => row.metric_key === String(params?.[1] ?? '')) }
      }
      return { rows }
    }
    if (sql.includes('first_paid')) {
      opts.firstPaidSql?.push(sql)
      return { rows: [{ n: 2 }] }
    }
    if (sql.includes('HAVING COUNT(*) >= 3')) {
      opts.saturdaySql?.push(sql)
      return { rows: [{ n: 4 }] }
    }
    if (sql.includes('p.actual_tickets')) {
      return { rows: opts.paidEventRows ?? [] }
    }
    if (sql.includes('actual_trfc_keeps')) {
      return { rows: opts.paidEvents ?? [] }
    }
    if (sql.includes('FROM captain_month_closes')) {
      return { rows: opts.monthClosed ? [{ status: 'closed' }] : [] }
    }
    if (sql.includes('FROM captain_month_results') && sql.includes('outcome')) {
      return { rows: [{ warnings: 1, relegations: 0, average: 90 }] }
    }
    if (sql.includes('FROM captain_month_results')) {
      const scores = opts.closedCaptainScores ?? [120, 80]
      return {
        rows: [
          {
            active_captains: scores.length,
            n: scores.filter((score) => score >= 100).length,
          },
        ],
      }
    }
    if (sql.includes('FROM captains c') && sql.includes('captain_points_ledger')) {
      const scores = opts.liveCaptainScores ?? [90, 110]
      if (sql.includes('AVG(score)')) return { rows: [{ average: 100 }] }
      return {
        rows: [
          {
            active_captains: scores.length,
            n: scores.filter((score) => score >= 100).length,
          },
        ],
      }
    }
    if (sql.includes('FROM captains c') && sql.includes('LEFT JOIN captain_whatsapp_group_sizes')) {
      return { rows: [{ user_id: CAPTAIN, name: 'Amina', headcount: 100 }] }
    }
    if (sql.includes('r.name AS zone') && sql.includes('FROM captains c')) {
      return { rows: [{ user_id: CAPTAIN, name: 'Amina', region_id: null, zone: null }] }
    }
    if (sql.includes("FROM captains WHERE status = 'active'")) {
      return { rows: [{ user_id: CAPTAIN }] }
    }
    if (sql.includes('FROM captain_whatsapp_group_sizes')) {
      return { rows: opts.whatsappSizes ?? [{ captain_id: CAPTAIN, headcount: 100 }] }
    }
    if (sql.includes('captain_id = ANY')) {
      opts.whatsappSql?.push(sql)
      return { rows: [{ n: opts.whatsappAccounts ?? 40 }] }
    }
    if (sql.includes('FROM orders')) {
      opts.merchSql?.push(sql)
      return { rows: [{ n: opts.merch ?? 1500 }] }
    }
    if (sql.includes('FROM captain_commissions')) {
      opts.commissionSql?.push(sql)
      return { rows: [{ n: opts.commissions ?? 200 }] }
    }
    if (sql.includes('FROM medal_purchases') || sql.includes('FROM equipment_hire')) {
      return { rows: [{ n: 9999 }] }
    }
    if (sql.includes('FROM member_care_state') && sql.includes('removed_at')) {
      return { rows: [{ n: 1 }] }
    }
    if (sql.includes('FROM member_issues') && sql.includes('solved_at')) {
      return { rows: [{ total: 4, solved: 3 }] }
    }
    if (sql.includes('FROM kpi_month_inputs')) {
      return { rows: [] }
    }
    if (sql.includes('FROM kpi_changes')) {
      return { rows: [] }
    }
    if (sql.includes('FROM program_checkins')) {
      return { rows: [] }
    }
    if (sql.includes('COUNT(DISTINCT s.user_id)')) {
      return { rows: [] }
    }
    if (sql.includes("COALESCE(cu.name, 'No captain')") || sql.includes("COALESCE(r.name, 'No zone')")) {
      if (sql.includes("COALESCE(cu.name, 'No captain')")) {
        return { rows: opts.splitCaptains ?? [{ id: null, name: 'No captain', value: 2 }] }
      }
      return { rows: [{ id: null, name: 'No zone', value: 2 }] }
    }
    if (sql.includes('FROM users')) return { rows: [{ n: 10 }] }
    if (sql.includes('FROM memberships')) return { rows: [{ n: 5 }] }
    if (sql.includes('FROM signups')) return { rows: [{ n: 3000 }] }
    if (sql.includes('FROM tickets')) return { rows: [{ n: 1000 }] }
    return { rows: [{ n: 0 }] }
  })
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  invalidateCaptainPointsSettingsCache()
})

describe('KPI helpers', () => {
  it('colours actuals against floor and realistic targets', () => {
    expect(kpiColour(90, 100, 150)).toBe('red')
    expect(kpiColour(120, 100, 150)).toBe('yellow')
    expect(kpiColour(150, 100, 150)).toBe('green')
    expect(kpiColour(150, null, 150)).toBeNull()
    expect(kpiColour(150, 100, null)).toBeNull()
  })

  it('rejects months before counting starts', () => {
    expect(() => parseKpiMonth('2026-11')).toThrow('December 2026')
    expect(parseKpiMonth('2026-12')).toBe('2026-12')
  })
})

describe('KPI month calculation', () => {
  it('counts first paid non-gift memberships and ignores renewals', async () => {
    const firstPaidSql: string[] = []
    mockKpiDb({ firstPaidSql })
    const view = await getKpiMonth('2027-01')
    expect(view.headlines.find((row) => row.key === 'new_paid_memberships')?.actual).toBe(2)
    expect(firstPaidSql[0]).toContain("price_type <> 'gift'")
    expect(firstPaidSql[0]).toContain("price_type <> 'renewal'")
  })

  it('counts members with three distinct Saturdays', async () => {
    const saturdaySql: string[] = []
    mockKpiDb({ saturdaySql })
    const view = await getKpiMonth('2027-01')
    expect(view.headlines.find((row) => row.key === 'saturday_3plus')?.actual).toBe(4)
    expect(saturdaySql[0]).toContain('SELECT DISTINCT s.user_id')
    expect(saturdaySql[0]).toContain('HAVING COUNT(*) >= 3')
  })

  it('returns no data when a started paid event is still open', async () => {
    mockKpiDb({
      paidEvents: [{ event_date: new Date('2026-12-20T08:00:00Z'), closed_at: null, actual_trfc_keeps: null }],
    })
    const view = await getKpiMonth('2026-12')
    const profit = view.headlines.find((row) => row.key === 'paid_event_trfc_keeps')
    expect(profit?.noData).toBe(true)
    expect(profit?.actual).toBeNull()
  })

  it('returns no data when an active captain has no WhatsApp group size', async () => {
    mockKpiDb({ whatsappSizes: [] })
    const view = await getKpiMonth('2026-12')
    const share = view.stock.find((row) => row.key === 'whatsapp_share')
    expect(share?.noData).toBe(true)
    expect(share?.actual).toBeNull()
  })

  it('uses closed captain month results when that month is closed', async () => {
    mockKpiDb({
      monthClosed: true,
      closedCaptainScores: [140, 101, 70],
      liveCaptainScores: [10, 10, 10],
    })
    const view = await getKpiMonth('2026-12')
    const captains = view.headlines.find((row) => row.key === 'captains_100plus')
    expect(captains?.actual).toBe(2)
    expect(captains?.activeCaptains).toBe(3)
  })

  it('counts merch from paid shop orders only', async () => {
    const merchSql: string[] = []
    mockKpiDb({ merchSql, merch: 1500 })
    const view = await getKpiMonth('2026-12')
    expect(view.metrics.find((row) => row.key === 'merch_sales')?.actual).toBe(1500)
    expect(merchSql.some((sql) => sql.includes('FROM orders'))).toBe(true)
    expect(merchSql.some((sql) => sql.includes('medal_purchases') || sql.includes('equipment_hire'))).toBe(false)
  })

  it('uses commissions created in the month and ignores reversed rows', async () => {
    const commissionSql: string[] = []
    mockKpiDb({ commissionSql, commissions: 200, merch: 1500 })
    const view = await getKpiMonth('2026-12')
    expect(commissionSql[0]).toContain("status IN ('pending', 'approved', 'paid')")
    expect(commissionSql[0]).not.toContain('reversed')
    expect(view.metrics.find((row) => row.key === 'payout_share')?.noData).toBe(false)
  })

  it('returns ticket rows per paid event', async () => {
    mockKpiDb({
      paidEventRows: [
        {
          id: 'event-1',
          title: 'Community run',
          event_date: new Date('2026-12-12T08:00:00Z'),
          points_kind: 'common_run',
          capacity: 80,
          is_community_run: true,
          closed_at: new Date('2026-12-13T08:00:00Z'),
          actual_tickets: 50,
          actual_trfc_keeps: 320,
          custom_tickets: null,
          previous_event_id: null,
          previous_profit_manual: 1000,
        },
        {
          id: 'event-2',
          title: 'Fit Fest',
          event_date: new Date('2027-01-16T08:00:00Z'),
          points_kind: 'fit_fest',
          capacity: 150,
          is_community_run: false,
          closed_at: null,
          actual_tickets: null,
          actual_trfc_keeps: null,
          custom_tickets: 113,
          previous_event_id: null,
          previous_profit_manual: null,
        },
      ],
    })
    const view = await getKpiMonth('2026-12')
    expect(view.paidEvents).toHaveLength(2)
    expect(view.paidEvents[0].title).toBe('Community run')
    expect(view.paidEvents[1].title).toBe('Fit Fest')
  })

  it('uses live care stock and a separate removals count', async () => {
    const careSql: string[] = []
    mockKpiDb({ careSql })
    const view = await getKpiMonth('2026-12')
    expect(view.care.find((row) => row.key === 'care_at_risk')?.actual).toBe(3)
    expect(view.care.find((row) => row.key === 'care_flagged')?.actual).toBe(2)
    expect(view.care.find((row) => row.key === 'care_removed')?.actual).toBe(1)
    expect(view.care.find((row) => row.key === 'removals_month')?.actual).toBe(1)
    expect(careSql[0]).toContain('at_risk')
  })

  it('keeps missing ad spend as no data yet', async () => {
    mockKpiDb()
    const view = await getKpiMonth('2026-12')
    expect(view.manual.adSpendNoData).toBe(true)
    expect(view.metrics.find((row) => row.key === 'ad_spend')?.noData).toBe(true)
    expect(view.metrics.find((row) => row.key === 'cost_per_signup')?.noData).toBe(true)
  })

  it('counts WhatsApp accounts as of month end', async () => {
    const whatsappSql: string[] = []
    mockKpiDb({ whatsappSql })
    await getKpiMonth('2026-12')
    expect(whatsappSql[0]).toContain("created_at < ($2::date + INTERVAL '1 month')")
  })
})

describe('KPI splits and writes', () => {
  it('groups unassigned members under No captain', async () => {
    mockKpiDb({ splitCaptains: [{ id: null, name: 'No captain', value: 2 }] })
    const split = await getKpiSplit('2026-12', 'new_free_signups')
    expect(split.captains[0].name).toBe('No captain')
  })

  it('splits WhatsApp share from each captain group size, not current member counts', async () => {
    const sql: string[] = []
    vi.mocked(query).mockImplementation(async (text: string) => {
      const statement = String(text)
      sql.push(statement)
      if (statement.includes('FROM kpi_month_closes')) return { rows: [] }
      if (statement.includes('r.name AS zone') && statement.includes('FROM captains c')) {
        return { rows: [{ user_id: CAPTAIN, name: 'Amina', region_id: 'west', zone: 'Westlands' }] }
      }
      if (statement.includes('captain_whatsapp_group_sizes') && statement.includes('COUNT(m.id)')) {
        return { rows: [{ captain_id: CAPTAIN, value: 40 }] }
      }
      return { rows: [] }
    })
    const split = await getKpiSplit('2026-12', 'whatsapp_share')
    expect(sql.some((text) => text.includes('COUNT(*)') && text.includes("role = 'member'") && !text.includes('captain_whatsapp_group_sizes'))).toBe(false)
    expect(split.captains).toEqual([{ id: CAPTAIN, name: 'Amina', value: 40 }])
    expect(split.zones[0]).toMatchObject({ name: 'Westlands', value: 40 })
  })

  it('splits meetings from attendance records', async () => {
    const sql: string[] = []
    mockKpiDb({ splitCaptains: [{ id: CAPTAIN, name: 'Amina', value: 2 }] })
    vi.mocked(query).mockImplementation(async (text: string, params?: unknown[]) => {
      const statement = String(text)
      sql.push(statement)
      if (statement.includes('FROM kpi_month_closes')) return { rows: [] }
      if (statement.includes('r.name AS zone') && statement.includes('FROM captains c')) {
        return { rows: [{ user_id: CAPTAIN, name: 'Amina', region_id: null, zone: null }] }
      }
      if (statement.includes('captain_meeting_attendance') && statement.includes("COALESCE(cu.name, 'No captain')")) {
        return { rows: [{ id: CAPTAIN, name: 'Amina', value: 2 }] }
      }
      if (statement.includes('captain_meeting_attendance') && statement.includes("COALESCE(r.name, 'No zone')")) {
        return { rows: [{ id: null, name: 'No zone', value: 2 }] }
      }
      return { rows: [] }
    })
    const split = await getKpiSplit('2026-12', 'meetings_attended')
    expect(sql.some((text) => text.includes('captain_meeting_attendance'))).toBe(true)
    expect(sql.some((text) => text.includes("role = 'member'") && text.includes('COUNT(*)') && !text.includes('captain_meeting_attendance'))).toBe(false)
    expect(split.captains[0]).toMatchObject({ id: CAPTAIN, name: 'Amina', value: 2 })
  })

  it('splits ticket sales by referral captain', async () => {
    const sql: string[] = []
    vi.mocked(query).mockImplementation(async (text: string) => {
      const statement = String(text)
      sql.push(statement)
      if (statement.includes('FROM kpi_month_closes')) return { rows: [] }
      if (statement.includes('r.name AS zone') && statement.includes('FROM captains c')) {
        return { rows: [{ user_id: CAPTAIN, name: 'Amina', region_id: null, zone: null }] }
      }
      if (statement.includes('t.referral_captain_id') && statement.includes("COALESCE(cu.name, 'No captain')")) {
        return {
          rows: [
            { id: CAPTAIN, name: 'Amina', value: 6 },
            { id: null, name: 'No captain', value: 3 },
            { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Inactive', value: 8 },
          ],
        }
      }
      if (statement.includes('t.referral_captain_id') && statement.includes("COALESCE(r.name, 'No zone')")) {
        return { rows: [{ id: null, name: 'No zone', value: 9 }] }
      }
      return { rows: [] }
    })
    const split = await getKpiSplit('2026-12', 'ticket_sales')
    expect(sql.some((text) => text.includes('t.referral_captain_id'))).toBe(true)
    expect(split.captains.map((row) => row.name)).toEqual(['Amina', 'No captain'])
    expect(split.captains.find((row) => row.name === 'No captain')?.value).toBe(3)
    expect(split.captains.some((row) => row.name === 'Inactive')).toBe(false)
  })

  it('returns an empty captain split for club-only ad spend', async () => {
    mockKpiDb()
    const split = await getKpiSplit('2026-12', 'ad_spend')
    expect(split.captains).toEqual([])
    expect(split.zones).toEqual([])
  })

  it('logs target and ad spend writes', async () => {
    const changes: string[] = []
    mockKpiDb({ changes })
    await saveKpiTargets('2026-12', [{ metricKey: 'free_accounts', floor: 1, realistic: 2, stretch: 3 }], ADMIN)
    await saveKpiAdSpend('2026-12', 5000, ADMIN)
    expect(changes).toContain('target:free_accounts')
    expect(changes).toContain('ad_spend')
  })

  it('does not log empty targets that were never set', async () => {
    const changes: string[] = []
    mockKpiDb({ changes })
    await saveKpiTargets('2026-12', [{ metricKey: 'renewals', floor: null, realistic: null, stretch: null }], ADMIN)
    expect(changes).not.toContain('target:renewals')
  })
})

describe('KPI close, snapshot, and Q1', () => {
  const afterDecember = new Date('2027-01-02T00:00:00+03:00')

  it('refuses close while the Nairobi month is still open', async () => {
    mockKpiDb()
    await expect(closeKpiMonth('2026-12', ADMIN, new Date('2026-12-31T12:00:00+03:00'))).rejects.toThrow(
      'after it has ended'
    )
  })

  it('refuses close if the previous KPI month is open, a WhatsApp size is missing, or a paid event is unclosed', async () => {
    mockKpiDb()
    await expect(closeKpiMonth('2027-01', ADMIN, new Date('2027-02-02T00:00:00+03:00'))).rejects.toThrow(
      'previous KPI month'
    )

    mockKpiDb({ missingWhatsapp: true })
    await expect(closeKpiMonth('2026-12', ADMIN, afterDecember)).rejects.toThrow('WhatsApp group size')

    mockKpiDb({ openPaidEvents: true })
    await expect(closeKpiMonth('2026-12', ADMIN, afterDecember)).rejects.toThrow('paid event planner')
  })

  it('returns the snapshot after later live numbers change', async () => {
    const snapshotView = {
      month: '2026-12',
      previousMonth: null,
      headlines: [{ key: 'new_free_signups', actual: 99, noData: false }],
      stock: [],
      metrics: [],
      care: [],
      retention: { key: 'march_retention', actual: null, noData: true },
      scans: [],
      paidEvents: [],
      whatsapp: [],
      manual: { adSpend: null, adSpendNoData: true, costPerSignup: null, costPerSignupNoData: true },
      changes: [],
    }
    mockKpiDb({
      kpiCloses: {
        '2026-12': { status: 'closed', snapshot: { view: snapshotView, splits: { new_free_signups: { month: '2026-12', metric: 'new_free_signups', captains: [{ id: CAPTAIN, name: 'Amina', value: 99 }], zones: [] } } } },
      },
    })
    const view = await getKpiMonth('2026-12')
    expect(view.headlines[0].actual).toBe(99)
    const split = await getKpiSplit('2026-12', 'new_free_signups')
    expect(split.captains[0].value).toBe(99)
  })

  it('refuses KPI writes while the month is closed', async () => {
    mockKpiDb({ kpiCloses: { '2026-12': { status: 'closed', snapshot: { view: {}, splits: {} } } } })
    await expect(saveKpiTargets('2026-12', [{ metricKey: 'free_accounts', floor: 1, realistic: 2, stretch: 3 }], ADMIN)).rejects.toThrow(
      'closed'
    )
    await expect(saveKpiAdSpend('2026-12', 5000, ADMIN)).rejects.toThrow('closed')
    await expect(saveKpiWhatsappSize({ month: '2026-12', captainId: CAPTAIN, headcount: 80, adminId: ADMIN })).rejects.toThrow(
      'closed'
    )
  })

  it('logs reopen and calculates the month live again', async () => {
    const changes: string[] = []
    const opts = {
      changes,
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: {
            view: {
              month: '2026-12',
              previousMonth: null,
              headlines: [{ key: 'new_free_signups', actual: 99, noData: false }],
              stock: [],
              metrics: [],
              care: [],
              retention: { key: 'march_retention', actual: null, noData: true },
              scans: [],
              paidEvents: [],
              whatsapp: [],
              manual: { adSpend: null, adSpendNoData: true, costPerSignup: null, costPerSignupNoData: true },
              changes: [],
            },
            splits: {},
          },
        },
      },
    }
    mockKpiDb(opts)
    await reopenKpiMonth('2026-12', ADMIN)
    expect(changes).toContain('month_status')
    const view = await getKpiMonth('2026-12')
    expect(view.headlines.find((row) => row.key === 'new_free_signups')?.actual).toBe(10)
  })

  it('stores captain table and boards when the month closes', async () => {
    const opts: {
      kpiCloses?: Record<string, { status: string; snapshot?: unknown; closed_by?: string; closed_at?: Date; closed_by_name?: string }>
    } = {}
    mockKpiDb(opts)
    await closeKpiMonth('2026-12', ADMIN, afterDecember)
    const snapshot = opts.kpiCloses?.['2026-12']?.snapshot as {
      view?: unknown
      splits?: unknown
      captains?: { captains?: Array<{ captainId: string | null; name: string }> }
      captainBoards?: Record<string, { name?: string }>
    }
    expect(opts.kpiCloses?.['2026-12']?.status).toBe('closed')
    expect(snapshot.view).toBeTruthy()
    expect(snapshot.splits).toBeTruthy()
    expect(snapshot.captains?.captains?.map((row) => row.name)).toEqual(['Amina', 'No captain'])
    expect(snapshot.captainBoards?.['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']?.name).toBe('Amina')
    expect(snapshot.captainBoards?.none?.name).toBe('No captain')
  })

  it('uses the closed previous-month snapshot for comparison', async () => {
    mockKpiDb({
      kpiCloses: {
        '2026-12': {
          status: 'closed',
          snapshot: {
            view: {
              month: '2026-12',
              previousMonth: null,
              headlines: [{ key: 'new_free_signups', actual: 7, noData: false }],
              stock: [{ key: 'free_accounts', actual: 70, noData: false }],
              metrics: [],
              care: [],
              retention: { key: 'march_retention', actual: null, noData: true },
              scans: [],
              paidEvents: [],
              whatsapp: [],
              manual: { adSpend: null, adSpendNoData: true, costPerSignup: null, costPerSignupNoData: true },
              changes: [],
            },
            splits: {},
          },
        },
      },
    })
    const view = await getKpiMonth('2027-01')
    expect(view.headlines.find((row) => row.key === 'new_free_signups')?.previousActual).toBe(7)
  })

  it('hides Q1 before March and is not ready while a realistic row is short', async () => {
    mockKpiDb()
    const december = await getKpiMonth('2026-12')
    expect(december.q1).toBeNull()

    const march = await getKpiMonth('2027-03')
    expect(march.q1).not.toBeNull()
    expect(march.q1?.ready).toBe(false)
  })
})
