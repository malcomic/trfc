import type { PoolClient } from 'pg'
import { query } from '../config/db.js'
import { appendCaptainPoints, nairobiMonthKey, type CaptainPointsKind } from './captainPoints.js'
import {
  captainSeatPrice,
  freeTicketSales,
  isPaidPlannerType,
  nextPointsLevel,
  percentOffAfterSales,
  pointsLevelSales,
  roundKes,
  salesStillNeeded,
} from './eventPlannerCalc.js'
import { nairobiDateString } from './pointsStreak.js'

type Queryable = Pick<PoolClient, 'query'>
const poolDb = { query } as unknown as Queryable

export interface CaptainRewardProgress {
  eventId: string
  title: string
  eventDate: string
  published: boolean
  closed: boolean
  sales: number
  percentOff: number
  freeTicketSales: number | null
  salesStillNeeded: number
  nextLevel: { key: string; salesNeeded: number; salesRemaining: number } | null
  alreadyHasSeat: boolean
  rewardFund: number
  points: {
    quarter: number
    half: number
    threeQuarter: number
    target: number
    extra: number
    awarded: boolean
  }
}

interface PublishedPlanner {
  eventId: string
  title: string
  eventDate: Date
  pointsKind: string
  published: boolean
  closedAt: Date | null
  rewardFund: number
  perHeadCosts: number
  pointsQuarter: number
  pointsHalf: number
  pointsThreeQuarter: number
  pointsTarget: number
  extraTicketPoints: number
}

const LEVELS: Array<{
  key: 'quarter' | 'half' | 'threeQuarter' | 'target'
  kind: CaptainPointsKind
  clawback: CaptainPointsKind
}> = [
  { key: 'quarter', kind: 'ticket_target_quarter', clawback: 'ticket_target_q_back' },
  { key: 'half', kind: 'ticket_target_half', clawback: 'ticket_target_h_back' },
  { key: 'threeQuarter', kind: 'ticket_target_three_quarter', clawback: 'ticket_target_tq_back' },
  { key: 'target', kind: 'ticket_target', clawback: 'ticket_target_back' },
]

async function deterministicUuid(seed: string, db: Queryable = poolDb): Promise<string> {
  const result = await db.query(`SELECT md5($1)::uuid AS id`, [seed])
  return result.rows[0].id as string
}

export async function loadPublishedPlanner(eventId: string, db: Queryable = poolDb): Promise<PublishedPlanner | null> {
  const result = await db.query(
    `SELECT e.id, e.title, e.event_date, e.points_kind, e.is_community_run,
            p.prices_published_at, p.closed_at, p.reward_fund::float AS reward_fund,
            COALESCE(p.points_quarter, s.ticket_points_quarter, 4) AS points_quarter,
            COALESCE(p.points_half, s.ticket_points_half, 4) AS points_half,
            COALESCE(p.points_three_quarter, s.ticket_points_three_quarter, 6) AS points_three_quarter,
            COALESCE(p.points_target, s.ticket_points_target, 6) AS points_target,
            COALESCE(p.extra_ticket_points, s.extra_ticket_points, 1) AS extra_ticket_points,
            COALESCE((
              SELECT SUM(amount) FROM event_planner_cost_lines
              WHERE event_id = e.id AND kind = 'per_head'
            ), 0)::float AS per_head_costs
     FROM events e
     JOIN event_planners p ON p.event_id = e.id
     LEFT JOIN event_planner_settings s ON s.id = 1
     WHERE e.id = $1`,
    [eventId]
  )
  const row = result.rows[0]
  if (!row) return null
  const kind = row.points_kind === 'none' && row.is_community_run ? 'common_run' : row.points_kind
  return {
    eventId: row.id,
    title: row.title,
    eventDate: row.event_date,
    pointsKind: kind,
    published: Boolean(row.prices_published_at) && isPaidPlannerType(kind),
    closedAt: row.closed_at,
    rewardFund: roundKes(Number(row.reward_fund) || 0),
    perHeadCosts: roundKes(Number(row.per_head_costs) || 0),
    pointsQuarter: Number(row.points_quarter) || 0,
    pointsHalf: Number(row.points_half) || 0,
    pointsThreeQuarter: Number(row.points_three_quarter) || 0,
    pointsTarget: Number(row.points_target) || 0,
    extraTicketPoints: Number(row.extra_ticket_points) || 0,
  }
}

export async function isActiveCaptain(userId: string | null | undefined, db: Queryable = poolDb): Promise<boolean> {
  if (!userId) return false
  const result = await db.query(`SELECT 1 FROM captains WHERE user_id = $1 AND status = 'active'`, [userId])
  return result.rows.length > 0
}

/** Paid sales credited to one captain, same attribution as the planner live dashboard. */
export async function countCaptainPaidSales(
  eventId: string,
  captainId: string,
  db: Queryable = poolDb
): Promise<number> {
  const result = await db.query(
    `SELECT COUNT(*)::int AS tickets
     FROM tickets t
     LEFT JOIN users buyer ON buyer.id = t.user_id
     JOIN regions r ON r.id = COALESCE(
       t.referral_region_id,
       CASE WHEN t.created_at >= COALESCE(buyer.referred_at, '-infinity'::timestamptz) THEN buyer.referred_by_region_id END
     )
     JOIN captains c ON c.user_id = buyer.captain_id AND c.region_id = r.id AND c.status = 'active'
     WHERE t.event_id = $1 AND t.payment_status = 'paid' AND c.user_id = $2
       AND NOT EXISTS (
         SELECT 1 FROM captains own
         WHERE own.user_id = t.user_id AND own.region_id = r.id AND own.status = 'active'
       )`,
    [eventId, captainId]
  )
  return Number(result.rows[0]?.tickets ?? 0)
}

export async function captainHasSeat(eventId: string, captainId: string, db: Queryable = poolDb): Promise<boolean> {
  const result = await db.query(
    `SELECT 1 FROM tickets
     WHERE event_id = $1 AND user_id = $2 AND payment_status IN ('pending', 'paid', 'reserved')
     LIMIT 1`,
    [eventId, captainId]
  )
  return result.rows.length > 0
}

export async function captainRewardProgress(
  eventId: string,
  captainId: string,
  db: Queryable = poolDb
): Promise<CaptainRewardProgress | null> {
  const planner = await loadPublishedPlanner(eventId, db)
  if (!planner || !planner.published) return null
  const sales = await countCaptainPaidSales(eventId, captainId, db)
  const target = freeTicketSales(planner.perHeadCosts, planner.rewardFund)
  const percentOff = target ? percentOffAfterSales(sales, target) : 0
  const next = nextPointsLevel(sales, target)
  return {
    eventId: planner.eventId,
    title: planner.title,
    eventDate: new Date(planner.eventDate).toISOString(),
    published: planner.published,
    closed: Boolean(planner.closedAt),
    sales,
    percentOff,
    freeTicketSales: target,
    salesStillNeeded: salesStillNeeded(sales, target),
    nextLevel: next
      ? { key: next.key, salesNeeded: next.salesNeeded, salesRemaining: Math.max(0, next.salesNeeded - sales) }
      : null,
    alreadyHasSeat: await captainHasSeat(eventId, captainId, db),
    rewardFund: planner.rewardFund,
    points: {
      quarter: planner.pointsQuarter,
      half: planner.pointsHalf,
      threeQuarter: planner.pointsThreeQuarter,
      target: planner.pointsTarget,
      extra: planner.extraTicketPoints,
      awarded: Boolean(planner.closedAt),
    },
  }
}

export async function priceCaptainOwnSeat(input: {
  eventId: string
  userId: string | null
  listedPrice: number
  basePrice: number
  seatIndex: number
  db?: Queryable
}): Promise<{ unitPrice: number; discountPct: number | null; rewardFund: number | null }> {
  const db = input.db ?? poolDb
  const listed = roundKes(input.listedPrice)
  if (input.seatIndex > 0 || !(await isActiveCaptain(input.userId, db))) {
    return { unitPrice: listed, discountPct: null, rewardFund: null }
  }
  const progress = await captainRewardProgress(input.eventId, input.userId!, db)
  if (!progress || progress.alreadyHasSeat) {
    return { unitPrice: listed, discountPct: null, rewardFund: null }
  }
  const base = roundKes(input.basePrice)
  return {
    unitPrice: captainSeatPrice(base, progress.rewardFund, progress.percentOff),
    discountPct: progress.percentOff,
    rewardFund: progress.rewardFund,
  }
}

async function extraPointsThisMonth(captainId: string, month: string, db: Queryable): Promise<number> {
  const result = await db.query(
    `SELECT COALESCE(SUM(points), 0)::int AS n
     FROM captain_points_ledger
     WHERE captain_id = $1 AND month = $2
       AND kind IN ('ticket_target_extra', 'ticket_target_x_back')`,
    [captainId, month]
  )
  return Number(result.rows[0]?.n ?? 0)
}

async function extraCap(db: Queryable): Promise<number> {
  const result = await db.query(`SELECT extra_ticket_cap FROM event_planner_settings WHERE id = 1`)
  return Number(result.rows[0]?.extra_ticket_cap ?? 10)
}

async function awardedPoints(
  captainId: string,
  kind: string,
  sourceId: string,
  db: Queryable
): Promise<number> {
  const result = await db.query(
    `SELECT COALESCE(SUM(points), 0)::int AS n
     FROM captain_points_ledger
     WHERE captain_id = $1 AND kind = $2 AND source_type = 'event' AND source_id = $3`,
    [captainId, kind, sourceId]
  )
  return Number(result.rows[0]?.n ?? 0)
}

function reachedLevels(sales: number, target: number) {
  const needed = pointsLevelSales(target)
  return {
    quarter: sales >= needed.quarter,
    half: sales >= needed.half,
    threeQuarter: sales >= needed.threeQuarter,
    target: sales >= needed.target,
  }
}

/** Writes ticket-target points after planner close. Idempotent. */
export async function awardTicketTargetPoints(eventId: string, db: Queryable = poolDb): Promise<void> {
  const planner = await loadPublishedPlanner(eventId, db)
  if (!planner || !isPaidPlannerType(planner.pointsKind)) return
  const target = freeTicketSales(planner.perHeadCosts, planner.rewardFund)
  if (!target) return
  const captains = await db.query(
    `SELECT c.user_id AS captain_id, COUNT(*)::int AS tickets
     FROM tickets t
     LEFT JOIN users buyer ON buyer.id = t.user_id
     JOIN regions r ON r.id = COALESCE(
       t.referral_region_id,
       CASE WHEN t.created_at >= COALESCE(buyer.referred_at, '-infinity'::timestamptz) THEN buyer.referred_by_region_id END
     )
     JOIN captains c ON c.user_id = buyer.captain_id AND c.region_id = r.id AND c.status = 'active'
     WHERE t.event_id = $1 AND t.payment_status = 'paid'
       AND NOT EXISTS (
         SELECT 1 FROM captains own
         WHERE own.user_id = t.user_id AND own.region_id = r.id AND own.status = 'active'
       )
     GROUP BY c.user_id`,
    [eventId]
  )
  const month = nairobiMonthKey(new Date(planner.eventDate))
  const cap = await extraCap(db)
  const pointsByLevel = {
    quarter: planner.pointsQuarter,
    half: planner.pointsHalf,
    threeQuarter: planner.pointsThreeQuarter,
    target: planner.pointsTarget,
  }

  for (const row of captains.rows as Array<{ captain_id: string; tickets: number }>) {
    const sales = Number(row.tickets) || 0
    const reached = reachedLevels(sales, target)
    for (const level of LEVELS) {
      if (!reached[level.key] || pointsByLevel[level.key] <= 0) continue
      const sourceId = await deterministicUuid(`ticket_target:${row.captain_id}:${eventId}:${level.key}`, db)
      await appendCaptainPoints({
        captainId: row.captain_id,
        points: pointsByLevel[level.key],
        kind: level.kind,
        month,
        note: `${planner.title}: ${level.key} of the ticket target`,
        sourceType: 'event',
        sourceId,
      })
    }
    const extraTickets = Math.max(0, sales - target)
    if (extraTickets > 0 && planner.extraTicketPoints > 0) {
      const already = await extraPointsThisMonth(row.captain_id, month, db)
      const remaining = Math.max(0, cap - already)
      const award = Math.min(remaining, extraTickets * planner.extraTicketPoints)
      if (award > 0) {
        const sourceId = await deterministicUuid(`ticket_target:${row.captain_id}:${eventId}:extra`, db)
        await appendCaptainPoints({
          captainId: row.captain_id,
          points: award,
          kind: 'ticket_target_extra',
          month,
          note: `${planner.title}: extra ticket sales`,
          sourceType: 'event',
          sourceId,
        })
      }
    }
  }

  await db.query(`UPDATE event_planners SET captain_rewards_snapshot = $2::jsonb WHERE event_id = $1`, [
    eventId,
    JSON.stringify({ target, awardedAt: new Date().toISOString() }),
  ])
}

/** After a cancel, take back ticket-target points the captain no longer holds. */
export async function clawbackTicketTargetPoints(eventId: string, db: Queryable = poolDb): Promise<void> {
  const planner = await loadPublishedPlanner(eventId, db)
  if (!planner?.closedAt || !isPaidPlannerType(planner.pointsKind)) return
  const target = freeTicketSales(planner.perHeadCosts, planner.rewardFund)
  if (!target) return
  const month = nairobiMonthKey(new Date(planner.eventDate))
  const awarded = await db.query(
    `SELECT DISTINCT captain_id FROM captain_points_ledger
     WHERE source_type = 'event'
       AND kind IN (
         'ticket_target_quarter', 'ticket_target_half', 'ticket_target_three_quarter',
         'ticket_target', 'ticket_target_extra'
       )`
  )
  const pointsByLevel = {
    quarter: planner.pointsQuarter,
    half: planner.pointsHalf,
    threeQuarter: planner.pointsThreeQuarter,
    target: planner.pointsTarget,
  }

  for (const row of awarded.rows as Array<{ captain_id: string }>) {
    const quarterSource = await deterministicUuid(`ticket_target:${row.captain_id}:${eventId}:quarter`, db)
    const extraSourceCheck = await deterministicUuid(`ticket_target:${row.captain_id}:${eventId}:extra`, db)
    const awardedHere =
      (await awardedPoints(row.captain_id, 'ticket_target_quarter', quarterSource, db)) !== 0 ||
      (await awardedPoints(row.captain_id, 'ticket_target_extra', extraSourceCheck, db)) !== 0 ||
      (await awardedPoints(
        row.captain_id,
        'ticket_target',
        await deterministicUuid(`ticket_target:${row.captain_id}:${eventId}:target`, db),
        db
      )) !== 0
    if (!awardedHere) continue
    const sales = await countCaptainPaidSales(eventId, row.captain_id, db)
    const reached = reachedLevels(sales, target)
    for (const level of LEVELS) {
      const sourceId = await deterministicUuid(`ticket_target:${row.captain_id}:${eventId}:${level.key}`, db)
      const held = await awardedPoints(row.captain_id, level.kind, sourceId, db)
      if (held > 0 && !reached[level.key]) {
        const clawId = await deterministicUuid(`ticket_target_back:${row.captain_id}:${eventId}:${level.key}`, db)
        await appendCaptainPoints({
          captainId: row.captain_id,
          points: -held,
          kind: level.clawback,
          month,
          note: `${planner.title}: ticket-target points taken back after a cancel`,
          sourceType: 'event',
          sourceId: clawId,
        })
      }
    }
    const extraSource = await deterministicUuid(`ticket_target:${row.captain_id}:${eventId}:extra`, db)
    const extraHeld = await awardedPoints(row.captain_id, 'ticket_target_extra', extraSource, db)
    const extraShould = Math.max(0, sales - target) * planner.extraTicketPoints
    if (extraHeld > extraShould) {
      const clawId = await deterministicUuid(
        `ticket_target_back:${row.captain_id}:${eventId}:extra:${extraHeld - extraShould}`,
        db
      )
      await appendCaptainPoints({
        captainId: row.captain_id,
        points: extraShould - extraHeld,
        kind: 'ticket_target_x_back',
        month,
        note: `${planner.title}: extra ticket points taken back after a cancel`,
        sourceType: 'event',
        sourceId: clawId,
      })
    }
  }
}

export async function listCaptainEventProgress(captainId: string): Promise<CaptainRewardProgress[]> {
  const events = await query(
    `SELECT e.id
     FROM events e
     JOIN event_planners p ON p.event_id = e.id
     WHERE e.cancelled_at IS NULL
       AND p.prices_published_at IS NOT NULL
       AND (
         e.points_kind IN ('common_run', 'hike', 'fit_fest', 'marathon')
         OR e.is_community_run = true
       )
     ORDER BY e.event_date DESC
     LIMIT 40`
  )
  const rows: CaptainRewardProgress[] = []
  for (const event of events.rows as Array<{ id: string }>) {
    const progress = await captainRewardProgress(event.id, captainId)
    if (progress) rows.push(progress)
  }
  return rows
}

export function nairobiEventDay(at: Date | string): string {
  return nairobiDateString(new Date(at))
}
