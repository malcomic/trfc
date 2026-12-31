import { query } from '../config/db.js'
import { getCaptainPointsSettings, nairobiMonthKey } from './captainPoints.js'
import { previousMonth } from './captainLadder.js'

export const KPI_START_MONTH = '2026-12'

export type KpiColour = 'red' | 'yellow' | 'green'
export type KpiKind = 'flow' | 'stock'
export type KpiUnit = 'count' | 'kes' | 'percent'

export class KpiDashboardError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'KpiDashboardError'
  }
}

export interface KpiValue {
  actual: number | null
  noData: boolean
}

export interface KpiRow {
  key: string
  label: string
  kind: KpiKind
  unit: KpiUnit
  actual: number | null
  noData: boolean
  previousActual: number | null
  previousNoData: boolean
  floor: number | null
  realistic: number | null
  stretch: number | null
  colour: KpiColour | null
  activeCaptains?: number
}

export interface KpiMonthView {
  month: string
  previousMonth: string | null
  headlines: KpiRow[]
  stock: KpiRow[]
  metrics: import('./kpiPhase2.js').KpiPhase2View['metrics']
  care: import('./kpiPhase2.js').KpiPhase2View['care']
  retention: import('./kpiPhase2.js').KpiPhase2View['retention']
  scans: import('./kpiPhase2.js').KpiPhase2View['scans']
  paidEvents: import('./kpiPhase2.js').KpiPhase2View['paidEvents']
  whatsapp: import('./kpiPhase2.js').KpiPhase2View['whatsapp']
  manual: import('./kpiPhase2.js').KpiPhase2View['manual']
  changes: import('./kpiPhase2.js').KpiPhase2View['changes']
  close?: import('./kpiPhase3.js').KpiCloseInfo
  q1?: import('./kpiPhase3.js').KpiQ1View | null
}

interface MonthActuals {
  newFreeSignups: number
  newPaidMemberships: number
  saturday3Plus: number
  programSalesKes: number
  paidEventProfit: KpiValue
  captains100: { count: number; activeCaptains: number }
  freeAccounts: number
  paidMemberships: number
  whatsappShare: KpiValue
  membershipRevenue: number
}

const HEADLINES: Array<{ key: keyof MonthActuals | 'paidEventProfit' | 'captains100'; metric: string; label: string; unit: KpiUnit }> = [
  { key: 'newFreeSignups', metric: 'new_free_signups', label: 'New free sign-ups', unit: 'count' },
  { key: 'newPaidMemberships', metric: 'new_paid_memberships', label: 'New paid memberships', unit: 'count' },
  { key: 'saturday3Plus', metric: 'saturday_3plus', label: 'Members at 3 or more Saturdays', unit: 'count' },
  { key: 'programSalesKes', metric: 'program_sales_kes', label: 'Program sales', unit: 'kes' },
  { key: 'paidEventProfit', metric: 'paid_event_trfc_keeps', label: 'Net profit from paid events', unit: 'kes' },
  { key: 'captains100', metric: 'captains_100plus', label: 'Captains scoring 100 or more', unit: 'count' },
]

const STOCK: Array<{ key: keyof MonthActuals; metric: string; label: string; unit: KpiUnit }> = [
  { key: 'freeAccounts', metric: 'free_accounts', label: 'Free accounts', unit: 'count' },
  { key: 'paidMemberships', metric: 'paid_memberships', label: 'Paid memberships', unit: 'count' },
  { key: 'whatsappShare', metric: 'whatsapp_share', label: 'WhatsApp account share', unit: 'percent' },
  { key: 'membershipRevenue', metric: 'membership_revenue', label: 'Membership revenue', unit: 'kes' },
]

export function parseKpiMonth(value: unknown): string {
  const month = String(value || '').trim()
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new KpiDashboardError('Month must be YYYY-MM', 400)
  }
  if (month < KPI_START_MONTH) {
    throw new KpiDashboardError('KPI counting starts in December 2026', 400)
  }
  return month
}

export function kpiColour(
  actual: number | null,
  floor: number | null,
  realistic: number | null
): KpiColour | null {
  if (actual == null || floor == null || realistic == null) return null
  if (actual < floor) return 'red'
  if (actual < realistic) return 'yellow'
  return 'green'
}

function monthStart(month: string): string {
  return `${month}-01`
}

function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function targetNum(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

async function countValue(sql: string, params: unknown[]): Promise<number> {
  const result = await query(sql, params)
  return num(result.rows[0]?.n)
}

async function loadPaidEventProfit(month: string): Promise<KpiValue> {
  const result = await query(
    `SELECT e.event_date, p.closed_at, p.actual_trfc_keeps::float AS actual_trfc_keeps
     FROM events e
     LEFT JOIN event_planners p ON p.event_id = e.id
     WHERE e.cancelled_at IS NULL
       AND (
         e.points_kind IN ('common_run', 'hike', 'fit_fest', 'marathon')
         OR e.is_community_run = true
       )
       AND e.event_date >= $1::timestamp
       AND e.event_date < ($1::date + INTERVAL '1 month')`,
    [monthStart(month)]
  )
  const started = result.rows.filter((row) => new Date(row.event_date).getTime() <= Date.now())
  if (started.length === 0) return { actual: 0, noData: false }
  if (started.some((row) => !row.closed_at)) return { actual: null, noData: true }
  const actual = started.reduce((sum, row) => sum + num(row.actual_trfc_keeps), 0)
  return { actual, noData: false }
}

async function loadCaptains100(month: string): Promise<{ count: number; activeCaptains: number }> {
  const settings = await getCaptainPointsSettings()
  const line = settings.monthlySafeLine
  const closed = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  if (closed.rows[0]?.status === 'closed') {
    const result = await query(
      `SELECT COUNT(*)::int AS active_captains,
              COUNT(*) FILTER (WHERE month_score >= $2)::int AS n
       FROM captain_month_results
       WHERE month = $1`,
      [month, line]
    )
    return {
      count: num(result.rows[0]?.n),
      activeCaptains: num(result.rows[0]?.active_captains),
    }
  }
  const result = await query(
    `SELECT COUNT(*)::int AS active_captains,
            COUNT(*) FILTER (WHERE score >= $2)::int AS n
     FROM (
       SELECT c.user_id, COALESCE(SUM(l.points), 0)::int AS score
       FROM captains c
       LEFT JOIN captain_points_ledger l ON l.captain_id = c.user_id AND l.month = $1
       WHERE c.status = 'active'
       GROUP BY c.user_id
     ) scores`,
    [month, line]
  )
  return {
    count: num(result.rows[0]?.n),
    activeCaptains: num(result.rows[0]?.active_captains),
  }
}

async function loadWhatsappShare(month: string): Promise<KpiValue> {
  const captains = await query(`SELECT user_id FROM captains WHERE status = 'active'`)
  const sizes = await query(
    `SELECT captain_id, headcount FROM captain_whatsapp_group_sizes WHERE month = $1`,
    [month]
  )
  const sizeByCaptain = new Map(sizes.rows.map((row) => [String(row.captain_id), num(row.headcount)]))
  if (captains.rows.length === 0) return { actual: null, noData: true }
  if (captains.rows.some((row) => !sizeByCaptain.has(String(row.user_id)))) {
    return { actual: null, noData: true }
  }
  const headcount = captains.rows.reduce((sum, row) => sum + (sizeByCaptain.get(String(row.user_id)) ?? 0), 0)
  if (headcount <= 0) return { actual: null, noData: true }
  const accounts = await countValue(
    `SELECT COUNT(*)::int AS n
     FROM users
     WHERE role = 'member'
       AND deletion_requested_at IS NULL
       AND captain_id = ANY($1::uuid[])
       AND created_at < ($2::date + INTERVAL '1 month')`,
    [captains.rows.map((row) => row.user_id), monthStart(month)]
  )
  return { actual: Math.round((accounts / headcount) * 1000) / 10, noData: false }
}

async function loadMonthActuals(month: string): Promise<MonthActuals> {
  const start = monthStart(month)
  const [
    newFreeSignups,
    newPaidMemberships,
    saturday3Plus,
    programSalesKes,
    paidEventProfit,
    captains100,
    freeAccounts,
    paidMemberships,
    whatsappShare,
    membershipRevenue,
  ] = await Promise.all([
    countValue(
      `SELECT COUNT(*)::int AS n
       FROM users
       WHERE role IN ('member', 'captain')
         AND deletion_requested_at IS NULL
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    countValue(
      `WITH first_paid AS (
         SELECT DISTINCT ON (user_id) user_id, price_type, paid_at
         FROM memberships
         WHERE status = 'paid'
           AND price_type <> 'gift'
           AND paid_at IS NOT NULL
         ORDER BY user_id, paid_at ASC
       )
       SELECT COUNT(*)::int AS n
       FROM first_paid
       WHERE price_type <> 'renewal'
         AND paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      [start]
    ),
    countValue(
      `WITH scans AS (
         SELECT ec.event_id, ec.user_id FROM event_checkins ec
         UNION
         SELECT t.event_id, t.user_id FROM tickets t
         WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
       ),
       attendance AS (
         SELECT DISTINCT s.user_id, (e.event_date AT TIME ZONE 'Africa/Nairobi')::date AS day
         FROM scans s
         JOIN events e ON e.id = s.event_id
         JOIN users u ON u.id = s.user_id
         WHERE u.role = 'member'
           AND u.deletion_requested_at IS NULL
           AND e.cancelled_at IS NULL
           AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
           AND e.event_date >= $1::timestamp
           AND e.event_date < ($1::date + INTERVAL '1 month')
           AND e.event_date <= NOW()
       )
       SELECT COUNT(*)::int AS n
       FROM (
         SELECT user_id FROM attendance GROUP BY user_id HAVING COUNT(*) >= 3
       ) qualified`,
      [start]
    ),
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::int AS n
       FROM signups
       WHERE payment_status = 'paid'
         AND COALESCE(amount, 0) > 0
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    loadPaidEventProfit(month),
    loadCaptains100(month),
    countValue(
      `SELECT COUNT(*)::int AS n
       FROM users
       WHERE role IN ('member', 'captain')
         AND deletion_requested_at IS NULL
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    countValue(
      `SELECT COUNT(DISTINCT user_id)::int AS n
       FROM memberships
       WHERE status = 'paid'
         AND starts_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
         AND ends_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
         AND (cancelled_at IS NULL OR cancelled_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi'))`,
      [start]
    ),
    loadWhatsappShare(month),
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::float AS n
       FROM memberships
       WHERE status = 'paid'
         AND price_type <> 'gift'
         AND paid_at IS NOT NULL
         AND paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      [start]
    ),
  ])

  return {
    newFreeSignups,
    newPaidMemberships,
    saturday3Plus,
    programSalesKes,
    paidEventProfit,
    captains100,
    freeAccounts,
    paidMemberships,
    whatsappShare,
    membershipRevenue,
  }
}

async function loadTargets(month: string) {
  const result = await query(
    `SELECT metric_key, floor, realistic, stretch
     FROM kpi_targets
     WHERE month = $1`,
    [month]
  )
  return new Map(
    result.rows.map((row) => [
      String(row.metric_key),
      {
        floor: targetNum(row.floor),
        realistic: targetNum(row.realistic),
        stretch: targetNum(row.stretch),
      },
    ])
  )
}

function asValue(raw: number | KpiValue | { count: number; activeCaptains: number }): KpiValue {
  if (typeof raw === 'number') return { actual: raw, noData: false }
  if ('count' in raw) return { actual: raw.count, noData: false }
  return raw
}

function buildRow(
  spec: { key: string; metric: string; label: string; unit: KpiUnit; kind: KpiKind },
  current: MonthActuals,
  previous: MonthActuals | null,
  targets: Map<string, { floor: number | null; realistic: number | null; stretch: number | null }>
): KpiRow {
  const currentValue = asValue(current[spec.key as keyof MonthActuals] as any)
  const previousValue = previous ? asValue(previous[spec.key as keyof MonthActuals] as any) : { actual: null, noData: false }
  const target = targets.get(spec.metric) ?? { floor: null, realistic: null, stretch: null }
  const row: KpiRow = {
    key: spec.metric,
    label: spec.label,
    kind: spec.kind,
    unit: spec.unit,
    actual: currentValue.actual,
    noData: currentValue.noData,
    previousActual: previous ? previousValue.actual : null,
    previousNoData: previous ? previousValue.noData : false,
    floor: target.floor,
    realistic: target.realistic,
    stretch: target.stretch,
    colour: currentValue.noData ? null : kpiColour(currentValue.actual, target.floor, target.realistic),
  }
  if (spec.metric === 'captains_100plus') {
    row.activeCaptains = current.captains100.activeCaptains
  }
  return row
}

export async function buildLiveKpiMonth(monthInput: unknown): Promise<KpiMonthView> {
  const month = parseKpiMonth(monthInput || nairobiMonthKey())
  const prev = previousMonth(month)
  const previousKey = prev >= KPI_START_MONTH ? prev : null
  const [current, previous, targets] = await Promise.all([
    loadMonthActuals(month),
    previousKey ? loadMonthActuals(previousKey) : Promise.resolve(null),
    loadTargets(month),
  ])

  const { loadPhase2Month } = await import('./kpiPhase2.js')
  const phase2 = await loadPhase2Month(
    month,
    previousKey,
    current.newFreeSignups,
    previous ? previous.newFreeSignups : null
  )

  return {
    month,
    previousMonth: previousKey,
    headlines: HEADLINES.map((spec) =>
      buildRow({ ...spec, kind: 'flow' }, current, previous, targets)
    ),
    stock: STOCK.map((spec) => buildRow({ ...spec, kind: 'stock' }, current, previous, targets)),
    ...phase2,
  }
}

export async function getKpiMonth(monthInput: unknown): Promise<KpiMonthView> {
  const month = parseKpiMonth(monthInput || nairobiMonthKey())
  const { applyPreviousSnapshot, attachPhase3, loadClosedSnapshot, readClosedKpiMonth } = await import(
    './kpiPhase3.js'
  )
  const closed = await readClosedKpiMonth(month)
  if (closed) return closed

  let view = await buildLiveKpiMonth(month)
  const prev = previousMonth(month)
  if (prev >= KPI_START_MONTH) {
    const previousClose = await loadClosedSnapshot(prev)
    if (previousClose?.snapshot?.view) {
      view = applyPreviousSnapshot(view, previousClose.snapshot.view)
    }
  }
  return attachPhase3(view)
}
