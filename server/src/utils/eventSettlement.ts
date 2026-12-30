import { getClient, query } from '../config/db.js'
import { sendEmail } from './emailService.js'
import {
  buildCaptainStatementEmailHTML,
  buildCaptainStatementEmailText,
  buildSettlementPayoutReminderEmailHTML,
  buildSettlementPayoutReminderEmailText,
} from './emailTemplates.js'
import { getTicketRules } from './ticketRules.js'
import { effectiveCaptainSharePct, getEventPlannerSettings } from './eventPlanner.js'
import { isPaidPlannerType, roundKes, sharesForType } from './eventPlannerCalc.js'
import {
  buildCaptainTicketWeights,
  loadZoneCaptains,
  loadZoneTicketAttribution,
  splitZonePayoutAmount,
} from './payoutSplit.js'

export class SettlementError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

export interface ZoneUsage {
  regionId: string
  regionName: string
  /** Active captains who will share the zone's amount by members' used tickets. */
  captainCount: number
  usedTickets: number
}

export interface SettlementLine extends ZoneUsage {
  amount: number
}

export interface SettlementBreakdown {
  /** Earnings from used tickets only. */
  ticketRevenue: number
  /** Off-site / manual revenue lines. */
  otherRevenue: number
  /** Ticket earnings + other revenue. */
  revenue: number
  costs: number
  grossProfit: number
  pct: number
  usedCount: number
  perTicketValue: number
  captainPool: number
  lines: SettlementLine[]
  publishedPlanner?: boolean
  rewardFundTotal?: number
  managerShare?: number
  hostShare?: number
  hostSharePaid?: number
  hostWithheld?: boolean
  trfcKeeps?: number
  hostRegionId?: string | null
}

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * pct% of gross profit, divided by every used ticket, times each zone's used referral tickets.
 * Other revenue is added into total revenue; gross profit is revenue − costs. A loss pays nothing;
 * zones never pay back. Each payout is rounded to whole shillings.
 */
export function splitCaptainShare(input: {
  revenue: number
  otherRevenue?: number
  costs: number
  pct: number
  usedCount: number
  zones: ZoneUsage[]
}): SettlementBreakdown {
  const ticketRevenue = round2(input.revenue)
  const otherRevenue = round2(input.otherRevenue ?? 0)
  const revenue = round2(ticketRevenue + otherRevenue)
  const grossProfit = round2(Math.max(0, revenue - input.costs))
  const perTicketValue = input.usedCount > 0 ? round2(((input.pct / 100) * grossProfit) / input.usedCount) : 0
  const lines = input.zones.map((zone) => ({
    ...zone,
    amount: Math.round(perTicketValue * zone.usedTickets),
  }))
  return {
    ticketRevenue,
    otherRevenue,
    revenue,
    costs: round2(input.costs),
    grossProfit,
    pct: input.pct,
    usedCount: input.usedCount,
    perTicketValue,
    captainPool: lines.reduce((sum, line) => sum + line.amount, 0),
    lines,
  }
}

async function loadEvent(eventId: string) {
  const result = await query(
    `SELECT id, title, cancelled_at, points_kind, is_community_run, host_region_id, event_date,
            (event_date AT TIME ZONE 'Africa/Nairobi') AS starts_at FROM events WHERE id = $1`,
    [eventId]
  )
  if (result.rows.length === 0) throw new SettlementError('Event not found', 404)
  return result.rows[0] as {
    id: string
    title: string
    cancelled_at: Date | null
    starts_at: Date
    points_kind: string | null
    is_community_run: boolean
    host_region_id: string | null
    event_date: Date
  }
}

async function loadPublishedPlannerSplit(eventId: string) {
  const result = await query(
    `SELECT p.reward_fund::float AS reward_fund, p.captain_share_pct::float AS captain_share_pct,
            p.manager_pct::float AS manager_pct, p.host_pct::float AS host_pct, p.prices_published_at,
            e.points_kind, e.is_community_run, e.host_region_id, e.event_date,
            c.venue_confirmed, c.route_confirmed, c.volunteers_organized
     FROM event_planners p
     JOIN events e ON e.id = p.event_id
     LEFT JOIN event_host_checklists c ON c.event_id = e.id
     WHERE p.event_id = $1`,
    [eventId]
  )
  const row = result.rows[0]
  if (!row?.prices_published_at) return null
  const kind = row.points_kind === 'none' && row.is_community_run ? 'common_run' : row.points_kind
  if (!isPaidPlannerType(kind)) return null
  return row as {
    reward_fund: number
    captain_share_pct: number
    manager_pct: number | null
    host_pct: number | null
    prices_published_at: Date
    points_kind: string
    is_community_run: boolean
    host_region_id: string | null
    event_date: Date
    venue_confirmed: boolean | null
    route_confirmed: boolean | null
    volunteers_organized: boolean | null
  }
}

/** Works out the share from used tickets, other revenue, and recorded costs. Nothing is saved. */
export async function computeSettlement(eventId: string): Promise<SettlementBreakdown> {
  const rules = await getTicketRules()
  const usage = await query(
    `SELECT COUNT(*)::int AS used_count,
            COALESCE(SUM(COALESCE(t.unit_price, ett.price, e.price, 0)), 0)::float AS revenue
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     LEFT JOIN event_ticket_types ett ON ett.id = t.ticket_type_id
     WHERE t.event_id = $1 AND t.payment_status = 'paid'
       AND (t.checked_in_at IS NOT NULL OR t.attendance_status = 'attended')`,
    [eventId]
  )
  const costs = await query(`SELECT COALESCE(SUM(amount), 0)::float AS total FROM event_costs WHERE event_id = $1`, [
    eventId,
  ])
  const otherRevenue = await query(
    `SELECT COALESCE(SUM(amount), 0)::float AS total FROM event_other_revenues WHERE event_id = $1`,
    [eventId]
  )
  const zones = await query(
    `SELECT r.id AS region_id, r.name AS region_name,
            (SELECT COUNT(*)::int FROM captains zc WHERE zc.region_id = r.id AND zc.status = 'active') AS captain_count,
            COUNT(*)::int AS used_tickets
     FROM tickets t
     LEFT JOIN users u ON u.id = t.user_id
     JOIN regions r ON r.id = COALESCE(
       t.referral_region_id,
       CASE WHEN t.created_at >= COALESCE(u.referred_at, '-infinity'::timestamptz) THEN u.referred_by_region_id END
     )
     WHERE t.event_id = $1 AND t.payment_status = 'paid'
       AND (t.checked_in_at IS NOT NULL OR t.attendance_status = 'attended')
       AND NOT EXISTS (
         SELECT 1 FROM captains own
         WHERE own.user_id = t.user_id AND own.region_id = r.id AND own.status = 'active'
       )
     GROUP BY r.id
     ORDER BY used_tickets DESC, r.name`,
    [eventId]
  )
  const zoneUsage = zones.rows.map((row) => ({
    regionId: row.region_id,
    regionName: row.region_name,
    captainCount: Number(row.captain_count ?? 0),
    usedTickets: row.used_tickets,
  }))
  const published = await loadPublishedPlannerSplit(eventId)
  if (!published) {
    return splitCaptainShare({
      revenue: Number(usage.rows[0].revenue),
      otherRevenue: Number(otherRevenue.rows[0].total),
      costs: Number(costs.rows[0].total),
      pct: rules.captainProfitShareEnabled ? rules.captainProfitSharePct : 0,
      usedCount: usage.rows[0].used_count,
      zones: zoneUsage,
    })
  }

  const settings = await getEventPlannerSettings()
  const kind =
    published.points_kind === 'none' && published.is_community_run ? 'common_run' : published.points_kind
  const settled = await query(`SELECT pct FROM event_settlements WHERE event_id = $1`, [eventId])
  const shares = sharesForType(kind, settings, {
    captainSharePct: published.captain_share_pct,
    managerPct: published.manager_pct,
    hostPct: published.host_pct,
  })
  const pct = effectiveCaptainSharePct(
    published.event_date,
    shares.captainSharePct,
    settings,
    settled.rows.length > 0
  )
  const usedCount = Number(usage.rows[0].used_count)
  const rewardFundTotal = roundKes(usedCount * Number(published.reward_fund || 0))
  const ticketRevenue = round2(Number(usage.rows[0].revenue))
  const other = round2(Number(otherRevenue.rows[0].total))
  const revenue = round2(ticketRevenue + other)
  const costTotal = round2(Number(costs.rows[0].total))
  const grossProfit = round2(Math.max(0, revenue - costTotal - rewardFundTotal))
  const captain = splitCaptainShare({
    revenue: ticketRevenue,
    otherRevenue: other,
    costs: costTotal + rewardFundTotal,
    pct,
    usedCount,
    zones: zoneUsage,
  })
  const remainder = round2(Math.max(0, grossProfit - captain.captainPool))
  const managerShare = remainder > 0 ? roundKes((shares.managerPct / 100) * remainder) : 0
  const hostShare = remainder > 0 ? roundKes((shares.hostPct / 100) * remainder) : 0
  const checklistDone = Boolean(
    published.venue_confirmed && published.route_confirmed && published.volunteers_organized
  )
  const hostSharePaid = kind === 'common_run' && checklistDone && published.host_region_id ? hostShare : 0
  return {
    ...captain,
    costs: costTotal,
    grossProfit,
    publishedPlanner: true,
    rewardFundTotal,
    managerShare,
    hostShare,
    hostSharePaid,
    hostWithheld: hostShare > 0 && hostSharePaid === 0,
    trfcKeeps: roundKes(remainder - managerShare - hostSharePaid),
    hostRegionId: published.host_region_id,
  }
}

export async function getSettlement(eventId: string) {
  const event = await loadEvent(eventId)
  const saved = await query(
    `SELECT s.revenue::float AS revenue, s.other_revenue::float AS other_revenue, s.costs::float AS costs,
            s.gross_profit::float AS gross_profit, s.pct::float AS pct, s.used_count,
            s.per_ticket_value::float AS per_ticket_value, s.captain_pool::float AS captain_pool,
            s.reward_fund_total::float AS reward_fund_total, s.manager_share::float AS manager_share,
            s.host_share::float AS host_share, s.host_share_paid::float AS host_share_paid,
            s.trfc_keeps::float AS trfc_keeps, s.host_region_id,
            s.approved_at, au.name AS approved_by_name
     FROM event_settlements s LEFT JOIN users au ON au.id = s.approved_by
     WHERE s.event_id = $1`,
    [eventId]
  )
  const lines = saved.rows.length
    ? await query(
        `SELECT l.region_id, r.name AS region_name, cu.name AS captain_name, l.used_tickets,
                l.amount::float AS amount, cc.status AS commission_status
         FROM event_settlement_lines l
         JOIN regions r ON r.id = l.region_id
         LEFT JOIN users cu ON cu.id = l.captain_id
         LEFT JOIN captain_commissions cc ON cc.source_type = 'event_share' AND cc.source_id = l.id
         WHERE l.event_id = $1 ORDER BY l.used_tickets DESC, r.name`,
        [eventId]
      )
    : null
  const costs = await query(
    `SELECT id, label, amount::float AS amount, created_at FROM event_costs WHERE event_id = $1 ORDER BY created_at`,
    [eventId]
  )
  const otherRevenues = await query(
    `SELECT id, label, amount::float AS amount, created_at FROM event_other_revenues WHERE event_id = $1 ORDER BY created_at`,
    [eventId]
  )
  const rules = await getTicketRules()
  return {
    event: { id: event.id, title: event.title, starts_at: event.starts_at, cancelled: Boolean(event.cancelled_at) },
    enabled: rules.captainProfitShareEnabled,
    costs: costs.rows,
    otherRevenues: otherRevenues.rows,
    preview: saved.rows.length ? null : await computeSettlement(eventId),
    settlement: saved.rows.length
      ? {
          ...saved.rows[0],
          lines: lines!.rows,
          publishedPlanner: saved.rows[0].trfc_keeps != null,
          hostWithheld:
            Number(saved.rows[0].host_share ?? 0) > 0 && Number(saved.rows[0].host_share_paid ?? 0) === 0,
          payout_due: new Date(new Date(event.starts_at).getTime() + PAYOUT_DAYS * DAY_MS),
        }
      : null,
  }
}

export async function addEventCost(eventId: string, label: unknown, amount: unknown, userId: string) {
  await loadEvent(eventId)
  const text = typeof label === 'string' ? label.trim() : ''
  const value = Number(amount)
  if (!text || text.length > 150) throw new SettlementError('Enter a cost description (up to 150 characters)')
  if (!Number.isFinite(value) || value < 0) throw new SettlementError('Enter a cost amount of 0 or more')
  await assertNotSettled(eventId)
  const result = await query(
    `INSERT INTO event_costs (event_id, label, amount, created_by) VALUES ($1, $2, $3, $4)
     RETURNING id, label, amount::float AS amount, created_at`,
    [eventId, text, round2(value), userId]
  )
  return result.rows[0]
}

export async function deleteEventCost(eventId: string, costId: string) {
  await assertNotSettled(eventId)
  const result = await query('DELETE FROM event_costs WHERE id = $1 AND event_id = $2 RETURNING id', [costId, eventId])
  if (result.rows.length === 0) throw new SettlementError('Cost not found', 404)
}

export async function addEventOtherRevenue(eventId: string, label: unknown, amount: unknown, userId: string) {
  await loadEvent(eventId)
  const text = typeof label === 'string' ? label.trim() : ''
  const value = Number(amount)
  if (!text || text.length > 150) throw new SettlementError('Enter a revenue description (up to 150 characters)')
  if (!Number.isFinite(value) || value < 0) throw new SettlementError('Enter a revenue amount of 0 or more')
  await assertNotSettled(eventId)
  const result = await query(
    `INSERT INTO event_other_revenues (event_id, label, amount, created_by) VALUES ($1, $2, $3, $4)
     RETURNING id, label, amount::float AS amount, created_at`,
    [eventId, text, round2(value), userId]
  )
  return result.rows[0]
}

export async function deleteEventOtherRevenue(eventId: string, revenueId: string) {
  await assertNotSettled(eventId)
  const result = await query('DELETE FROM event_other_revenues WHERE id = $1 AND event_id = $2 RETURNING id', [
    revenueId,
    eventId,
  ])
  if (result.rows.length === 0) throw new SettlementError('Other revenue not found', 404)
}

async function assertNotSettled(eventId: string) {
  const settled = await query('SELECT 1 FROM event_settlements WHERE event_id = $1', [eventId])
  if (settled.rows.length) throw new SettlementError('This event is already settled', 409)
}

/** Saves the settlement and adds each zone's share as an approved commission, ready for payout. */
export async function approveSettlement(eventId: string, userId: string) {
  const event = await loadEvent(eventId)
  const rules = await getTicketRules()
  if (!rules.captainProfitShareEnabled) throw new SettlementError('The captains’ profit share is turned off')
  if (event.cancelled_at) throw new SettlementError('Cancelled events have no profit share')
  if (new Date(event.starts_at).getTime() > Date.now()) throw new SettlementError('The event has not happened yet')

  const breakdown = await computeSettlement(eventId)
  const client = await getClient()
  try {
    await client.query('BEGIN')
    const inserted = breakdown.publishedPlanner
      ? await client.query(
          `INSERT INTO event_settlements
             (event_id, revenue, other_revenue, costs, gross_profit, pct, used_count, per_ticket_value, captain_pool, approved_by,
              reward_fund_total, manager_share, host_share, host_share_paid, trfc_keeps, host_region_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
          [
            eventId,
            breakdown.revenue,
            breakdown.otherRevenue,
            breakdown.costs,
            breakdown.grossProfit,
            breakdown.pct,
            breakdown.usedCount,
            breakdown.perTicketValue,
            breakdown.captainPool,
            userId,
            breakdown.rewardFundTotal ?? 0,
            breakdown.managerShare ?? 0,
            breakdown.hostShare ?? 0,
            breakdown.hostSharePaid ?? 0,
            breakdown.trfcKeeps ?? null,
            breakdown.hostRegionId ?? null,
          ]
        )
      : await client.query(
          `INSERT INTO event_settlements
             (event_id, revenue, other_revenue, costs, gross_profit, pct, used_count, per_ticket_value, captain_pool, approved_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
          [
            eventId,
            breakdown.revenue,
            breakdown.otherRevenue,
            breakdown.costs,
            breakdown.grossProfit,
            breakdown.pct,
            breakdown.usedCount,
            breakdown.perTicketValue,
            breakdown.captainPool,
            userId,
          ]
        )
    if (inserted.rows.length === 0) throw new SettlementError('This event is already settled', 409)

    for (const line of breakdown.lines) {
      const saved = await client.query(
        `INSERT INTO event_settlement_lines (event_id, region_id, used_tickets, amount)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [eventId, line.regionId, line.usedTickets, line.amount]
      )
      if (line.amount > 0) {
        await client.query(
          `INSERT INTO captain_commissions
             (region_id, referred_user_id, source_type, source_id, match_method, base_amount, rate, amount, status, approved_at)
           VALUES ($1, NULL, 'event_share', $2, 'event', $3, 1, $3, 'approved', NOW())
           ON CONFLICT (source_type, source_id) DO NOTHING`,
          [line.regionId, saved.rows[0].id, line.amount]
        )
      }
    }

    if (breakdown.publishedPlanner && (breakdown.hostSharePaid ?? 0) > 0 && breakdown.hostRegionId) {
      const hostLine = await client.query(
        `INSERT INTO event_settlement_host_lines (event_id, region_id, amount)
         VALUES ($1, $2, $3) RETURNING id`,
        [eventId, breakdown.hostRegionId, breakdown.hostSharePaid]
      )
      await client.query(
        `INSERT INTO captain_commissions
           (region_id, referred_user_id, source_type, source_id, match_method, base_amount, rate, amount, status, approved_at)
         VALUES ($1, NULL, 'event_host', $2, 'event', $3, 1, $3, 'approved', NOW())
         ON CONFLICT (source_type, source_id) DO NOTHING`,
        [breakdown.hostRegionId, hostLine.rows[0].id, breakdown.hostSharePaid]
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }

  for (const line of breakdown.lines) {
    await sendZoneStatements(eventId, line, event.title, breakdown.perTicketValue).catch((error) =>
      console.error('Failed to send captain statements:', error)
    )
  }
  return breakdown
}

/** Emails every active captain of the zone the zone's amount and their ticket-weighted share. */
async function sendZoneStatements(
  eventId: string,
  line: SettlementLine,
  eventTitle: string,
  perTicketValue: number
) {
  const captains = await loadZoneCaptains(line.regionId)
  if (captains.length === 0) return
  const attribution = await loadZoneTicketAttribution(eventId, line.regionId)
  const weights = buildCaptainTicketWeights(captains, attribution)
  const shares = splitZonePayoutAmount(line.amount, captains, attribution)
  const ticketsByCaptain = new Map((weights ?? []).map((w) => [w.captainId, w.creditedTickets]))
  for (const share of shares) {
    if (!share.email || share.amount <= 0) continue
    const data = {
      name: share.name,
      zoneName: line.regionName,
      eventTitle,
      usedTickets: line.usedTickets,
      yourTickets: ticketsByCaptain.get(share.captainId) ?? 0,
      perTicketValue,
      amount: line.amount,
      captainCount: captains.length,
      yourShare: share.amount,
    }
    sendEmail({
      to: share.email,
      subject: `Your profit share: ${eventTitle}`,
      html: buildCaptainStatementEmailHTML(data),
      text: buildCaptainStatementEmailText(data),
    }).catch((error) => console.error('Failed to send captain statement:', error))
  }
}

/** Captains' shares are paid within this many days of the event. */
export const PAYOUT_DAYS = 7
/** Admins are reminded about unpaid shares this many days after the event. */
const PAYOUT_REMINDER_AFTER_DAYS = 5
const DAY_MS = 86_400_000

/**
 * Emails every admin once per settled event whose captain shares are still unpaid
 * `PAYOUT_REMINDER_AFTER_DAYS` after the event, so they are paid within `PAYOUT_DAYS`.
 */
export async function remindUnpaidSettlements(now = new Date()): Promise<number> {
  const due = await query(
    `SELECT s.event_id, e.title, (e.event_date AT TIME ZONE 'Africa/Nairobi') AS starts_at
     FROM event_settlements s JOIN events e ON e.id = s.event_id
     WHERE s.payout_reminded_at IS NULL
       AND (e.event_date AT TIME ZONE 'Africa/Nairobi') <= $1
       AND (
         EXISTS (
           SELECT 1 FROM event_settlement_lines l
           JOIN captain_commissions cc ON cc.source_type = 'event_share' AND cc.source_id = l.id
           WHERE l.event_id = s.event_id AND cc.status = 'approved'
         )
         OR EXISTS (
           SELECT 1 FROM event_settlement_host_lines h
           JOIN captain_commissions cc ON cc.source_type = 'event_host' AND cc.source_id = h.id
           WHERE h.event_id = s.event_id AND cc.status = 'approved'
         )
       )`,
    [new Date(now.getTime() - PAYOUT_REMINDER_AFTER_DAYS * DAY_MS)]
  )
  if (due.rows.length === 0) return 0
  const admins = await query(`SELECT email FROM users WHERE role = 'admin' AND email IS NOT NULL`)
  const recipients = admins.rows.map((r: { email: string }) => r.email)

  let reminded = 0
  for (const row of due.rows as { event_id: string; title: string; starts_at: Date }[]) {
    const claimed = await query(
      `UPDATE event_settlements SET payout_reminded_at = $2 WHERE event_id = $1 AND payout_reminded_at IS NULL RETURNING event_id`,
      [row.event_id, now]
    )
    if (claimed.rows.length === 0) continue
    const unpaid = await query(
      `SELECT zone_name, amount, captain_count FROM (
         SELECT r.name AS zone_name, cc.amount::float AS amount,
                (SELECT COUNT(*)::int FROM captains zc WHERE zc.region_id = r.id AND zc.status = 'active') AS captain_count
         FROM event_settlement_lines l
         JOIN captain_commissions cc ON cc.source_type = 'event_share' AND cc.source_id = l.id
         JOIN regions r ON r.id = l.region_id
         WHERE l.event_id = $1 AND cc.status = 'approved'
         UNION ALL
         SELECT r.name AS zone_name, cc.amount::float AS amount,
                (SELECT COUNT(*)::int FROM captains zc WHERE zc.region_id = r.id AND zc.status = 'active') AS captain_count
         FROM event_settlement_host_lines h
         JOIN captain_commissions cc ON cc.source_type = 'event_host' AND cc.source_id = h.id
         JOIN regions r ON r.id = h.region_id
         WHERE h.event_id = $1 AND cc.status = 'approved'
       ) unpaid
       ORDER BY amount DESC`,
      [row.event_id]
    )
    const data = {
      eventTitle: row.title,
      dueDate: new Date(new Date(row.starts_at).getTime() + PAYOUT_DAYS * DAY_MS),
      unpaid: unpaid.rows.map((r: { zone_name: string; captain_count: number; amount: number }) => ({
        zoneName: r.zone_name,
        captainCount: Number(r.captain_count ?? 0),
        amount: Number(r.amount),
      })),
    }
    for (const to of recipients) {
      sendEmail({
        to,
        subject: `Captain payouts due: ${row.title}`,
        html: buildSettlementPayoutReminderEmailHTML(data),
        text: buildSettlementPayoutReminderEmailText(data),
      }).catch((error) => console.error('Failed to send payout reminder:', error))
    }
    reminded++
  }
  return reminded
}
