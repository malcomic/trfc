import { query } from '../config/db.js'
import { getCaptainPointsSettings, nairobiMonthKey } from './captainPoints.js'
import { enterWhatsappGroupSize, CaptainDutyError } from './captainDuties.js'
import { getEventPlanner } from './eventPlanner.js'
import { isPaidPlannerType } from './eventPlannerCalc.js'
import { getTotalWeeks } from './programProgress.js'
import {
  AT_RISK_AFTER_SATURDAYS,
  FLAG_MIN_FOLLOW_UPS,
  FLAGGED_AFTER_SATURDAYS,
  NEW_MEMBER_DAYS,
} from './captainZone.js'
import {
  KpiDashboardError,
  kpiColour,
  type KpiColour,
  type KpiKind,
  type KpiRow,
  type KpiUnit,
  type KpiValue,
} from './kpiDashboard.js'

export interface KpiEventScanRow {
  eventId: string
  title: string
  eventDate: string
  scanned: number
}

export interface KpiPaidEventRow {
  eventId: string
  title: string
  eventDate: string
  pointsKind: string
  ticketsSold: number | null
  ticketsNoData: boolean
  breakEven: number | null
  target: number | null
  capacity: number | null
  floor: number | null
  realistic: number | null
  stretch: number | null
  colour: KpiColour | null
  profit: number | null
  profitNoData: boolean
  previousProfit: number | null
  previousProfitNoData: boolean
}

export interface KpiWhatsappCaptain {
  captainId: string
  name: string
  headcount: number | null
}

export interface KpiChangeRow {
  id: string
  month: string
  field: string
  oldValue: string | null
  newValue: string | null
  changedBy: string | null
  changedByName: string | null
  createdAt: string
}

export interface KpiSplitRow {
  id: string | null
  name: string
  value: number
}

export interface KpiSplitView {
  month: string
  metric: string
  captains: KpiSplitRow[]
  zones: KpiSplitRow[]
}

export interface KpiPhase2View {
  metrics: KpiRow[]
  care: KpiRow[]
  retention: KpiRow
  scans: KpiEventScanRow[]
  paidEvents: KpiPaidEventRow[]
  whatsapp: KpiWhatsappCaptain[]
  manual: {
    adSpend: number | null
    adSpendNoData: boolean
    costPerSignup: number | null
    costPerSignupNoData: boolean
  }
  changes: KpiChangeRow[]
}

const METRICS: Array<{ key: string; label: string; unit: KpiUnit; kind: KpiKind }> = [
  { key: 'renewals', label: 'Renewals', unit: 'count', kind: 'flow' },
  { key: 'cancellations', label: 'Cancellations', unit: 'count', kind: 'flow' },
  { key: 'program_sale_count', label: 'Program sales (count)', unit: 'count', kind: 'flow' },
  { key: 'membership_revenue_month', label: 'Membership revenue this month', unit: 'kes', kind: 'flow' },
  { key: 'merch_sales', label: 'Merch sales', unit: 'kes', kind: 'flow' },
  { key: 'payout_share', label: 'Captain payouts as a share of revenue', unit: 'percent', kind: 'flow' },
  { key: 'program_graduations', label: 'Program graduations', unit: 'count', kind: 'flow' },
  { key: 'testimonials', label: 'Testimonials received', unit: 'count', kind: 'flow' },
  { key: 'event_feedback', label: 'Event feedback received', unit: 'count', kind: 'flow' },
  { key: 'issues_reported', label: 'Issues reported', unit: 'count', kind: 'flow' },
  { key: 'issues_solved_7d', label: 'Issues solved within 7 days', unit: 'percent', kind: 'flow' },
  { key: 'captain_warnings', label: 'Captain warnings', unit: 'count', kind: 'flow' },
  { key: 'captain_relegations', label: 'Captain relegations', unit: 'count', kind: 'flow' },
  { key: 'captain_avg_points', label: 'Average captain points', unit: 'count', kind: 'flow' },
  { key: 'follow_ups', label: 'Follow-ups', unit: 'count', kind: 'flow' },
  { key: 'meetings_attended', label: 'Meetings attended', unit: 'count', kind: 'flow' },
  { key: 'reports_sent', label: 'Reports sent', unit: 'count', kind: 'flow' },
  { key: 'ad_spend', label: 'Ad spend', unit: 'kes', kind: 'flow' },
  { key: 'cost_per_signup', label: 'Cost per sign-up', unit: 'kes', kind: 'flow' },
]

const CARE: Array<{ key: string; label: string; unit: KpiUnit; kind: KpiKind }> = [
  { key: 'care_at_risk', label: 'Members at risk', unit: 'count', kind: 'stock' },
  { key: 'care_flagged', label: 'Members flagged', unit: 'count', kind: 'stock' },
  { key: 'care_removed', label: 'Members removed', unit: 'count', kind: 'stock' },
  { key: 'removals_month', label: 'Removals this month', unit: 'count', kind: 'flow' },
]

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

function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  return String(value ?? '')
}

async function countValue(sql: string, params: unknown[]): Promise<number> {
  const result = await query(sql, params)
  return num(result.rows[0]?.n)
}

export async function logKpiChange(input: {
  month: string
  field: string
  oldValue: string | null
  newValue: string | null
  adminId: string
}) {
  if (input.oldValue === input.newValue) return
  await query(
    `INSERT INTO kpi_changes (month, field, old_value, new_value, changed_by)
     VALUES ($1, $2, $3, $4, $5)`,
    [input.month, input.field, input.oldValue, input.newValue, input.adminId]
  )
}

export async function loadKpiChanges(month: string, board: 'captains' | 'coaches' = 'captains'): Promise<KpiChangeRow[]> {
  const result = await query(
    `SELECT c.id, c.month, c.field, c.old_value, c.new_value, c.changed_by, u.name AS changed_by_name, c.created_at
     FROM kpi_changes c
     LEFT JOIN users u ON u.id = c.changed_by
     WHERE c.month = $1
       AND (
         ($2 = 'coaches' AND (c.field LIKE 'target:coach_%' OR c.field = 'coach_month_status'))
         OR ($2 = 'captains' AND c.field NOT LIKE 'target:coach_%' AND c.field <> 'coach_month_status')
       )
     ORDER BY c.created_at DESC
     LIMIT 100`,
    [month, board]
  )
  return result.rows.map((row) => ({
    id: String(row.id),
    month: String(row.month),
    field: String(row.field),
    oldValue: row.old_value == null ? null : String(row.old_value),
    newValue: row.new_value == null ? null : String(row.new_value),
    changedBy: row.changed_by == null ? null : String(row.changed_by),
    changedByName: row.changed_by_name == null ? null : String(row.changed_by_name),
    createdAt: asIso(row.created_at),
  }))
}

async function loadTargets(month: string) {
  const result = await query(
    `SELECT metric_key, floor, realistic, stretch FROM kpi_targets WHERE month = $1`,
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

function buildMetricRow(
  spec: { key: string; label: string; unit: KpiUnit; kind: KpiKind },
  current: KpiValue,
  previous: KpiValue | null,
  targets: Map<string, { floor: number | null; realistic: number | null; stretch: number | null }>
): KpiRow {
  const target = targets.get(spec.key) ?? { floor: null, realistic: null, stretch: null }
  return {
    key: spec.key,
    label: spec.label,
    kind: spec.kind,
    unit: spec.unit,
    actual: current.actual,
    noData: current.noData,
    previousActual: previous ? previous.actual : null,
    previousNoData: previous ? previous.noData : false,
    floor: target.floor,
    realistic: target.realistic,
    stretch: target.stretch,
    colour: current.noData ? null : kpiColour(current.actual, target.floor, target.realistic),
  }
}

function value(n: number): KpiValue {
  return { actual: n, noData: false }
}

function noData(): KpiValue {
  return { actual: null, noData: true }
}

async function monthClosed(month: string): Promise<boolean> {
  const closed = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  return closed.rows[0]?.status === 'closed'
}

async function loadGraduations(month: string): Promise<number> {
  const result = await query(
    `SELECT user_id, program, COUNT(*)::int AS weeks, MAX(submitted_at) AS finished_at
     FROM program_checkins
     GROUP BY user_id, program`
  )
  const start = monthStart(month)
  const weeksByProgram = new Map<string, number>()
  let count = 0
  for (const row of result.rows) {
    const program = String(row.program)
    if (!weeksByProgram.has(program)) {
      weeksByProgram.set(program, await getTotalWeeks(program))
    }
    const totalWeeks = weeksByProgram.get(program) ?? 0
    if (totalWeeks <= 0 || num(row.weeks) < totalWeeks) continue
    const finished = new Date(row.finished_at)
    const monthStartDate = new Date(`${start}T00:00:00+03:00`)
    const next = new Date(monthStartDate)
    next.setMonth(next.getMonth() + 1)
    if (finished >= monthStartDate && finished < next) count += 1
  }
  return count
}

async function loadPayoutShare(month: string): Promise<KpiValue> {
  const start = monthStart(month)
  const [commissions, membership, programs, merch, tickets] = await Promise.all([
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::float AS n
       FROM captain_commissions
       WHERE status IN ('pending', 'approved', 'paid')
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::float AS n
       FROM memberships
       WHERE status = 'paid'
         AND price_type <> 'gift'
         AND paid_at IS NOT NULL
         AND paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      [start]
    ),
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::float AS n
       FROM signups
       WHERE payment_status = 'paid'
         AND COALESCE(amount, 0) > 0
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    countValue(
      `SELECT COALESCE(SUM(total_amount), 0)::float AS n
       FROM orders
       WHERE payment_status = 'paid'
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    countValue(
      `SELECT COALESCE(SUM(COALESCE(t.unit_price, ett.price, e.price, 0)), 0)::float AS n
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       LEFT JOIN event_ticket_types ett ON ett.id = t.ticket_type_id
       WHERE t.payment_status = 'paid'
         AND t.created_at >= $1::timestamp
         AND t.created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
  ])
  const revenue = membership + programs + merch + tickets
  if (revenue <= 0) return noData()
  return { actual: Math.round((commissions / revenue) * 1000) / 10, noData: false }
}

async function loadCaptainOutcomes(month: string): Promise<{
  warnings: KpiValue
  relegations: KpiValue
  average: KpiValue
}> {
  const closed = await monthClosed(month)
  if (closed) {
    const result = await query(
      `SELECT COUNT(*) FILTER (WHERE outcome = 'warning')::int AS warnings,
              COUNT(*) FILTER (WHERE outcome = 'relegated')::int AS relegations,
              COALESCE(AVG(month_score), 0)::float AS average
       FROM captain_month_results
       WHERE month = $1`,
      [month]
    )
    return {
      warnings: value(num(result.rows[0]?.warnings)),
      relegations: value(num(result.rows[0]?.relegations)),
      average: value(Math.round(num(result.rows[0]?.average) * 10) / 10),
    }
  }
  const live = await query(
    `SELECT COALESCE(AVG(score), 0)::float AS average
     FROM (
       SELECT c.user_id, COALESCE(SUM(l.points), 0)::int AS score
       FROM captains c
       LEFT JOIN captain_points_ledger l ON l.captain_id = c.user_id AND l.month = $1
       WHERE c.status = 'active'
       GROUP BY c.user_id
     ) scores`,
    [month]
  )
  return {
    warnings: noData(),
    relegations: noData(),
    average: value(Math.round(num(live.rows[0]?.average) * 10) / 10),
  }
}

async function loadCareCounts(month: string): Promise<{
  atRisk: number
  flagged: number
  removed: number
  removalsMonth: number
}> {
  const start = monthStart(month)
  const result = await query(
    `WITH care AS (
       SELECT COALESCE(new_member_days, ${NEW_MEMBER_DAYS}) AS new_member_days,
              COALESCE(at_risk_saturdays, ${AT_RISK_AFTER_SATURDAYS}) AS at_risk_saturdays,
              COALESCE(flagged_saturdays, ${FLAGGED_AFTER_SATURDAYS}) AS flagged_saturdays,
              COALESCE(flag_min_follow_ups, ${FLAG_MIN_FOLLOW_UPS}) AS flag_min_follow_ups
       FROM captain_points_settings WHERE id = 1
     ),
     as_of AS (
       SELECT LEAST(
         NOW(),
         ((($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi') - INTERVAL '1 millisecond')
       ) AS at
     ),
     members AS (
       SELECT u.id, u.created_at, u.captain_id
       FROM users u, as_of
       WHERE u.role = 'member'
         AND u.deletion_requested_at IS NULL
         AND u.created_at <= as_of.at
     ),
     saturdays AS (
       SELECT DISTINCT e.event_date::date AS day
       FROM events e, as_of
       WHERE e.cancelled_at IS NULL
         AND e.event_date <= as_of.at
         AND EXTRACT(DOW FROM e.event_date::date) = 6
     ),
     scans AS (
       SELECT ec.event_id, ec.user_id FROM event_checkins ec
       UNION
       SELECT t.event_id, t.user_id FROM tickets t
       WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
     ),
     last_seen AS (
       SELECT s.user_id, MAX(e.event_date::date) AS last_seen
       FROM scans s
       JOIN events e ON e.id = s.event_id
       JOIN members m ON m.id = s.user_id
       CROSS JOIN as_of
       WHERE e.cancelled_at IS NULL AND e.event_date <= as_of.at
       GROUP BY s.user_id
     ),
     follow_ups AS (
       SELECT a.member_id, COUNT(*)::int AS n
       FROM captain_member_actions a
       CROSS JOIN as_of
       WHERE a.kind = 'follow_up' AND a.created_at <= as_of.at
       GROUP BY a.member_id
     ),
     paid AS (
       SELECT DISTINCT mb.user_id
       FROM memberships mb, as_of
       WHERE mb.status = 'paid'
         AND mb.starts_at <= as_of.at
         AND mb.ends_at >= as_of.at
         AND (mb.cancelled_at IS NULL OR mb.cancelled_at > as_of.at)
     ),
     status AS (
       SELECT m.id,
              CASE
                WHEN cs.removed_at IS NOT NULL
                  AND cs.removed_at <= (SELECT at FROM as_of)
                  AND (cs.restored_at IS NULL OR cs.restored_at < cs.removed_at OR cs.restored_at > (SELECT at FROM as_of))
                  THEN 'removed'
                WHEN m.created_at >= (SELECT at FROM as_of) - make_interval(days => COALESCE((SELECT new_member_days FROM care), ${NEW_MEMBER_DAYS}))
                  THEN 'new'
                WHEN paid.user_id IS NOT NULL THEN 'active'
                WHEN cs.flagged_at IS NOT NULL AND cs.flagged_at <= (SELECT at FROM as_of)
                  THEN 'flagged'
                WHEN COALESCE(missed.n, 0) >= COALESCE((SELECT flagged_saturdays FROM care), ${FLAGGED_AFTER_SATURDAYS})
                  AND COALESCE(follow_ups.n, 0) >= COALESCE((SELECT flag_min_follow_ups FROM care), ${FLAG_MIN_FOLLOW_UPS})
                  THEN 'flagged'
                WHEN COALESCE(missed.n, 0) >= COALESCE((SELECT at_risk_saturdays FROM care), ${AT_RISK_AFTER_SATURDAYS})
                  THEN 'at_risk'
                ELSE 'active'
              END AS status
       FROM members m
       LEFT JOIN last_seen ON last_seen.user_id = m.id
       LEFT JOIN follow_ups ON follow_ups.member_id = m.id
       LEFT JOIN paid ON paid.user_id = m.id
       LEFT JOIN member_care_state cs ON cs.member_id = m.id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS n
         FROM saturdays s
         WHERE s.day > GREATEST(COALESCE(last_seen.last_seen, m.created_at::date), m.created_at::date)
           AND NOT EXISTS (
             SELECT 1 FROM captain_member_excuses ex
             WHERE ex.member_id = m.id AND s.day BETWEEN ex.starts_on AND ex.ends_on
           )
       ) missed ON true
     )
     SELECT COUNT(*) FILTER (WHERE status = 'at_risk')::int AS at_risk,
            COUNT(*) FILTER (WHERE status = 'flagged')::int AS flagged,
            COUNT(*) FILTER (WHERE status = 'removed')::int AS removed
     FROM status`,
    [start]
  )
  const removalsMonth = await countValue(
    `SELECT COUNT(*)::int AS n
     FROM member_care_state
     WHERE removed_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
       AND removed_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
    [start]
  )
  return {
    atRisk: num(result.rows[0]?.at_risk),
    flagged: num(result.rows[0]?.flagged),
    removed: num(result.rows[0]?.removed),
    removalsMonth,
  }
}

async function loadRetention(month: string): Promise<KpiValue> {
  if (month < '2027-03') return noData()
  if (month !== '2027-03' && nairobiMonthKey() < '2027-03') return noData()
  const result = await countValue(
    `WITH january_joiners AS (
       SELECT DISTINCT ON (user_id) user_id, paid_at, price_type
       FROM memberships
       WHERE status = 'paid' AND price_type <> 'gift' AND paid_at IS NOT NULL
       ORDER BY user_id, paid_at ASC
     ),
     scans AS (
       SELECT ec.event_id, ec.user_id FROM event_checkins ec
       UNION
       SELECT t.event_id, t.user_id FROM tickets t
       WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
     ),
     march AS (
       SELECT DISTINCT s.user_id, (e.event_date AT TIME ZONE 'Africa/Nairobi')::date AS day
       FROM scans s
       JOIN events e ON e.id = s.event_id
       WHERE e.cancelled_at IS NULL
         AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
         AND e.event_date >= '2027-03-01'::timestamp
         AND e.event_date < '2027-04-01'::timestamp
         AND e.event_date <= NOW()
     )
     SELECT CASE
              WHEN COUNT(*) = 0 THEN NULL
              ELSE ROUND(1000.0 * COUNT(*) FILTER (
                WHERE (SELECT COUNT(*) FROM march m WHERE m.user_id = j.user_id) >= 2
              ) / COUNT(*)) / 10
            END AS n
     FROM january_joiners j
     WHERE j.price_type <> 'renewal'
       AND j.paid_at >= ('2027-01-01'::timestamp AT TIME ZONE 'Africa/Nairobi')
       AND j.paid_at < ('2027-02-01'::timestamp AT TIME ZONE 'Africa/Nairobi')`,
    []
  )
  if (month !== '2027-03') {
    // Later months still show the March retention figure as the Q1 result.
  }
  if (month < '2027-03') return noData()
  const joiners = await countValue(
    `WITH first_paid AS (
       SELECT DISTINCT ON (user_id) user_id, price_type, paid_at
       FROM memberships
       WHERE status = 'paid' AND price_type <> 'gift' AND paid_at IS NOT NULL
       ORDER BY user_id, paid_at ASC
     )
     SELECT COUNT(*)::int AS n
     FROM first_paid
     WHERE price_type <> 'renewal'
       AND paid_at >= ('2027-01-01'::timestamp AT TIME ZONE 'Africa/Nairobi')
       AND paid_at < ('2027-02-01'::timestamp AT TIME ZONE 'Africa/Nairobi')`,
    []
  )
  if (joiners === 0) return noData()
  return { actual: result, noData: false }
}

async function loadScans(month: string): Promise<KpiEventScanRow[]> {
  const result = await query(
    `WITH scans AS (
       SELECT ec.event_id, ec.user_id FROM event_checkins ec
       UNION
       SELECT t.event_id, t.user_id FROM tickets t
       WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
     )
     SELECT e.id, e.title, e.event_date, COUNT(DISTINCT s.user_id)::int AS scanned
     FROM events e
     LEFT JOIN scans s ON s.event_id = e.id
     WHERE e.cancelled_at IS NULL
       AND e.event_date >= $1::timestamp
       AND e.event_date < ($1::date + INTERVAL '1 month')
       AND e.event_date <= NOW()
     GROUP BY e.id, e.title, e.event_date
     ORDER BY e.event_date, e.title`,
    [monthStart(month)]
  )
  return result.rows.map((row) => ({
    eventId: String(row.id),
    title: String(row.title),
    eventDate: asIso(row.event_date),
    scanned: num(row.scanned),
  }))
}

async function loadPaidEvents(
  month: string,
  targets: Map<string, { floor: number | null; realistic: number | null; stretch: number | null }>
): Promise<KpiPaidEventRow[]> {
  const result = await query(
    `SELECT e.id, e.title, e.event_date, e.points_kind, e.capacity, e.is_community_run,
            p.closed_at, p.actual_tickets, p.actual_trfc_keeps, p.custom_tickets,
            p.previous_event_id, p.previous_profit_manual
     FROM events e
     LEFT JOIN event_planners p ON p.event_id = e.id
     WHERE e.cancelled_at IS NULL
       AND (
         e.points_kind IN ('common_run', 'hike', 'fit_fest', 'marathon')
         OR e.is_community_run = true
       )
       AND e.event_date >= $1::timestamp
       AND e.event_date < ($1::date + INTERVAL '1 month')
     ORDER BY e.event_date, e.title`,
    [monthStart(month)]
  )

  const rows: KpiPaidEventRow[] = []
  for (const row of result.rows) {
    const started = new Date(row.event_date).getTime() <= Date.now()
    let breakEven: number | null = null
    let target: number | null = row.custom_tickets != null ? num(row.custom_tickets) : row.capacity != null ? num(row.capacity) : null
    let previousProfit: number | null = row.previous_profit_manual != null ? num(row.previous_profit_manual) : null
    let ticketsSold: number | null = null
    try {
      const planner = await getEventPlanner(String(row.id))
      breakEven = planner.live?.breakEvenTickets ?? planner.calc?.breakEven?.tickets ?? null
      if (row.custom_tickets == null) {
        target = planner.event?.capacity ?? target
      }
      ticketsSold = row.closed_at && row.actual_tickets != null ? num(row.actual_tickets) : planner.live?.paidTickets ?? 0
      if (previousProfit == null && planner.inputs?.previousProfit != null) {
        previousProfit = num(planner.inputs.previousProfit)
      }
    } catch {
      const paid = await countValue(
        `SELECT COUNT(*)::int AS n FROM tickets WHERE event_id = $1 AND payment_status = 'paid'`,
        [row.id]
      )
      ticketsSold = row.closed_at && row.actual_tickets != null ? num(row.actual_tickets) : paid
    }

    const fitFestJanuary = month === '2027-01' && (row.points_kind === 'fit_fest' || String(row.title).toLowerCase().includes('fit fest'))
    const fitTarget = targets.get('fit_fest_tickets')
    const floor = fitFestJanuary ? breakEven : breakEven
    const realistic = fitFestJanuary ? fitTarget?.realistic ?? 113 : target
    const stretch = fitFestJanuary ? fitTarget?.stretch ?? 150 : row.capacity != null ? num(row.capacity) : target
    const ticketsNoData = !started
    const profitNoData = started && !row.closed_at
    const colour = ticketsNoData || ticketsSold == null ? null : kpiColour(ticketsSold, floor, realistic)

    rows.push({
      eventId: String(row.id),
      title: String(row.title),
      eventDate: asIso(row.event_date),
      pointsKind: String(row.points_kind || (row.is_community_run ? 'common_run' : 'none')),
      ticketsSold: ticketsNoData ? null : ticketsSold,
      ticketsNoData,
      breakEven,
      target,
      capacity: row.capacity != null ? num(row.capacity) : null,
      floor,
      realistic,
      stretch,
      colour,
      profit: profitNoData || !started ? (started ? null : 0) : num(row.actual_trfc_keeps),
      profitNoData: profitNoData || (!started && !row.closed_at),
      previousProfit: previousProfit,
      previousProfitNoData: previousProfit == null,
    })
  }
  return rows.filter((row) => isPaidPlannerType(row.pointsKind) || row.pointsKind === 'common_run')
}

async function loadWhatsappCaptains(month: string): Promise<KpiWhatsappCaptain[]> {
  const result = await query(
    `SELECT c.user_id, u.name, s.headcount
     FROM captains c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN captain_whatsapp_group_sizes s ON s.captain_id = c.user_id AND s.month = $1
     WHERE c.status = 'active'
     ORDER BY u.name`,
    [month]
  )
  return result.rows.map((row) => ({
    captainId: String(row.user_id),
    name: String(row.name),
    headcount: row.headcount == null ? null : num(row.headcount),
  }))
}

async function loadManual(month: string, newFreeSignups: number) {
  const result = await query(`SELECT ad_spend FROM kpi_month_inputs WHERE month = $1`, [month])
  const adSpend = result.rows[0]?.ad_spend == null ? null : num(result.rows[0].ad_spend)
  const adSpendNoData = adSpend == null
  const costPerSignupNoData = adSpendNoData || newFreeSignups <= 0
  return {
    adSpend,
    adSpendNoData,
    costPerSignup: costPerSignupNoData || adSpend == null ? null : Math.round((adSpend / newFreeSignups) * 100) / 100,
    costPerSignupNoData,
  }
}

export async function loadPhase2Month(
  month: string,
  previousMonth: string | null,
  newFreeSignups: number,
  previousNewFreeSignups: number | null
): Promise<KpiPhase2View> {
  const start = monthStart(month)
  const prevStart = previousMonth ? monthStart(previousMonth) : null
  const targets = await loadTargets(month)
  const previousTargets = previousMonth ? await loadTargets(previousMonth) : new Map()

  const loadFlow = async (mStart: string, keyMonth: string) => {
    const settings = await getCaptainPointsSettings()
    void settings
    const [
      renewals,
      cancellations,
      programSaleCount,
      membershipRevenueMonth,
      merchSales,
      payoutShare,
      graduations,
      testimonials,
      eventFeedback,
      issuesReported,
      issuesSolved,
      outcomes,
      followUps,
      meetings,
      reports,
      care,
    ] = await Promise.all([
      countValue(
        `SELECT COUNT(*)::int AS n FROM memberships
         WHERE status = 'paid' AND price_type = 'renewal' AND paid_at IS NOT NULL
           AND paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
           AND paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
        [mStart]
      ),
      countValue(
        `SELECT COUNT(*)::int AS n FROM memberships
         WHERE cancelled_at IS NOT NULL
           AND cancelled_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
           AND cancelled_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
        [mStart]
      ),
      countValue(
        `SELECT COUNT(*)::int AS n FROM signups
         WHERE payment_status = 'paid' AND COALESCE(amount, 0) > 0
           AND created_at >= $1::timestamp
           AND created_at < ($1::date + INTERVAL '1 month')`,
        [mStart]
      ),
      countValue(
        `SELECT COALESCE(SUM(amount), 0)::float AS n FROM memberships
         WHERE status = 'paid' AND price_type <> 'gift' AND paid_at IS NOT NULL
           AND paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
           AND paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
        [mStart]
      ),
      countValue(
        `SELECT COALESCE(SUM(total_amount), 0)::float AS n FROM orders
         WHERE payment_status = 'paid'
           AND created_at >= $1::timestamp
           AND created_at < ($1::date + INTERVAL '1 month')`,
        [mStart]
      ),
      loadPayoutShare(keyMonth),
      loadGraduations(keyMonth),
      countValue(
        `SELECT COUNT(*)::int AS n FROM testimonials
         WHERE created_at >= $1::timestamp
           AND created_at < ($1::date + INTERVAL '1 month')`,
        [mStart]
      ),
      countValue(
        `SELECT COUNT(*)::int AS n FROM event_replies
         WHERE kind = 'feedback'
           AND created_at >= $1::timestamp
           AND created_at < ($1::date + INTERVAL '1 month')`,
        [mStart]
      ),
      countValue(
        `SELECT COUNT(*)::int AS n FROM member_issues
         WHERE kind = 'issue'
           AND created_at >= $1::timestamp
           AND created_at < ($1::date + INTERVAL '1 month')`,
        [mStart]
      ),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (
                  WHERE solved_at IS NOT NULL AND solved_at <= created_at + INTERVAL '7 days'
                )::int AS solved
         FROM member_issues
         WHERE kind = 'issue'
           AND created_at >= $1::timestamp
           AND created_at < ($1::date + INTERVAL '1 month')`,
        [mStart]
      ),
      loadCaptainOutcomes(keyMonth),
      countValue(
        `SELECT COUNT(*)::int AS n FROM captain_member_actions
         WHERE kind = 'follow_up'
           AND created_at >= $1::timestamp
           AND created_at < ($1::date + INTERVAL '1 month')`,
        [mStart]
      ),
      countValue(
        `SELECT COUNT(*)::int AS n
         FROM captain_meeting_attendance a
         JOIN captain_meetings m ON m.id = a.meeting_id
         WHERE a.status = 'present'
           AND m.meeting_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
           AND m.meeting_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
        [mStart]
      ),
      countValue(
        `SELECT COUNT(*)::int AS n FROM captain_reports
         WHERE period_key LIKE $1
           AND status IN ('on_time', 'late')`,
        [`${keyMonth}-%`]
      ),
      loadCareCounts(keyMonth),
    ])

    const issueTotal = num(issuesSolved.rows[0]?.total)
    const issueSolved = num(issuesSolved.rows[0]?.solved)
    const issueShare: KpiValue =
      issueTotal === 0 ? { actual: 0, noData: false } : { actual: Math.round((issueSolved / issueTotal) * 1000) / 10, noData: false }

    return {
      renewals: value(renewals),
      cancellations: value(cancellations),
      program_sale_count: value(programSaleCount),
      membership_revenue_month: value(membershipRevenueMonth),
      merch_sales: value(merchSales),
      payout_share: payoutShare,
      program_graduations: value(graduations),
      testimonials: value(testimonials),
      event_feedback: value(eventFeedback),
      issues_reported: value(issuesReported),
      issues_solved_7d: issueShare,
      captain_warnings: outcomes.warnings,
      captain_relegations: outcomes.relegations,
      captain_avg_points: outcomes.average,
      follow_ups: value(followUps),
      meetings_attended: value(meetings),
      reports_sent: value(reports),
      care,
    }
  }

  const current = await loadFlow(start, month)
  const previous = previousMonth && prevStart ? await loadFlow(prevStart, previousMonth) : null
  const manual = await loadManual(month, newFreeSignups)
  const previousManual =
    previousMonth && previousNewFreeSignups != null ? await loadManual(previousMonth, previousNewFreeSignups) : null

  const { care: _currentCare, ...currentMetrics } = current
  const metricValues: Record<string, KpiValue> = {
    ...currentMetrics,
    ad_spend: manual.adSpendNoData ? noData() : value(manual.adSpend ?? 0),
    cost_per_signup: manual.costPerSignupNoData ? noData() : value(manual.costPerSignup ?? 0),
  }
  const previousMetricValues: Record<string, KpiValue> | null = previous
    ? {
        ...(({ care: _previousCare, ...rest }) => rest)(previous),
        ad_spend: previousManual?.adSpendNoData ? noData() : value(previousManual?.adSpend ?? 0),
        cost_per_signup: previousManual?.costPerSignupNoData ? noData() : value(previousManual?.costPerSignup ?? 0),
      }
    : null

  const retentionValue = await loadRetention(month)
  const previousRetention = previousMonth ? await loadRetention(previousMonth) : null

  return {
    metrics: METRICS.map((spec) =>
      buildMetricRow(spec, metricValues[spec.key] ?? value(0), previousMetricValues ? previousMetricValues[spec.key] ?? value(0) : null, targets)
    ),
    care: CARE.map((spec) => {
      const currentCare =
        spec.key === 'care_at_risk'
          ? value(current.care.atRisk)
          : spec.key === 'care_flagged'
            ? value(current.care.flagged)
            : spec.key === 'care_removed'
              ? value(current.care.removed)
              : value(current.care.removalsMonth)
      const previousCare = previous
        ? spec.key === 'care_at_risk'
          ? value(previous.care.atRisk)
          : spec.key === 'care_flagged'
            ? value(previous.care.flagged)
            : spec.key === 'care_removed'
              ? value(previous.care.removed)
              : value(previous.care.removalsMonth)
        : null
      return buildMetricRow(spec, currentCare, previousCare, targets)
    }),
    retention: buildMetricRow(
      {
        key: 'march_retention',
        label: 'January paid joiners still coming to 2 or more Saturdays in March',
        unit: 'percent',
        kind: 'flow',
      },
      retentionValue,
      previousRetention,
      month === '2027-03' ? targets : previousTargets
    ),
    scans: await loadScans(month),
    paidEvents: await loadPaidEvents(month, targets),
    whatsapp: await loadWhatsappCaptains(month),
    manual,
    changes: await loadKpiChanges(month),
  }
}

const MEMBER_ZONE = `COALESCE(u.referred_by_region_id, cap.region_id)`

function splitBucket(
  rows: Array<{ id: string | null; name: string; value: number }>,
  emptyName: string
): KpiSplitRow[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name || emptyName,
    value: row.value,
  }))
}

function splitView(month: string, metric: string, captains: KpiSplitRow[], zones: KpiSplitRow[]): KpiSplitView {
  return { month, metric, captains, zones }
}

async function captainNameMap() {
  const result = await query(
    `SELECT c.user_id, u.name, c.region_id, r.name AS zone
     FROM captains c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN regions r ON r.id = c.region_id
     WHERE c.status = 'active'`
  )
  return new Map(
    result.rows.map((row) => [
      String(row.user_id),
      {
        name: String(row.name || 'Captain'),
        zoneId: row.region_id == null ? null : String(row.region_id),
        zone: row.zone == null ? 'No zone' : String(row.zone),
      },
    ])
  )
}

function groupCaptainRows(
  rows: Array<{ captainId: string | null; value: number }>,
  names: Map<string, { name: string; zoneId: string | null; zone: string }>
) {
  const captains = new Map<string, KpiSplitRow>()
  const zones = new Map<string, KpiSplitRow>()
  for (const row of rows) {
    const captainKey = row.captainId ?? 'none'
    const info = row.captainId ? names.get(row.captainId) : null
    if (row.captainId && !info) continue
    const captainName = info?.name ?? 'No captain'
    const existing = captains.get(captainKey)
    captains.set(captainKey, {
      id: row.captainId,
      name: captainName,
      value: (existing?.value ?? 0) + row.value,
    })
    const zoneId = info?.zoneId ?? null
    const zoneKey = zoneId ?? 'none'
    const zoneExisting = zones.get(zoneKey)
    zones.set(zoneKey, {
      id: zoneId,
      name: info?.zone ?? 'No zone',
      value: (zoneExisting?.value ?? 0) + row.value,
    })
  }
  return {
    captains: [...captains.values()],
    zones: [...zones.values()],
  }
}

async function computeJsSplit(month: string, metric: string): Promise<KpiSplitView | null> {
  const start = monthStart(month)
  const names = await captainNameMap()

  if (metric === 'ad_spend' || metric === 'cost_per_signup') {
    return splitView(month, metric, [], [])
  }

  if (metric === 'program_graduations') {
    const result = await query(
      `SELECT p.user_id, p.program, COUNT(*)::int AS weeks, MAX(p.submitted_at) AS finished_at, u.captain_id
       FROM program_checkins p
       LEFT JOIN users u ON u.id = p.user_id
       GROUP BY p.user_id, p.program, u.captain_id`
    )
    const weeksByProgram = new Map<string, number>()
    const rows: Array<{ captainId: string | null; value: number }> = []
    const monthStartDate = new Date(`${start}T00:00:00+03:00`)
    const next = new Date(monthStartDate)
    next.setMonth(next.getMonth() + 1)
    for (const item of result.rows) {
      const program = String(item.program)
      if (!weeksByProgram.has(program)) weeksByProgram.set(program, await getTotalWeeks(program))
      const totalWeeks = weeksByProgram.get(program) ?? 0
      if (totalWeeks <= 0 || num(item.weeks) < totalWeeks) continue
      const finished = new Date(item.finished_at)
      if (finished < monthStartDate || finished >= next) continue
      rows.push({ captainId: item.captain_id == null ? null : String(item.captain_id), value: 1 })
    }
    const grouped = groupCaptainRows(rows, names)
    return splitView(month, metric, grouped.captains, grouped.zones)
  }

  if (metric === 'care_at_risk' || metric === 'care_flagged' || metric === 'care_removed') {
    const statusName = metric === 'care_at_risk' ? 'at_risk' : metric === 'care_flagged' ? 'flagged' : 'removed'
    const result = await query(
      `WITH care AS (
         SELECT COALESCE(new_member_days, ${NEW_MEMBER_DAYS}) AS new_member_days,
                COALESCE(at_risk_saturdays, ${AT_RISK_AFTER_SATURDAYS}) AS at_risk_saturdays,
                COALESCE(flagged_saturdays, ${FLAGGED_AFTER_SATURDAYS}) AS flagged_saturdays,
                COALESCE(flag_min_follow_ups, ${FLAG_MIN_FOLLOW_UPS}) AS flag_min_follow_ups
         FROM captain_points_settings WHERE id = 1
       ),
       as_of AS (
         SELECT LEAST(
           NOW(),
           ((($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi') - INTERVAL '1 millisecond')
         ) AS at
       ),
       members AS (
         SELECT u.id, u.created_at, u.captain_id
         FROM users u, as_of
         WHERE u.role = 'member' AND u.deletion_requested_at IS NULL AND u.created_at <= as_of.at
       ),
       saturdays AS (
         SELECT DISTINCT e.event_date::date AS day
         FROM events e, as_of
         WHERE e.cancelled_at IS NULL AND e.event_date <= as_of.at AND EXTRACT(DOW FROM e.event_date::date) = 6
       ),
       scans AS (
         SELECT ec.event_id, ec.user_id FROM event_checkins ec
         UNION
         SELECT t.event_id, t.user_id FROM tickets t
         WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
       ),
       last_seen AS (
         SELECT s.user_id, MAX(e.event_date::date) AS last_seen
         FROM scans s
         JOIN events e ON e.id = s.event_id
         JOIN members m ON m.id = s.user_id
         CROSS JOIN as_of
         WHERE e.cancelled_at IS NULL AND e.event_date <= as_of.at
         GROUP BY s.user_id
       ),
       follow_ups AS (
         SELECT a.member_id, COUNT(*)::int AS n
         FROM captain_member_actions a CROSS JOIN as_of
         WHERE a.kind = 'follow_up' AND a.created_at <= as_of.at
         GROUP BY a.member_id
       ),
       paid AS (
         SELECT DISTINCT mb.user_id
         FROM memberships mb, as_of
         WHERE mb.status = 'paid' AND mb.starts_at <= as_of.at AND mb.ends_at >= as_of.at
           AND (mb.cancelled_at IS NULL OR mb.cancelled_at > as_of.at)
       ),
       status AS (
         SELECT m.id, m.captain_id,
                CASE
                  WHEN cs.removed_at IS NOT NULL
                    AND cs.removed_at <= (SELECT at FROM as_of)
                    AND (cs.restored_at IS NULL OR cs.restored_at < cs.removed_at OR cs.restored_at > (SELECT at FROM as_of))
                    THEN 'removed'
                  WHEN m.created_at >= (SELECT at FROM as_of) - make_interval(days => COALESCE((SELECT new_member_days FROM care), ${NEW_MEMBER_DAYS}))
                    THEN 'new'
                  WHEN paid.user_id IS NOT NULL THEN 'active'
                  WHEN cs.flagged_at IS NOT NULL AND cs.flagged_at <= (SELECT at FROM as_of) THEN 'flagged'
                  WHEN COALESCE(missed.n, 0) >= COALESCE((SELECT flagged_saturdays FROM care), ${FLAGGED_AFTER_SATURDAYS})
                    AND COALESCE(follow_ups.n, 0) >= COALESCE((SELECT flag_min_follow_ups FROM care), ${FLAG_MIN_FOLLOW_UPS})
                    THEN 'flagged'
                  WHEN COALESCE(missed.n, 0) >= COALESCE((SELECT at_risk_saturdays FROM care), ${AT_RISK_AFTER_SATURDAYS})
                    THEN 'at_risk'
                  ELSE 'active'
                END AS status
         FROM members m
         LEFT JOIN last_seen ON last_seen.user_id = m.id
         LEFT JOIN follow_ups ON follow_ups.member_id = m.id
         LEFT JOIN paid ON paid.user_id = m.id
         LEFT JOIN member_care_state cs ON cs.member_id = m.id
         LEFT JOIN LATERAL (
           SELECT COUNT(*)::int AS n FROM saturdays s
           WHERE s.day > GREATEST(COALESCE(last_seen.last_seen, m.created_at::date), m.created_at::date)
             AND NOT EXISTS (
               SELECT 1 FROM captain_member_excuses ex
               WHERE ex.member_id = m.id AND s.day BETWEEN ex.starts_on AND ex.ends_on
             )
         ) missed ON true
       )
       SELECT captain_id, COUNT(*)::int AS value
       FROM status
       WHERE status = $2
       GROUP BY captain_id`,
      [start, statusName]
    )
    const grouped = groupCaptainRows(
      result.rows.map((row) => ({
        captainId: row.captain_id == null ? null : String(row.captain_id),
        value: num(row.value),
      })),
      names
    )
    return splitView(month, metric, grouped.captains, grouped.zones)
  }

  if (metric === 'march_retention') {
    if (month < '2027-03') return splitView(month, metric, [], [])
    const result = await query(
      `WITH january_joiners AS (
         SELECT DISTINCT ON (m.user_id) m.user_id, m.paid_at, m.price_type
         FROM memberships m
         WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
         ORDER BY m.user_id, m.paid_at ASC
       ),
       scans AS (
         SELECT ec.event_id, ec.user_id FROM event_checkins ec
         UNION
         SELECT t.event_id, t.user_id FROM tickets t
         WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
       ),
       march AS (
         SELECT DISTINCT s.user_id
         FROM scans s
         JOIN events e ON e.id = s.event_id
         WHERE e.cancelled_at IS NULL
           AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
           AND e.event_date >= '2027-03-01'::timestamp
           AND e.event_date < '2027-04-01'::timestamp
           AND e.event_date <= NOW()
         GROUP BY s.user_id
         HAVING COUNT(DISTINCT (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) >= 2
       )
       SELECT u.captain_id,
              ROUND(1000.0 * COUNT(*) FILTER (WHERE march.user_id IS NOT NULL) / COUNT(*)) / 10 AS value
       FROM january_joiners j
       JOIN users u ON u.id = j.user_id
       LEFT JOIN march ON march.user_id = j.user_id
       WHERE j.price_type <> 'renewal'
         AND j.paid_at >= ('2027-01-01'::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND j.paid_at < ('2027-02-01'::timestamp AT TIME ZONE 'Africa/Nairobi')
       GROUP BY u.captain_id`
    )
    const grouped = groupCaptainRows(
      result.rows.map((row) => ({
        captainId: row.captain_id == null ? null : String(row.captain_id),
        value: num(row.value),
      })),
      names
    )
    return splitView(month, metric, grouped.captains, grouped.zones)
  }

  if (metric === 'whatsapp_share') {
    const result = await query(
      `SELECT c.user_id AS captain_id,
              CASE WHEN COALESCE(s.headcount, 0) <= 0 THEN NULL
                   ELSE ROUND(1000.0 * COUNT(m.id) / s.headcount) / 10
              END AS value
       FROM captains c
       LEFT JOIN captain_whatsapp_group_sizes s ON s.captain_id = c.user_id AND s.month = $1
       LEFT JOIN users m ON m.captain_id = c.user_id AND m.role = 'member' AND m.deletion_requested_at IS NULL
         AND m.created_at < ($2::date + INTERVAL '1 month')
       WHERE c.status = 'active'
       GROUP BY c.user_id, s.headcount`,
      [month, start]
    )
    const grouped = groupCaptainRows(
      result.rows
        .filter((row) => row.value != null)
        .map((row) => ({ captainId: String(row.captain_id), value: num(row.value) })),
      names
    )
    return splitView(month, metric, grouped.captains, grouped.zones)
  }

  if (metric === 'payout_share') {
    const [commissions, membership, programs, merch, tickets] = await Promise.all([
      query(
        `SELECT captain_id, COALESCE(SUM(amount), 0)::float AS value
         FROM captain_commissions
         WHERE status IN ('pending', 'approved', 'paid')
           AND created_at >= $1::timestamp AND created_at < ($1::date + INTERVAL '1 month')
         GROUP BY captain_id`,
        [start]
      ),
      query(
        `SELECT u.captain_id, COALESCE(SUM(m.amount), 0)::float AS value
         FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
           AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
           AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
         GROUP BY u.captain_id`,
        [start]
      ),
      query(
        `SELECT u.captain_id, COALESCE(SUM(s.amount), 0)::float AS value
         FROM signups s LEFT JOIN users u ON u.id = s.user_id
         WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
           AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')
         GROUP BY u.captain_id`,
        [start]
      ),
      query(
        `SELECT u.captain_id, COALESCE(SUM(o.total_amount), 0)::float AS value
         FROM orders o LEFT JOIN users u ON u.id = o.user_id
         WHERE o.payment_status = 'paid'
           AND o.created_at >= $1::timestamp AND o.created_at < ($1::date + INTERVAL '1 month')
         GROUP BY u.captain_id`,
        [start]
      ),
      query(
        `SELECT t.referral_captain_id AS captain_id,
                COALESCE(SUM(COALESCE(t.unit_price, ett.price, e.price, 0)), 0)::float AS value
         FROM tickets t
         JOIN events e ON e.id = t.event_id
         LEFT JOIN event_ticket_types ett ON ett.id = t.ticket_type_id
         WHERE t.payment_status = 'paid'
           AND t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')
         GROUP BY t.referral_captain_id`,
        [start]
      ),
    ])
    const revenue = new Map<string, number>()
    const commission = new Map<string, number>()
    const add = (map: Map<string, number>, id: unknown, amount: unknown) => {
      const key = id == null ? 'none' : String(id)
      map.set(key, (map.get(key) ?? 0) + num(amount))
    }
    commissions.rows.forEach((row) => add(commission, row.captain_id, row.value))
    ;[membership, programs, merch, tickets].forEach((result) => {
      result.rows.forEach((row) => add(revenue, row.captain_id, row.value))
    })
    const rows: Array<{ captainId: string | null; value: number }> = []
    for (const [key, amount] of revenue) {
      if (amount <= 0) continue
      rows.push({
        captainId: key === 'none' ? null : key,
        value: Math.round(((commission.get(key) ?? 0) / amount) * 1000) / 10,
      })
    }
    const grouped = groupCaptainRows(rows, names)
    return splitView(month, metric, grouped.captains, grouped.zones)
  }

  if (metric === 'issues_solved_7d') {
    const result = await query(
      `SELECT captain_id,
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE solved_at IS NOT NULL AND solved_at <= created_at + INTERVAL '7 days')::int AS solved
       FROM member_issues
       WHERE kind = 'issue'
         AND created_at >= $1::timestamp AND created_at < ($1::date + INTERVAL '1 month')
       GROUP BY captain_id`,
      [start]
    )
    const grouped = groupCaptainRows(
      result.rows
        .filter((row) => num(row.total) > 0)
        .map((row) => ({
          captainId: row.captain_id == null ? null : String(row.captain_id),
          value: Math.round((num(row.solved) / num(row.total)) * 1000) / 10,
        })),
      names
    )
    return splitView(month, metric, grouped.captains, grouped.zones)
  }

  if (metric === 'captains_100plus' || metric === 'captain_avg_points' || metric === 'captain_warnings' || metric === 'captain_relegations') {
    const settings = await getCaptainPointsSettings()
    const closed = await monthClosed(month)
    if ((metric === 'captain_warnings' || metric === 'captain_relegations') && !closed) {
      return splitView(month, metric, [], [])
    }
    const result = closed
      ? await query(
          `SELECT captain_id, month_score, outcome FROM captain_month_results WHERE month = $1`,
          [month]
        )
      : await query(
          `SELECT c.user_id AS captain_id, COALESCE(SUM(l.points), 0)::int AS month_score, NULL AS outcome
           FROM captains c
           LEFT JOIN captain_points_ledger l ON l.captain_id = c.user_id AND l.month = $1
           WHERE c.status = 'active'
           GROUP BY c.user_id`,
          [month]
        )
    const rows = result.rows.map((row) => {
      const score = num(row.month_score)
      let splitValue = score
      if (metric === 'captains_100plus') splitValue = score >= settings.monthlySafeLine ? 1 : 0
      if (metric === 'captain_warnings') splitValue = row.outcome === 'warning' ? 1 : 0
      if (metric === 'captain_relegations') splitValue = row.outcome === 'relegated' ? 1 : 0
      return { captainId: String(row.captain_id), value: splitValue }
    })
    const grouped = groupCaptainRows(rows, names)
    return splitView(month, metric, grouped.captains, grouped.zones)
  }

  return null
}

export async function getKpiSplit(monthInput: unknown, metricInput: unknown): Promise<KpiSplitView> {
  const { parseKpiMonth } = await import('./kpiDashboard.js')
  const month = parseKpiMonth(monthInput)
  const metric = String(metricInput || '').trim()
  if (!metric) throw new KpiDashboardError('Metric is required', 400)
  const { closedSplit } = await import('./kpiPhase3.js')
  const frozen = await closedSplit(month, metric)
  if (frozen) return frozen
  return computeKpiSplit(month, metric)
}

async function computeKpiSplit(month: string, metric: string): Promise<KpiSplitView> {
  const start = monthStart(month)

  if (metric === 'paid_event_trfc_keeps' || metric === 'scans') {
    const events =
      metric === 'scans'
        ? await loadScans(month)
        : (await loadPaidEvents(month, await loadTargets(month))).map((row) => ({
            eventId: row.eventId,
            title: row.title,
            eventDate: row.eventDate,
            scanned: num(row.profit),
          }))
    return {
      month,
      metric,
      captains: events.map((row) => ({ id: row.eventId, name: row.title, value: row.scanned })),
      zones: [],
    }
  }

  const jsSplit = await computeJsSplit(month, metric)
  if (jsSplit) return jsSplit

  const captainSql: Record<string, { sql: string; params: unknown[] }> = {
    new_free_signups: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM users u
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE u.role IN ('member', 'captain') AND u.deletion_requested_at IS NULL
              AND u.created_at >= $1::timestamp AND u.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    new_paid_memberships: {
      sql: `WITH first_paid AS (
              SELECT DISTINCT ON (m.user_id) m.user_id, m.price_type, m.paid_at
              FROM memberships m
              WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
              ORDER BY m.user_id, m.paid_at ASC
            )
            SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM first_paid f
            JOIN users u ON u.id = f.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE f.price_type <> 'renewal'
              AND f.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND f.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    merch_sales: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COALESCE(SUM(o.total_amount), 0)::float AS value
            FROM orders o
            LEFT JOIN users u ON u.id = o.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE o.payment_status = 'paid'
              AND o.created_at >= $1::timestamp AND o.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    payout_share: {
      sql: `SELECT cc.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COALESCE(SUM(cc.amount), 0)::float AS value
            FROM captain_commissions cc
            LEFT JOIN users cu ON cu.id = cc.captain_id
            WHERE cc.status IN ('pending', 'approved', 'paid')
              AND cc.created_at >= $1::timestamp AND cc.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY cc.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    follow_ups: {
      sql: `SELECT a.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM captain_member_actions a
            LEFT JOIN users cu ON cu.id = a.captain_id
            WHERE a.kind = 'follow_up'
              AND a.created_at >= $1::timestamp AND a.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY a.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    program_sales_kes: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COALESCE(SUM(s.amount), 0)::float AS value
            FROM signups s
            LEFT JOIN users u ON u.id = s.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
              AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    program_sale_count: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM signups s
            LEFT JOIN users u ON u.id = s.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
              AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    saturday_3plus: {
      sql: `WITH scans AS (
              SELECT ec.event_id, ec.user_id FROM event_checkins ec
              UNION
              SELECT t.event_id, t.user_id FROM tickets t
              WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
            ),
            attendance AS (
              SELECT DISTINCT s.user_id
              FROM scans s
              JOIN events e ON e.id = s.event_id
              JOIN users u ON u.id = s.user_id
              WHERE u.role = 'member' AND u.deletion_requested_at IS NULL
                AND e.cancelled_at IS NULL
                AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
                AND e.event_date >= $1::timestamp
                AND e.event_date < ($1::date + INTERVAL '1 month')
                AND e.event_date <= NOW()
              GROUP BY s.user_id
              HAVING COUNT(DISTINCT (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) >= 3
            )
            SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM attendance a
            JOIN users u ON u.id = a.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    renewals: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE m.status = 'paid' AND m.price_type = 'renewal' AND m.paid_at IS NOT NULL
              AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    cancellations: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE m.cancelled_at IS NOT NULL
              AND m.cancelled_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.cancelled_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    paid_memberships: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(DISTINCT m.user_id)::int AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE m.status = 'paid'
              AND m.starts_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
              AND m.ends_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
              AND (m.cancelled_at IS NULL OR m.cancelled_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi'))
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    issues_reported: {
      sql: `SELECT i.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM member_issues i
            LEFT JOIN users cu ON cu.id = i.captain_id
            WHERE i.kind = 'issue'
              AND i.created_at >= $1::timestamp AND i.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY i.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    free_accounts: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM users u
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE u.role IN ('member', 'captain') AND u.deletion_requested_at IS NULL
              AND u.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    membership_revenue: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COALESCE(SUM(m.amount), 0)::float AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
              AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    membership_revenue_month: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COALESCE(SUM(m.amount), 0)::float AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
              AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    testimonials: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM testimonials t
            LEFT JOIN users u ON u.id = t.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    event_feedback: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM event_replies r
            JOIN users u ON u.id = r.user_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE r.kind = 'feedback'
              AND r.created_at >= $1::timestamp AND r.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    removals_month: {
      sql: `SELECT u.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM member_care_state cs
            JOIN users u ON u.id = cs.member_id
            LEFT JOIN users cu ON cu.id = u.captain_id
            WHERE cs.removed_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND cs.removed_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY u.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    meetings_attended: {
      sql: `SELECT a.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM captain_meeting_attendance a
            JOIN captain_meetings m ON m.id = a.meeting_id
            LEFT JOIN users cu ON cu.id = a.captain_id
            WHERE a.status = 'present'
              AND m.meeting_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.meeting_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY a.captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
    reports_sent: {
      sql: `SELECT r.captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM captain_reports r
            LEFT JOIN users cu ON cu.id = r.captain_id
            WHERE r.period_key LIKE $1 AND r.status IN ('on_time', 'late')
            GROUP BY r.captain_id, cu.name
            ORDER BY name`,
      params: [`${month}-%`],
    },
    ticket_sales: {
      sql: `SELECT t.referral_captain_id AS id, COALESCE(cu.name, 'No captain') AS name, COUNT(*)::int AS value
            FROM tickets t
            LEFT JOIN users cu ON cu.id = t.referral_captain_id
            WHERE t.payment_status = 'paid'
              AND t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY t.referral_captain_id, cu.name
            ORDER BY name`,
      params: [start],
    },
  }

  const zoneSql: Record<string, { sql: string; params: unknown[] }> = {
    new_free_signups: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM users u
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE u.role IN ('member', 'captain') AND u.deletion_requested_at IS NULL
              AND u.created_at >= $1::timestamp AND u.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    new_paid_memberships: {
      sql: `WITH first_paid AS (
              SELECT DISTINCT ON (m.user_id) m.user_id, m.price_type, m.paid_at
              FROM memberships m
              WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
              ORDER BY m.user_id, m.paid_at ASC
            )
            SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM first_paid f
            JOIN users u ON u.id = f.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE f.price_type <> 'renewal'
              AND f.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND f.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    merch_sales: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COALESCE(SUM(o.total_amount), 0)::float AS value
            FROM orders o
            LEFT JOIN users u ON u.id = o.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE o.payment_status = 'paid'
              AND o.created_at >= $1::timestamp AND o.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    payout_share: {
      sql: `SELECT cap.region_id AS id, COALESCE(r.name, 'No zone') AS name, COALESCE(SUM(cc.amount), 0)::float AS value
            FROM captain_commissions cc
            LEFT JOIN captains cap ON cap.user_id = cc.captain_id
            LEFT JOIN regions r ON r.id = cap.region_id
            WHERE cc.status IN ('pending', 'approved', 'paid')
              AND cc.created_at >= $1::timestamp AND cc.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY cap.region_id, r.name
            ORDER BY name`,
      params: [start],
    },
    follow_ups: {
      sql: `SELECT cap.region_id AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM captain_member_actions a
            LEFT JOIN captains cap ON cap.user_id = a.captain_id
            LEFT JOIN regions r ON r.id = cap.region_id
            WHERE a.kind = 'follow_up'
              AND a.created_at >= $1::timestamp AND a.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY cap.region_id, r.name
            ORDER BY name`,
      params: [start],
    },
    program_sales_kes: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COALESCE(SUM(s.amount), 0)::float AS value
            FROM signups s
            LEFT JOIN users u ON u.id = s.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
              AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    program_sale_count: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM signups s
            LEFT JOIN users u ON u.id = s.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
              AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    saturday_3plus: {
      sql: `WITH scans AS (
              SELECT ec.event_id, ec.user_id FROM event_checkins ec
              UNION
              SELECT t.event_id, t.user_id FROM tickets t
              WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
            ),
            attendance AS (
              SELECT DISTINCT s.user_id
              FROM scans s
              JOIN events e ON e.id = s.event_id
              JOIN users u ON u.id = s.user_id
              WHERE u.role = 'member' AND u.deletion_requested_at IS NULL
                AND e.cancelled_at IS NULL
                AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
                AND e.event_date >= $1::timestamp
                AND e.event_date < ($1::date + INTERVAL '1 month')
                AND e.event_date <= NOW()
              GROUP BY s.user_id
              HAVING COUNT(DISTINCT (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) >= 3
            )
            SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM attendance a
            JOIN users u ON u.id = a.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    renewals: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE m.status = 'paid' AND m.price_type = 'renewal' AND m.paid_at IS NOT NULL
              AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    paid_memberships: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(DISTINCT m.user_id)::int AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE m.status = 'paid'
              AND m.starts_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
              AND m.ends_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
              AND (m.cancelled_at IS NULL OR m.cancelled_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi'))
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    issues_reported: {
      sql: `SELECT cap.region_id AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM member_issues i
            LEFT JOIN captains cap ON cap.user_id = i.captain_id
            LEFT JOIN regions r ON r.id = cap.region_id
            WHERE i.kind = 'issue'
              AND i.created_at >= $1::timestamp AND i.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY cap.region_id, r.name
            ORDER BY name`,
      params: [start],
    },
    free_accounts: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM users u
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE u.role IN ('member', 'captain') AND u.deletion_requested_at IS NULL
              AND u.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    cancellations: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE m.cancelled_at IS NOT NULL
              AND m.cancelled_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.cancelled_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    membership_revenue: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COALESCE(SUM(m.amount), 0)::float AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
              AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    membership_revenue_month: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COALESCE(SUM(m.amount), 0)::float AS value
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
              AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    testimonials: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM testimonials t
            LEFT JOIN users u ON u.id = t.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    event_feedback: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM event_replies er
            JOIN users u ON u.id = er.user_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE er.kind = 'feedback'
              AND er.created_at >= $1::timestamp AND er.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    removals_month: {
      sql: `SELECT ${MEMBER_ZONE} AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM member_care_state cs
            JOIN users u ON u.id = cs.member_id
            LEFT JOIN captains cap ON cap.user_id = u.captain_id
            LEFT JOIN regions r ON r.id = ${MEMBER_ZONE}
            WHERE cs.removed_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND cs.removed_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY ${MEMBER_ZONE}, r.name
            ORDER BY name`,
      params: [start],
    },
    meetings_attended: {
      sql: `SELECT cap.region_id AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM captain_meeting_attendance a
            JOIN captain_meetings m ON m.id = a.meeting_id
            LEFT JOIN captains cap ON cap.user_id = a.captain_id
            LEFT JOIN regions r ON r.id = cap.region_id
            WHERE a.status = 'present'
              AND m.meeting_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
              AND m.meeting_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
            GROUP BY cap.region_id, r.name
            ORDER BY name`,
      params: [start],
    },
    reports_sent: {
      sql: `SELECT cap.region_id AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM captain_reports cr
            LEFT JOIN captains cap ON cap.user_id = cr.captain_id
            LEFT JOIN regions r ON r.id = cap.region_id
            WHERE cr.period_key LIKE $1 AND cr.status IN ('on_time', 'late')
            GROUP BY cap.region_id, r.name
            ORDER BY name`,
      params: [`${month}-%`],
    },
    ticket_sales: {
      sql: `SELECT cap.region_id AS id, COALESCE(r.name, 'No zone') AS name, COUNT(*)::int AS value
            FROM tickets t
            LEFT JOIN captains cap ON cap.user_id = t.referral_captain_id
            LEFT JOIN regions r ON r.id = cap.region_id
            WHERE t.payment_status = 'paid'
              AND t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')
            GROUP BY cap.region_id, r.name
            ORDER BY name`,
      params: [start],
    },
  }

  const captainQuery = captainSql[metric]
  const zoneQuery = zoneSql[metric]
  if (!captainQuery || !zoneQuery) {
    return { month, metric, captains: [], zones: [] }
  }
  const [captains, zones, names] = await Promise.all([
    query(captainQuery.sql, captainQuery.params),
    query(zoneQuery.sql, zoneQuery.params),
    captainNameMap(),
  ])

  return {
    month,
    metric,
    captains: splitBucket(
      captains.rows
        .filter((row) => row.id == null || names.has(String(row.id)))
        .map((row) => ({
          id: row.id == null ? null : String(row.id),
          name: row.id == null ? 'No captain' : names.get(String(row.id))?.name || String(row.name || 'No captain'),
          value: num(row.value),
        })),
      'No captain'
    ),
    zones: splitBucket(
      zones.rows.map((row) => ({
        id: row.id == null ? null : String(row.id),
        name: String(row.name || 'No zone'),
        value: num(row.value),
      })),
      'No zone'
    ),
  }
}

function parseOptionalNumber(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) throw new KpiDashboardError('Targets must be numbers', 400)
  return n
}

export async function saveKpiTargets(
  monthInput: unknown,
  targetsInput: unknown,
  adminId: string
) {
  const { parseKpiMonth } = await import('./kpiDashboard.js')
  const { assertKpiMonthOpen } = await import('./kpiPhase3.js')
  const month = parseKpiMonth(monthInput)
  await assertKpiMonthOpen(month)
  if (!Array.isArray(targetsInput)) throw new KpiDashboardError('Targets must be a list', 400)
  for (const row of targetsInput) {
    const metricKey = String(row?.metricKey || row?.metric_key || '').trim()
    if (!metricKey || metricKey.length > 40) throw new KpiDashboardError('Each target needs a metric key', 400)
    if (metricKey.startsWith('coach_')) throw new KpiDashboardError('Captain targets cannot use a coach_ key', 400)
    const floor = parseOptionalNumber(row?.floor)
    const realistic = parseOptionalNumber(row?.realistic)
    const stretch = parseOptionalNumber(row?.stretch)
    const existing = await query(
      `SELECT floor, realistic, stretch FROM kpi_targets WHERE month = $1 AND metric_key = $2`,
      [month, metricKey]
    )
    const nextValue = JSON.stringify({ floor, realistic, stretch })
    const oldValue = existing.rows[0]
      ? JSON.stringify({
          floor: targetNum(existing.rows[0].floor),
          realistic: targetNum(existing.rows[0].realistic),
          stretch: targetNum(existing.rows[0].stretch),
        })
      : null
    if (oldValue === nextValue) continue
    if (!existing.rows[0] && floor == null && realistic == null && stretch == null) continue
    await query(
      `INSERT INTO kpi_targets (month, metric_key, floor, realistic, stretch)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (month, metric_key) DO UPDATE SET
         floor = EXCLUDED.floor,
         realistic = EXCLUDED.realistic,
         stretch = EXCLUDED.stretch`,
      [month, metricKey, floor, realistic, stretch]
    )
    await logKpiChange({
      month,
      field: `target:${metricKey}`,
      oldValue,
      newValue: nextValue,
      adminId,
    })
  }
  return { month }
}

export async function saveKpiAdSpend(monthInput: unknown, adSpendInput: unknown, adminId: string) {
  const { parseKpiMonth } = await import('./kpiDashboard.js')
  const { assertKpiMonthOpen } = await import('./kpiPhase3.js')
  const month = parseKpiMonth(monthInput)
  await assertKpiMonthOpen(month)
  const adSpend = parseOptionalNumber(adSpendInput)
  if (adSpend != null && adSpend < 0) throw new KpiDashboardError('Ad spend cannot be negative', 400)
  const existing = await query(`SELECT ad_spend FROM kpi_month_inputs WHERE month = $1`, [month])
  const oldValue = existing.rows[0]?.ad_spend == null ? null : String(existing.rows[0].ad_spend)
  await query(
    `INSERT INTO kpi_month_inputs (month, ad_spend, updated_by, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (month) DO UPDATE SET
       ad_spend = EXCLUDED.ad_spend,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [month, adSpend, adminId]
  )
  await logKpiChange({
    month,
    field: 'ad_spend',
    oldValue,
    newValue: adSpend == null ? null : String(adSpend),
    adminId,
  })
  return { month, adSpend }
}

export async function saveKpiWhatsappSize(input: {
  month: unknown
  captainId: unknown
  headcount: unknown
  adminId: string
}) {
  const { parseKpiMonth } = await import('./kpiDashboard.js')
  const { assertKpiMonthOpen } = await import('./kpiPhase3.js')
  const month = parseKpiMonth(input.month)
  await assertKpiMonthOpen(month)
  const captainId = String(input.captainId || '')
  const headcount = Number(input.headcount)
  if (!captainId) throw new KpiDashboardError('Captain is required', 400)
  try {
    return await enterWhatsappGroupSize({
      captainId,
      month,
      headcount,
      adminId: input.adminId,
    })
  } catch (error) {
    if (error instanceof CaptainDutyError) {
      throw new KpiDashboardError(error.message, error.status)
    }
    throw error
  }
}
