import { query } from '../config/db.js'
import { getCaptainPointsSettings } from './captainPoints.js'
import { parseKpiMonth } from './kpiDashboard.js'

export { getKpiCaptainBoard } from './kpiCaptainBoard.js'
export type { KpiCaptainBoardView } from './kpiCaptainBoard.js'

export interface KpiCaptainTableRow {
  captainId: string | null
  name: string
  zone: string | null
  points: number | null
  reachedSafeLine: boolean | null
  newFreeSignups: number
  newPaidMemberships: number
  saturday3Plus: number
  programSalesKes: number
  ticketsSold: number
}

export interface KpiCaptainTableView {
  month: string
  frozen: boolean
  captains: KpiCaptainTableRow[]
}

function monthStart(month: string): string {
  return `${month}-01`
}

function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function emptyRow(captainId: string | null, name: string, zone: string | null): KpiCaptainTableRow {
  return {
    captainId,
    name,
    zone,
    points: captainId == null ? null : 0,
    reachedSafeLine: captainId == null ? null : false,
    newFreeSignups: 0,
    newPaidMemberships: 0,
    saturday3Plus: 0,
    programSalesKes: 0,
    ticketsSold: 0,
  }
}

function applyGrouped(
  rows: Array<{ id: string | null; value: unknown }>,
  byId: Map<string, KpiCaptainTableRow>,
  none: KpiCaptainTableRow,
  field: 'newFreeSignups' | 'newPaidMemberships' | 'saturday3Plus' | 'programSalesKes' | 'ticketsSold'
) {
  for (const row of rows) {
    const amount = num(row.value)
    if (row.id == null) {
      none[field] += amount
      continue
    }
    const captain = byId.get(String(row.id))
    if (captain) captain[field] += amount
  }
}

export async function buildLiveKpiCaptainTable(monthInput: unknown): Promise<KpiCaptainTableView> {
  const month = parseKpiMonth(monthInput || '')
  const start = monthStart(month)
  const settings = await getCaptainPointsSettings()
  const line = settings.monthlySafeLine

  const captainsResult = await query(
    `SELECT c.user_id, u.name, r.name AS zone
     FROM captains c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN regions r ON r.id = c.region_id
     WHERE c.status = 'active'
     ORDER BY u.name`
  )

  const byId = new Map<string, KpiCaptainTableRow>()
  const captains = captainsResult.rows.map((row) => {
    const item = emptyRow(String(row.user_id), String(row.name || 'Captain'), row.zone == null ? null : String(row.zone))
    byId.set(item.captainId as string, item)
    return item
  })
  const none = emptyRow(null, 'No captain', null)

  const monthClosed = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  const pointsResult =
    monthClosed.rows[0]?.status === 'closed'
      ? await query(
          `SELECT captain_id AS id, month_score AS value
           FROM captain_month_results
           WHERE month = $1`,
          [month]
        )
      : await query(
          `SELECT c.user_id AS id, COALESCE(SUM(l.points), 0)::int AS value
           FROM captains c
           LEFT JOIN captain_points_ledger l ON l.captain_id = c.user_id AND l.month = $1
           WHERE c.status = 'active'
           GROUP BY c.user_id`,
          [month]
        )

  for (const row of pointsResult.rows) {
    const captain = byId.get(String(row.id))
    if (!captain) continue
    captain.points = num(row.value)
    captain.reachedSafeLine = captain.points >= line
  }

  const [signups, paid, saturdays, programSales, tickets] = await Promise.all([
    query(
      `SELECT u.captain_id AS id, COUNT(*)::int AS value
       FROM users u
       WHERE u.role IN ('member', 'captain') AND u.deletion_requested_at IS NULL
         AND u.created_at >= $1::timestamp AND u.created_at < ($1::date + INTERVAL '1 month')
       GROUP BY u.captain_id`,
      [start]
    ),
    query(
      `WITH first_paid AS (
         SELECT DISTINCT ON (m.user_id) m.user_id, m.price_type, m.paid_at
         FROM memberships m
         WHERE m.status = 'paid' AND m.price_type <> 'gift' AND m.paid_at IS NOT NULL
         ORDER BY m.user_id, m.paid_at ASC
       )
       SELECT u.captain_id AS id, COUNT(*)::int AS value
       FROM first_paid f
       JOIN users u ON u.id = f.user_id
       WHERE f.price_type <> 'renewal'
         AND f.paid_at >= ($1::timestamp AT TIME ZONE 'Africa/Nairobi')
         AND f.paid_at < (($1::date + INTERVAL '1 month') AT TIME ZONE 'Africa/Nairobi')
       GROUP BY u.captain_id`,
      [start]
    ),
    query(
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
           AND e.cancelled_at IS NULL
           AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
           AND e.event_date >= $1::timestamp
           AND e.event_date < ($1::date + INTERVAL '1 month')
           AND e.event_date <= NOW()
       )
       SELECT u.captain_id AS id, COUNT(*)::int AS value
       FROM (
         SELECT user_id FROM attendance GROUP BY user_id HAVING COUNT(*) >= 3
       ) qualified
       JOIN users u ON u.id = qualified.user_id
       GROUP BY u.captain_id`,
      [start]
    ),
    query(
      `SELECT u.captain_id AS id, COALESCE(SUM(s.amount), 0)::float AS value
       FROM signups s
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.payment_status = 'paid' AND COALESCE(s.amount, 0) > 0
         AND s.created_at >= $1::timestamp AND s.created_at < ($1::date + INTERVAL '1 month')
       GROUP BY u.captain_id`,
      [start]
    ),
    query(
      `SELECT t.referral_captain_id AS id, COUNT(*)::int AS value
       FROM tickets t
       WHERE t.payment_status = 'paid'
         AND t.created_at >= $1::timestamp AND t.created_at < ($1::date + INTERVAL '1 month')
       GROUP BY t.referral_captain_id`,
      [start]
    ),
  ])

  applyGrouped(signups.rows, byId, none, 'newFreeSignups')
  applyGrouped(paid.rows, byId, none, 'newPaidMemberships')
  applyGrouped(saturdays.rows, byId, none, 'saturday3Plus')
  applyGrouped(programSales.rows, byId, none, 'programSalesKes')
  applyGrouped(tickets.rows, byId, none, 'ticketsSold')

  return { month, frozen: false, captains: [...captains, none] }
}

export async function getKpiCaptainTable(monthInput: unknown): Promise<KpiCaptainTableView> {
  const month = parseKpiMonth(monthInput || '')
  const { loadClosedSnapshot } = await import('./kpiPhase3.js')
  const closed = await loadClosedSnapshot(month)
  if (closed?.snapshot?.captains) {
    return { ...closed.snapshot.captains, month, frozen: true }
  }
  return buildLiveKpiCaptainTable(month)
}
