import { query } from '../config/db.js'
import { getCaptainPointsSettings } from './captainPoints.js'
import { previousMonth } from './captainLadder.js'
import { getTotalWeeks } from './programProgress.js'
import {
  AT_RISK_AFTER_SATURDAYS,
  FLAG_MIN_FOLLOW_UPS,
  FLAGGED_AFTER_SATURDAYS,
  NEW_MEMBER_DAYS,
} from './captainZone.js'
import {
  KPI_START_MONTH,
  KpiDashboardError,
  parseKpiMonth,
  type KpiKind,
  type KpiRow,
  type KpiUnit,
  type KpiValue,
} from './kpiDashboard.js'

export interface KpiCaptainBoardView {
  month: string
  previousMonth: string | null
  captainId: string | null
  name: string
  zone: string | null
  points: number | null
  reachedSafeLine: boolean | null
  frozen: boolean
  headlines: KpiRow[]
  stock: KpiRow[]
  metrics: KpiRow[]
  care: KpiRow[]
  retention: KpiRow
  whatsappHeadcount: number | null
}

interface CaptainActuals {
  newFreeSignups: number
  newPaidMemberships: number
  saturday3Plus: number
  programSalesKes: number
  ticketsSold: number
  points: KpiValue
  freeAccounts: number
  paidMemberships: number
  whatsappShare: KpiValue
  membershipRevenue: number
  renewals: number
  cancellations: number
  programSaleCount: number
  membershipRevenueMonth: number
  merchSales: number
  payoutShare: KpiValue
  graduations: number
  testimonials: number
  eventFeedback: number
  issuesReported: number
  issuesSolved: KpiValue
  warnings: KpiValue
  relegations: KpiValue
  followUps: number
  meetings: KpiValue
  reports: KpiValue
  careAtRisk: number
  careFlagged: number
  careRemoved: number
  removalsMonth: number
  retention: KpiValue
  whatsappHeadcount: number | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function monthStart(month: string): string {
  return `${month}-01`
}

function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function value(n: number): KpiValue {
  return { actual: n, noData: false }
}

function noData(): KpiValue {
  return { actual: null, noData: true }
}

function captainMatch(column: string): string {
  return `((($2::text = 'none') AND ${column} IS NULL) OR ($2::text <> 'none' AND ${column} = $2::uuid))`
}

function row(
  spec: { key: string; label: string; unit: KpiUnit; kind: KpiKind },
  current: KpiValue,
  previous: KpiValue | null,
  colour: KpiRow['colour'] = null
): KpiRow {
  return {
    key: spec.key,
    label: spec.label,
    kind: spec.kind,
    unit: spec.unit,
    actual: current.actual,
    noData: current.noData,
    previousActual: previous ? previous.actual : null,
    previousNoData: previous ? previous.noData : false,
    floor: null,
    realistic: null,
    stretch: null,
    colour,
  }
}

async function countValue(sql: string, params: unknown[]): Promise<number> {
  const result = await query(sql, params)
  return num(result.rows[0]?.n)
}

async function loadCaptainIdentity(captainKey: string): Promise<{
  captainId: string | null
  name: string
  zone: string | null
}> {
  if (captainKey === 'none') return { captainId: null, name: 'No captain', zone: null }
  if (!UUID.test(captainKey)) throw new KpiDashboardError('Captain not found', 404)
  const result = await query(
    `SELECT c.user_id, u.name, r.name AS zone
     FROM captains c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN regions r ON r.id = c.region_id
     WHERE c.user_id = $1 AND c.status = 'active'`,
    [captainKey]
  )
  const row = result.rows[0]
  if (!row) throw new KpiDashboardError('Captain not found', 404)
  return {
    captainId: String(row.user_id),
    name: String(row.name || 'Captain'),
    zone: row.zone == null ? null : String(row.zone),
  }
}

async function loadPoints(month: string, captainKey: string, line: number): Promise<{
  points: KpiValue
  reachedSafeLine: boolean | null
}> {
  if (captainKey === 'none') return { points: noData(), reachedSafeLine: null }
  const closed = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  const result =
    closed.rows[0]?.status === 'closed'
      ? await query(
          `SELECT month_score AS n FROM captain_month_results WHERE month = $1 AND captain_id = $2`,
          [month, captainKey]
        )
      : await query(
          `SELECT COALESCE(SUM(points), 0)::int AS n
           FROM captain_points_ledger
           WHERE captain_id = $1 AND month = $2`,
          [captainKey, month]
        )
  const points = num(result.rows[0]?.n)
  return { points: value(points), reachedSafeLine: points >= line }
}

async function loadGraduations(month: string, captainKey: string): Promise<number> {
  const result = await query(
    `SELECT p.user_id, p.program, COUNT(*)::int AS weeks, MAX(p.submitted_at) AS finished_at, u.captain_id
     FROM program_checkins p
     LEFT JOIN users u ON u.id = p.user_id
     GROUP BY p.user_id, p.program, u.captain_id`
  )
  const start = monthStart(month)
  const weeksByProgram = new Map<string, number>()
  let count = 0
  for (const item of result.rows) {
    const captainId = item.captain_id == null ? null : String(item.captain_id)
    if (captainKey === 'none' ? captainId != null : captainId !== captainKey) continue
    const program = String(item.program)
    if (!weeksByProgram.has(program)) weeksByProgram.set(program, await getTotalWeeks(program))
    const totalWeeks = weeksByProgram.get(program) ?? 0
    if (totalWeeks <= 0 || num(item.weeks) < totalWeeks) continue
    const finished = new Date(item.finished_at)
    const monthStartDate = new Date(`${start}T00:00:00+03:00`)
    const next = new Date(monthStartDate)
    next.setMonth(next.getMonth() + 1)
    if (finished >= monthStartDate && finished < next) count += 1
  }
  return count
}

async function loadCare(month: string, captainKey: string) {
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
         AND ${captainMatch('u.captain_id')}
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
    [start, captainKey]
  )
  const removalsMonth = await countValue(
    `SELECT COUNT(*)::int AS n
     FROM member_care_state cs
     JOIN users u ON u.id = cs.member_id
     WHERE ${captainMatch('u.captain_id')}
       AND cs.removed_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
       AND cs.removed_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
    [start, captainKey]
  )
  return {
    atRisk: num(result.rows[0]?.at_risk),
    flagged: num(result.rows[0]?.flagged),
    removed: num(result.rows[0]?.removed),
    removalsMonth,
  }
}

async function loadRetention(month: string, captainKey: string): Promise<KpiValue> {
  if (month < '2027-03') return noData()
  const joiners = await countValue(
    `WITH first_paid AS (
       SELECT DISTINCT ON (m.user_id) m.user_id, m.price_type, m.paid_at
       FROM memberships m
       WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
       ORDER BY m.user_id, m.paid_at ASC
     )
     SELECT COUNT(*)::int AS n
     FROM first_paid f
     JOIN users u ON u.id = f.user_id
     WHERE f.price_type <> 'renewal'
       AND ${captainMatch('u.captain_id')}
       AND f.paid_at >= ('2027-01-01'::timestamp AT TIME ZONE 'Africa/Nairobi')
       AND f.paid_at < ('2027-02-01'::timestamp AT TIME ZONE 'Africa/Nairobi')`,
    [monthStart(month), captainKey]
  )
  if (joiners === 0) return noData()
  const retained = await countValue(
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
       SELECT DISTINCT s.user_id, (e.event_date AT TIME ZONE 'Africa/Nairobi')::date AS day
       FROM scans s
       JOIN events e ON e.id = s.event_id
       WHERE e.cancelled_at IS NULL
         AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
         AND e.event_date >= '2027-03-01'::timestamp
         AND e.event_date < '2027-04-01'::timestamp
         AND e.event_date <= NOW()
     )
     SELECT ROUND(1000.0 * COUNT(*) FILTER (
              WHERE (SELECT COUNT(*) FROM march m WHERE m.user_id = j.user_id) >= 2
            ) / COUNT(*)) / 10 AS n
     FROM january_joiners j
     JOIN users u ON u.id = j.user_id
     WHERE j.price_type <> 'renewal'
       AND ${captainMatch('u.captain_id')}
       AND j.paid_at >= ('2027-01-01'::timestamp AT TIME ZONE 'Africa/Nairobi')
       AND j.paid_at < ('2027-02-01'::timestamp AT TIME ZONE 'Africa/Nairobi')`,
    [monthStart(month), captainKey]
  )
  return { actual: retained, noData: false }
}

async function loadCaptainActuals(month: string, captainKey: string, line: number): Promise<CaptainActuals> {
  const start = monthStart(month)
  const params = [start, captainKey]
  const points = await loadPoints(month, captainKey, line)
  const none = captainKey === 'none'

  const [
    newFreeSignups,
    newPaidMemberships,
    saturday3Plus,
    programSalesKes,
    ticketsSold,
    freeAccounts,
    paidMemberships,
    membershipRevenue,
    renewals,
    cancellations,
    programSaleCount,
    membershipRevenueMonth,
    merchSales,
    testimonials,
    eventFeedback,
    issuesReported,
    followUps,
  ] = await Promise.all([
    countValue(
      `SELECT COUNT(*)::int AS n FROM users u
       WHERE u.role IN ('member', 'captain') AND u.deletion_requested_at IS NULL
         AND ${captainMatch('u.captain_id')}
         AND u.created_at >= $1::timestamp AND u.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `WITH first_paid AS (
         SELECT DISTINCT ON (m.user_id) m.user_id, m.price_type, m.paid_at
         FROM memberships m
         WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
         ORDER BY m.user_id, m.paid_at ASC
       )
       SELECT COUNT(*)::int AS n
       FROM first_paid f
       JOIN users u ON u.id = f.user_id
       WHERE f.price_type <> 'renewal'
         AND ${captainMatch('u.captain_id')}
         AND f.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND f.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      params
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
         WHERE u.role = 'member' AND u.deletion_requested_at IS NULL
           AND ${captainMatch('u.captain_id')}
           AND e.cancelled_at IS NULL
           AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
           AND e.event_date >= $1::timestamp
           AND e.event_date < ($1::date + INTERVAL '1 month')
           AND e.event_date <= NOW()
       )
       SELECT COUNT(*)::int AS n
       FROM (SELECT user_id FROM attendance GROUP BY user_id HAVING COUNT(*) >= 3) qualified`,
      params
    ),
    countValue(
      `SELECT COALESCE(SUM(s.amount), 0)::float AS n
       FROM signups s
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
         AND ${captainMatch('u.captain_id')}
         AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM tickets t
       WHERE t.payment_status = 'paid'
         AND ${captainMatch('t.referral_captain_id')}
         AND t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM users u
       WHERE u.role IN ('member', 'captain') AND u.deletion_requested_at IS NULL
         AND ${captainMatch('u.captain_id')}
         AND u.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COUNT(DISTINCT m.user_id)::int AS n
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.status = 'paid'
         AND ${captainMatch('u.captain_id')}
         AND m.starts_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
         AND m.ends_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
         AND (m.cancelled_at IS NULL OR m.cancelled_at >= (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi'))`,
      params
    ),
    countValue(
      `SELECT COALESCE(SUM(m.amount), 0)::float AS n
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
         AND ${captainMatch('u.captain_id')}
         AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.status = 'paid' AND m.price_type = 'renewal' AND m.paid_at IS NOT NULL
         AND ${captainMatch('u.captain_id')}
         AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.cancelled_at IS NOT NULL
         AND ${captainMatch('u.captain_id')}
         AND m.cancelled_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND m.cancelled_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM signups s
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
         AND ${captainMatch('u.captain_id')}
         AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COALESCE(SUM(m.amount), 0)::float AS n FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
         AND ${captainMatch('u.captain_id')}
         AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      params
    ),
    countValue(
      `SELECT COALESCE(SUM(o.total_amount), 0)::float AS n FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       WHERE o.payment_status = 'paid'
         AND ${captainMatch('u.captain_id')}
         AND o.created_at >= $1::timestamp AND o.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM testimonials t
       LEFT JOIN users u ON u.id = t.user_id
       WHERE ${captainMatch('u.captain_id')}
         AND t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM event_replies r
       JOIN users u ON u.id = r.user_id
       WHERE r.kind = 'feedback'
         AND ${captainMatch('u.captain_id')}
         AND r.created_at >= $1::timestamp AND r.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM member_issues i
       WHERE i.kind = 'issue' AND ${captainMatch('i.captain_id')}
         AND i.created_at >= $1::timestamp AND i.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COUNT(*)::int AS n FROM captain_member_actions a
       WHERE a.kind = 'follow_up' AND ${captainMatch('a.captain_id')}
         AND a.created_at >= $1::timestamp AND a.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
  ])

  const issueRows = await query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE solved_at IS NOT NULL AND solved_at <= created_at + INTERVAL '7 days')::int AS solved
     FROM member_issues i
     WHERE i.kind = 'issue' AND ${captainMatch('i.captain_id')}
       AND i.created_at >= $1::timestamp AND i.created_at < ($1::date + INTERVAL '1 month')`,
    params
  )
  const issueTotal = num(issueRows.rows[0]?.total)
  const issuesSolved =
    issueTotal === 0
      ? noData()
      : value(Math.round((num(issueRows.rows[0]?.solved) / issueTotal) * 1000) / 10)

  let whatsappShare = noData()
  let whatsappHeadcount: number | null = null
  if (!none) {
    const size = await query(
      `SELECT headcount FROM captain_whatsapp_group_sizes WHERE captain_id = $1 AND month = $2`,
      [captainKey, month]
    )
    if (size.rows[0] && num(size.rows[0].headcount) > 0) {
      whatsappHeadcount = num(size.rows[0].headcount)
      const accounts = await countValue(
        `SELECT COUNT(*)::int AS n FROM users
         WHERE role = 'member' AND deletion_requested_at IS NULL
           AND captain_id = $1
           AND created_at < ($2::date + INTERVAL '1 month')`,
        [captainKey, start]
      )
      whatsappShare = value(Math.round((accounts / whatsappHeadcount) * 1000) / 10)
    }
  }

  const [commissions, membershipPay, programPay, merchPay, ticketPay] = await Promise.all([
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::float AS n FROM captain_commissions
       WHERE status IN ('pending', 'approved', 'paid')
         AND ${captainMatch('captain_id')}
         AND created_at >= $1::timestamp AND created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
    countValue(
      `SELECT COALESCE(SUM(m.amount), 0)::float AS n FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
         AND ${captainMatch('u.captain_id')}
         AND m.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND m.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
      params
    ),
    Promise.resolve(programSalesKes),
    Promise.resolve(merchSales),
    countValue(
      `SELECT COALESCE(SUM(COALESCE(t.unit_price, ett.price, e.price, 0)), 0)::float AS n
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       LEFT JOIN event_ticket_types ett ON ett.id = t.ticket_type_id
       WHERE t.payment_status = 'paid'
         AND ${captainMatch('t.referral_captain_id')}
         AND t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')`,
      params
    ),
  ])
  const revenue = membershipPay + programPay + merchPay + ticketPay
  const payoutShare = revenue <= 0 ? noData() : value(Math.round((commissions / revenue) * 1000) / 10)

  const closed = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  let warnings = noData()
  let relegations = noData()
  if (!none && closed.rows[0]?.status === 'closed') {
    const outcome = await query(
      `SELECT outcome FROM captain_month_results WHERE month = $1 AND captain_id = $2`,
      [month, captainKey]
    )
    warnings = value(outcome.rows[0]?.outcome === 'warning' ? 1 : 0)
    relegations = value(outcome.rows[0]?.outcome === 'relegated' ? 1 : 0)
  }

  const meetings = none
    ? noData()
    : value(
        await countValue(
          `SELECT COUNT(*)::int AS n
           FROM captain_meeting_attendance a
           JOIN captain_meetings m ON m.id = a.meeting_id
           WHERE a.captain_id = $2 AND a.status = 'present'
             AND m.meeting_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
             AND m.meeting_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')`,
          params
        )
      )
  const reports = none
    ? noData()
    : value(
        await countValue(
          `SELECT COUNT(*)::int AS n FROM captain_reports
           WHERE captain_id = $1 AND period_key LIKE $2 AND status IN ('on_time', 'late')`,
          [captainKey, `${month}-%`]
        )
      )

  const [graduations, care, retention] = await Promise.all([
    loadGraduations(month, captainKey),
    loadCare(month, captainKey),
    loadRetention(month, captainKey),
  ])

  return {
    newFreeSignups,
    newPaidMemberships,
    saturday3Plus,
    programSalesKes,
    ticketsSold,
    points: points.points,
    freeAccounts,
    paidMemberships,
    whatsappShare,
    membershipRevenue,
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
    warnings,
    relegations,
    followUps,
    meetings,
    reports,
    careAtRisk: care.atRisk,
    careFlagged: care.flagged,
    careRemoved: care.removed,
    removalsMonth: care.removalsMonth,
    retention,
    whatsappHeadcount,
  }
}

function asValue(raw: number | KpiValue): KpiValue {
  return typeof raw === 'number' ? value(raw) : raw
}

export function overlayBoardPrevious(board: KpiCaptainBoardView, previous: KpiCaptainBoardView): KpiCaptainBoardView {
  const overlay = (rows: KpiRow[], previousRows: KpiRow[]) => {
    const byKey = new Map(previousRows.map((item) => [item.key, item]))
    return rows.map((item) => {
      const prev = byKey.get(item.key)
      if (!prev) return item
      return { ...item, previousActual: prev.actual, previousNoData: prev.noData }
    })
  }
  return {
    ...board,
    headlines: overlay(board.headlines, previous.headlines),
    stock: overlay(board.stock, previous.stock),
    metrics: overlay(board.metrics, previous.metrics),
    care: overlay(board.care, previous.care),
    retention: overlay([board.retention], [previous.retention])[0],
  }
}

export async function buildLiveKpiCaptainBoard(monthInput: unknown, captainInput: unknown): Promise<KpiCaptainBoardView> {
  const month = parseKpiMonth(monthInput || '')
  const captainKey = String(captainInput || '').trim() || 'none'
  const identity = await loadCaptainIdentity(captainKey)
  const settings = await getCaptainPointsSettings()
  const line = settings.monthlySafeLine
  const prev = previousMonth(month)
  const previousKey = prev >= KPI_START_MONTH ? prev : null
  const [current, previous, points] = await Promise.all([
    loadCaptainActuals(month, captainKey === 'none' ? 'none' : identity.captainId || captainKey, line),
    previousKey
      ? loadCaptainActuals(previousKey, captainKey === 'none' ? 'none' : identity.captainId || captainKey, line)
      : Promise.resolve(null),
    loadPoints(month, captainKey === 'none' ? 'none' : identity.captainId || captainKey, line),
  ])

  const prevOf = (pick: (row: CaptainActuals) => number | KpiValue) =>
    previous ? asValue(pick(previous)) : null

  const pointsColour =
    points.reachedSafeLine == null ? null : points.reachedSafeLine ? 'green' : 'red'

  return {
    month,
    previousMonth: previousKey,
    captainId: identity.captainId,
    name: identity.name,
    zone: identity.zone,
    points: points.points.actual,
    reachedSafeLine: points.reachedSafeLine,
    frozen: false,
    headlines: [
      row({ key: 'new_free_signups', label: 'New free sign-ups', unit: 'count', kind: 'flow' }, value(current.newFreeSignups), prevOf((r) => r.newFreeSignups)),
      row({ key: 'new_paid_memberships', label: 'New paid memberships', unit: 'count', kind: 'flow' }, value(current.newPaidMemberships), prevOf((r) => r.newPaidMemberships)),
      row({ key: 'saturday_3plus', label: 'Members at 3 or more Saturdays', unit: 'count', kind: 'flow' }, value(current.saturday3Plus), prevOf((r) => r.saturday3Plus)),
      row({ key: 'program_sales_kes', label: 'Program sales', unit: 'kes', kind: 'flow' }, value(current.programSalesKes), prevOf((r) => r.programSalesKes)),
      row({ key: 'tickets_sold', label: 'Tickets sold', unit: 'count', kind: 'flow' }, value(current.ticketsSold), prevOf((r) => r.ticketsSold)),
      row({ key: 'captain_points', label: 'Points', unit: 'count', kind: 'flow' }, current.points, previous ? previous.points : null, pointsColour),
    ],
    stock: [
      row({ key: 'free_accounts', label: 'Free accounts', unit: 'count', kind: 'stock' }, value(current.freeAccounts), prevOf((r) => r.freeAccounts)),
      row({ key: 'paid_memberships', label: 'Paid memberships', unit: 'count', kind: 'stock' }, value(current.paidMemberships), prevOf((r) => r.paidMemberships)),
      row({ key: 'whatsapp_share', label: 'WhatsApp account share', unit: 'percent', kind: 'stock' }, current.whatsappShare, previous ? previous.whatsappShare : null),
      row({ key: 'membership_revenue', label: 'Membership revenue', unit: 'kes', kind: 'stock' }, value(current.membershipRevenue), prevOf((r) => r.membershipRevenue)),
    ],
    metrics: [
      row({ key: 'renewals', label: 'Renewals', unit: 'count', kind: 'flow' }, value(current.renewals), prevOf((r) => r.renewals)),
      row({ key: 'cancellations', label: 'Cancellations', unit: 'count', kind: 'flow' }, value(current.cancellations), prevOf((r) => r.cancellations)),
      row({ key: 'program_sale_count', label: 'Program sales (count)', unit: 'count', kind: 'flow' }, value(current.programSaleCount), prevOf((r) => r.programSaleCount)),
      row({ key: 'membership_revenue_month', label: 'Membership revenue this month', unit: 'kes', kind: 'flow' }, value(current.membershipRevenueMonth), prevOf((r) => r.membershipRevenueMonth)),
      row({ key: 'merch_sales', label: 'Merch sales', unit: 'kes', kind: 'flow' }, value(current.merchSales), prevOf((r) => r.merchSales)),
      row({ key: 'payout_share', label: 'Captain payouts as a share of revenue', unit: 'percent', kind: 'flow' }, current.payoutShare, previous ? previous.payoutShare : null),
      row({ key: 'program_graduations', label: 'Program graduations', unit: 'count', kind: 'flow' }, value(current.graduations), prevOf((r) => r.graduations)),
      row({ key: 'testimonials', label: 'Testimonials received', unit: 'count', kind: 'flow' }, value(current.testimonials), prevOf((r) => r.testimonials)),
      row({ key: 'event_feedback', label: 'Event feedback received', unit: 'count', kind: 'flow' }, value(current.eventFeedback), prevOf((r) => r.eventFeedback)),
      row({ key: 'issues_reported', label: 'Issues reported', unit: 'count', kind: 'flow' }, value(current.issuesReported), prevOf((r) => r.issuesReported)),
      row({ key: 'issues_solved_7d', label: 'Issues solved within 7 days', unit: 'percent', kind: 'flow' }, current.issuesSolved, previous ? previous.issuesSolved : null),
      row({ key: 'captain_warnings', label: 'Captain warnings', unit: 'count', kind: 'flow' }, current.warnings, previous ? previous.warnings : null),
      row({ key: 'captain_relegations', label: 'Captain relegations', unit: 'count', kind: 'flow' }, current.relegations, previous ? previous.relegations : null),
      row({ key: 'follow_ups', label: 'Follow-ups', unit: 'count', kind: 'flow' }, value(current.followUps), prevOf((r) => r.followUps)),
      row({ key: 'meetings_attended', label: 'Meetings attended', unit: 'count', kind: 'flow' }, current.meetings, previous ? previous.meetings : null),
      row({ key: 'reports_sent', label: 'Reports sent', unit: 'count', kind: 'flow' }, current.reports, previous ? previous.reports : null),
    ],
    care: [
      row({ key: 'care_at_risk', label: 'Members at risk', unit: 'count', kind: 'stock' }, value(current.careAtRisk), prevOf((r) => r.careAtRisk)),
      row({ key: 'care_flagged', label: 'Members flagged', unit: 'count', kind: 'stock' }, value(current.careFlagged), prevOf((r) => r.careFlagged)),
      row({ key: 'care_removed', label: 'Members removed', unit: 'count', kind: 'stock' }, value(current.careRemoved), prevOf((r) => r.careRemoved)),
      row({ key: 'removals_month', label: 'Removals this month', unit: 'count', kind: 'flow' }, value(current.removalsMonth), prevOf((r) => r.removalsMonth)),
    ],
    retention: row(
      { key: 'march_retention', label: 'January paid joiners still coming to 2 or more Saturdays in March', unit: 'percent', kind: 'flow' },
      current.retention,
      previous ? previous.retention : null
    ),
    whatsappHeadcount: current.whatsappHeadcount,
  }
}

export async function getKpiCaptainBoard(monthInput: unknown, captainInput: unknown): Promise<KpiCaptainBoardView> {
  const month = parseKpiMonth(monthInput || '')
  const captainKey = String(captainInput || '').trim() || 'none'
  const { loadClosedSnapshot } = await import('./kpiPhase3.js')
  const closed = await loadClosedSnapshot(month)
  if (closed?.snapshot?.captainBoards) {
    const frozen = closed.snapshot.captainBoards[captainKey]
    if (!frozen) throw new KpiDashboardError('Captain not found', 404)
    return { ...frozen, month, frozen: true }
  }

  let board = await buildLiveKpiCaptainBoard(month, captainKey)
  const prev = previousMonth(month)
  if (prev >= KPI_START_MONTH) {
    const previousClose = await loadClosedSnapshot(prev)
    const previousBoard = previousClose?.snapshot?.captainBoards?.[captainKey]
    if (previousBoard) board = overlayBoardPrevious(board, previousBoard)
  }
  return board
}
