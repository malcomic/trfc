import { query } from '../config/db.js'
import { awardTicketTargetPoints, captainRewardProgress } from './eventCaptainRewards.js'
import {
  actualPlannerFigures,
  calculatePlanner,
  comparisonFiguresFrom,
  figuresAt,
  isFreeZonalType,
  isPaidPlannerType,
  PLANNER_EVENT_TYPES,
  plannerComparison,
  publicPrice,
  roundKes,
  sharesForType,
  type PlannerCalcInput,
  type PlannerCalcResult,
  type PlannerComparison,
  type PlannerEventType,
  type PlannerPriceLevel,
} from './eventPlannerCalc.js'
import { nairobiDateString } from './pointsStreak.js'

export class EventPlannerError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

export interface EventPlannerSettings {
  rewardFund: number
  improvementPct: number
  captainSharePct: number
  paidManagerPct: number
  communityManagerPct: number
  communityHostPct: number
  ticketPointsQuarter: number
  ticketPointsHalf: number
  ticketPointsThreeQuarter: number
  ticketPointsTarget: number
  extraTicketPoints: number
  extraTicketCap: number
  captainShareRaisePct: number
  captainShareRaiseAt: string | null
}

export const DEFAULT_PLANNER_SETTINGS: EventPlannerSettings = {
  rewardFund: 200,
  improvementPct: 10,
  captainSharePct: 20,
  paidManagerPct: 20,
  communityManagerPct: 10,
  communityHostPct: 10,
  ticketPointsQuarter: 4,
  ticketPointsHalf: 4,
  ticketPointsThreeQuarter: 6,
  ticketPointsTarget: 6,
  extraTicketPoints: 1,
  extraTicketCap: 10,
  captainShareRaisePct: 30,
  captainShareRaiseAt: null,
}

export interface CostLineInput {
  kind: 'fixed' | 'per_head'
  label: string
  amount: number
}

export interface PriceLevelInput {
  id: string
  basePrice: number
  capacity?: number | null
}

export interface PlannerSaveInput {
  pointsKind: PlannerEventType
  capacity?: number | null
  rewardFund: number
  improvementPct: number
  captainSharePct: number
  managerPct?: number | null
  hostPct?: number | null
  previousEventId?: string | null
  previousProfitManual?: number | null
  customTickets?: number | null
  pointsQuarter?: number | null
  pointsHalf?: number | null
  pointsThreeQuarter?: number | null
  pointsTarget?: number | null
  extraTicketPoints?: number | null
  extraTicketCap?: number | null
  hostRegionId?: string | null
  costLines: CostLineInput[]
  priceLevels: PriceLevelInput[]
  confirmLiveChange?: boolean
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function settingsFromRow(row: any): EventPlannerSettings {
  return {
    rewardFund: num(row.reward_fund, 200),
    improvementPct: num(row.improvement_pct, 10),
    captainSharePct: num(row.captain_share_pct, 20),
    paidManagerPct: num(row.paid_manager_pct, 20),
    communityManagerPct: num(row.community_manager_pct, 10),
    communityHostPct: num(row.community_host_pct, 10),
    ticketPointsQuarter: num(row.ticket_points_quarter, 4),
    ticketPointsHalf: num(row.ticket_points_half, 4),
    ticketPointsThreeQuarter: num(row.ticket_points_three_quarter, 6),
    ticketPointsTarget: num(row.ticket_points_target, 6),
    extraTicketPoints: num(row.extra_ticket_points, 1),
    extraTicketCap: num(row.extra_ticket_cap, 10),
    captainShareRaisePct: num(row.captain_share_raise_pct, 30),
    captainShareRaiseAt: row.captain_share_raise_at
      ? String(row.captain_share_raise_at).slice(0, 10)
      : null,
  }
}

export function effectiveCaptainSharePct(
  eventDate: Date | string,
  storedPct: number,
  settings: Pick<EventPlannerSettings, 'captainShareRaisePct' | 'captainShareRaiseAt'>,
  settled = false
): number {
  if (settled || !settings.captainShareRaiseAt) return storedPct
  return nairobiDateString(new Date(eventDate)) >= settings.captainShareRaiseAt
    ? settings.captainShareRaisePct
    : storedPct
}

export async function getEventPlannerSettings(): Promise<EventPlannerSettings> {
  const result = await query(`SELECT * FROM event_planner_settings WHERE id = 1`)
  return result.rows[0] ? settingsFromRow(result.rows[0]) : { ...DEFAULT_PLANNER_SETTINGS }
}

function parseMoney(value: unknown, label: string, max = 10_000_000): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > max) throw new EventPlannerError(`${label} must be a number from 0 to ${max}`)
  return roundKes(n)
}

function parsePct(value: unknown, label: string): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new EventPlannerError(`${label} must be from 0 to 100`)
  return Math.round(n * 100) / 100
}

function parseIntIn(value: unknown, label: string, min: number, max: number): number {
  const n = Number(value)
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new EventPlannerError(`${label} must be a whole number from ${min} to ${max}`)
  }
  return n
}

export function parsePlannerSettings(body: any, current: EventPlannerSettings): EventPlannerSettings {
  return {
    rewardFund: body.rewardFund === undefined ? current.rewardFund : parseMoney(body.rewardFund, 'Reward fund'),
    improvementPct:
      body.improvementPct === undefined ? current.improvementPct : parsePct(body.improvementPct, 'Improvement target'),
    captainSharePct:
      body.captainSharePct === undefined ? current.captainSharePct : parsePct(body.captainSharePct, 'Captain share'),
    paidManagerPct:
      body.paidManagerPct === undefined ? current.paidManagerPct : parsePct(body.paidManagerPct, 'Paid event manager share'),
    communityManagerPct:
      body.communityManagerPct === undefined
        ? current.communityManagerPct
        : parsePct(body.communityManagerPct, 'Community run manager share'),
    communityHostPct:
      body.communityHostPct === undefined
        ? current.communityHostPct
        : parsePct(body.communityHostPct, 'Community run host share'),
    ticketPointsQuarter:
      body.ticketPointsQuarter === undefined
        ? current.ticketPointsQuarter
        : parseIntIn(body.ticketPointsQuarter, 'Quarter points', 0, 100),
    ticketPointsHalf:
      body.ticketPointsHalf === undefined ? current.ticketPointsHalf : parseIntIn(body.ticketPointsHalf, 'Half points', 0, 100),
    ticketPointsThreeQuarter:
      body.ticketPointsThreeQuarter === undefined
        ? current.ticketPointsThreeQuarter
        : parseIntIn(body.ticketPointsThreeQuarter, 'Three-quarter points', 0, 100),
    ticketPointsTarget:
      body.ticketPointsTarget === undefined
        ? current.ticketPointsTarget
        : parseIntIn(body.ticketPointsTarget, 'Target points', 0, 100),
    extraTicketPoints:
      body.extraTicketPoints === undefined
        ? current.extraTicketPoints
        : parseIntIn(body.extraTicketPoints, 'Extra ticket points', 0, 100),
    extraTicketCap:
      body.extraTicketCap === undefined ? current.extraTicketCap : parseIntIn(body.extraTicketCap, 'Extra ticket cap', 0, 100),
    captainShareRaisePct:
      body.captainShareRaisePct === undefined
        ? current.captainShareRaisePct
        : parsePct(body.captainShareRaisePct, 'Raised captain share'),
    captainShareRaiseAt:
      body.captainShareRaiseAt === undefined
        ? current.captainShareRaiseAt
        : body.captainShareRaiseAt == null || body.captainShareRaiseAt === ''
          ? null
          : parseRaiseDate(body.captainShareRaiseAt),
  }
}

function parseRaiseDate(value: unknown): string {
  const text = String(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new EventPlannerError('Captain share raise date must be YYYY-MM-DD')
  return text
}

export async function updateEventPlannerSettings(next: EventPlannerSettings, updatedBy: string) {
  const captainSharePct = next.captainShareRaiseAt ? next.captainShareRaisePct : next.captainSharePct
  await query(
    `UPDATE event_planner_settings SET
       reward_fund = $1, improvement_pct = $2, captain_share_pct = $3,
       paid_manager_pct = $4, community_manager_pct = $5, community_host_pct = $6,
       ticket_points_quarter = $7, ticket_points_half = $8, ticket_points_three_quarter = $9,
       ticket_points_target = $10, extra_ticket_points = $11, extra_ticket_cap = $12,
       captain_share_raise_pct = $13, captain_share_raise_at = $14,
       updated_at = NOW(), updated_by = $15
     WHERE id = 1`,
    [
      next.rewardFund,
      next.improvementPct,
      captainSharePct,
      next.paidManagerPct,
      next.communityManagerPct,
      next.communityHostPct,
      next.ticketPointsQuarter,
      next.ticketPointsHalf,
      next.ticketPointsThreeQuarter,
      next.ticketPointsTarget,
      next.extraTicketPoints,
      next.extraTicketCap,
      next.captainShareRaisePct,
      next.captainShareRaiseAt,
      updatedBy,
    ]
  )
  return getEventPlannerSettings()
}

export function applyPointsKind(kind: string): { pointsKind: PlannerEventType; communityRun: boolean } {
  if (!PLANNER_EVENT_TYPES.includes(kind as PlannerEventType)) {
    throw new EventPlannerError('Event type must be a free zonal, community run, hike, Fit Fest, or marathon')
  }
  return { pointsKind: kind as PlannerEventType, communityRun: kind === 'common_run' }
}

async function loadEvent(eventId: string) {
  const result = await query(
    `SELECT id, title, event_date, capacity, points_kind, is_community_run, cancelled_at, host_region_id
     FROM events WHERE id = $1`,
    [eventId]
  )
  if (!result.rows[0]) throw new EventPlannerError('Event not found', 404)
  return result.rows[0] as {
    id: string
    title: string
    event_date: Date
    capacity: number | null
    points_kind: string
    is_community_run: boolean
    cancelled_at: Date | null
    host_region_id: string | null
  }
}

async function loadTicketTypes(eventId: string) {
  const result = await query(
    `SELECT id, name, price::float AS price, COALESCE(base_price, price)::float AS base_price,
            capacity, sort_order, is_active
     FROM event_ticket_types
     WHERE event_id = $1
     ORDER BY sort_order ASC, price ASC, created_at ASC`,
    [eventId]
  )
  return result.rows as Array<{
    id: string
    name: string
    price: number
    base_price: number
    capacity: number | null
    sort_order: number
    is_active: boolean
  }>
}

async function countPaidTickets(eventId: string): Promise<number> {
  const result = await query(
    `SELECT COUNT(*)::int AS n FROM tickets WHERE event_id = $1 AND payment_status = 'paid'`,
    [eventId]
  )
  return Number(result.rows[0]?.n ?? 0)
}

async function paidSalesByType(eventId: string) {
  const result = await query(
    `SELECT t.ticket_type_id, ett.name,
            COUNT(*)::int AS tickets,
            COALESCE(SUM(COALESCE(t.unit_price, ett.price, 0)), 0)::float AS revenue
     FROM tickets t
     LEFT JOIN event_ticket_types ett ON ett.id = t.ticket_type_id
     WHERE t.event_id = $1 AND t.payment_status = 'paid'
     GROUP BY t.ticket_type_id, ett.name
     ORDER BY ett.name`,
    [eventId]
  )
  return result.rows.map((row) => ({
    ticketTypeId: row.ticket_type_id as string | null,
    name: (row.name as string) || 'Ticket',
    tickets: Number(row.tickets) || 0,
    revenue: num(row.revenue),
  }))
}

async function paidSalesTotals(eventId: string) {
  const result = await query(
    `SELECT COUNT(*)::int AS tickets,
            COALESCE(SUM(COALESCE(t.unit_price, ett.price, e.price, 0)), 0)::float AS revenue
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     LEFT JOIN event_ticket_types ett ON ett.id = t.ticket_type_id
     WHERE t.event_id = $1 AND t.payment_status = 'paid'`,
    [eventId]
  )
  return { tickets: Number(result.rows[0]?.tickets ?? 0), revenue: num(result.rows[0]?.revenue) }
}

/** Paid sales credited to a captain: referral zone first, then the member's chosen captain in that zone. */
export async function loadPaidCaptainSales(eventId: string) {
  const result = await query(
    `SELECT c.user_id AS captain_id, u.name AS captain_name, r.name AS zone_name,
            COUNT(*)::int AS tickets
     FROM tickets t
     LEFT JOIN users buyer ON buyer.id = t.user_id
     JOIN regions r ON r.id = COALESCE(
       t.referral_region_id,
       CASE WHEN t.created_at >= COALESCE(buyer.referred_at, '-infinity'::timestamptz) THEN buyer.referred_by_region_id END
     )
     JOIN captains c ON c.user_id = buyer.captain_id AND c.region_id = r.id AND c.status = 'active'
     JOIN users u ON u.id = c.user_id
     WHERE t.event_id = $1 AND t.payment_status = 'paid'
       AND NOT EXISTS (
         SELECT 1 FROM captains own
         WHERE own.user_id = t.user_id AND own.region_id = r.id AND own.status = 'active'
       )
     GROUP BY c.user_id, u.name, r.name
     ORDER BY tickets DESC, u.name`,
    [eventId]
  )
  return result.rows.map((row) => ({
    captainId: row.captain_id as string,
    captainName: (row.captain_name as string) || 'Captain',
    zoneName: (row.zone_name as string) || 'Zone',
    tickets: Number(row.tickets) || 0,
  }))
}

async function replyCount(eventId: string) {
  const result = await query(`SELECT COUNT(*)::int AS n FROM event_replies WHERE event_id = $1`, [eventId])
  return Number(result.rows[0]?.n ?? 0)
}

async function loadPlannerRow(eventId: string) {
  const result = await query(`SELECT * FROM event_planners WHERE event_id = $1`, [eventId])
  return result.rows[0] ?? null
}

async function loadCostLines(eventId: string) {
  const result = await query(
    `SELECT id, kind, label, amount::float AS amount, sort_order
     FROM event_planner_cost_lines WHERE event_id = $1
     ORDER BY kind, sort_order, created_at`,
    [eventId]
  )
  return result.rows.map((row) => ({
    id: row.id as string,
    kind: row.kind as 'fixed' | 'per_head',
    label: row.label as string,
    amount: num(row.amount),
  }))
}

async function loadChangeLog(eventId: string) {
  const result = await query(
    `SELECT c.field, c.old_value, c.new_value, c.created_at, u.name AS changed_by_name
     FROM event_planner_changes c
     LEFT JOIN users u ON u.id = c.changed_by
     WHERE c.event_id = $1
     ORDER BY c.created_at DESC
     LIMIT 50`,
    [eventId]
  )
  return result.rows
}

async function previousProfitFor(planner: any): Promise<number | null> {
  if (planner?.previous_event_id) {
    const prev = await query(
      `SELECT actual_trfc_keeps::float AS actual_trfc_keeps, closed_at
       FROM event_planners WHERE event_id = $1`,
      [planner.previous_event_id]
    )
    if (prev.rows[0]?.closed_at && prev.rows[0].actual_trfc_keeps != null) {
      return num(prev.rows[0].actual_trfc_keeps)
    }
  }
  if (planner?.previous_profit_manual != null) return num(planner.previous_profit_manual)
  return null
}

function levelsFromTypes(
  types: Awaited<ReturnType<typeof loadTicketTypes>>,
  overrides?: PriceLevelInput[]
): Array<PlannerPriceLevel & { id: string; listedPrice: number; listedMismatch: boolean }> {
  const byId = new Map((overrides ?? []).map((row) => [row.id, row]))
  return types
    .filter((type) => type.is_active)
    .map((type) => {
      const override = byId.get(type.id)
      const basePrice = override ? roundKes(override.basePrice) : roundKes(type.base_price)
      const limit = override && override.capacity !== undefined ? override.capacity : type.capacity
      return {
        id: type.id,
        name: type.name,
        basePrice,
        limit: limit == null ? null : Number(limit),
        listedPrice: roundKes(type.price),
        listedMismatch: false,
      }
    })
}

function withMismatch<T extends { listedPrice: number; basePrice: number }>(
  levels: T[],
  rewardFund: number
): Array<T & { publicPrice: number; listedMismatch: boolean }> {
  return levels.map((level) => {
    const nextPublic = publicPrice(level.basePrice, rewardFund)
    return { ...level, publicPrice: nextPublic, listedMismatch: nextPublic !== roundKes(level.listedPrice) }
  })
}

function calcInputFrom(args: {
  capacity: number | null
  levels: PlannerPriceLevel[]
  rewardFund: number
  costLines: CostLineInput[]
  shares: { captainSharePct: number; managerPct: number; hostPct: number }
  previousProfit: number | null
  improvementPct: number
  customTickets?: number | null
  points: { quarter: number; half: number; threeQuarter: number; target: number }
}): PlannerCalcInput {
  const fixedCosts = args.costLines.filter((line) => line.kind === 'fixed').reduce((sum, line) => sum + line.amount, 0)
  const perHeadCosts = args.costLines.filter((line) => line.kind === 'per_head').reduce((sum, line) => sum + line.amount, 0)
  return {
    capacity: args.capacity,
    levels: args.levels,
    rewardFund: args.rewardFund,
    fixedCosts,
    perHeadCosts,
    captainSharePct: args.shares.captainSharePct,
    managerPct: args.shares.managerPct,
    hostPct: args.shares.hostPct,
    previousProfit: args.previousProfit,
    improvementPct: args.improvementPct,
    customTickets: args.customTickets,
    pointsQuarter: args.points.quarter,
    pointsHalf: args.points.half,
    pointsThreeQuarter: args.points.threeQuarter,
    pointsTarget: args.points.target,
  }
}

function snapshotCalc(snapshot: unknown): PlannerCalcResult | null {
  if (!snapshot || typeof snapshot !== 'object') return null
  const row = snapshot as { calc?: PlannerCalcResult; table?: unknown }
  if (row.calc && typeof row.calc === 'object') return row.calc
  if (Array.isArray(row.table)) return snapshot as PlannerCalcResult
  return null
}

function snapshotComparison(snapshot: unknown): PlannerComparison | null {
  if (!snapshot || typeof snapshot !== 'object') return null
  const comparison = (snapshot as { comparison?: PlannerComparison }).comparison
  if (!comparison?.planned || !comparison?.actual || !comparison?.difference) return null
  return comparison
}

function plannedFiguresAtSoldTickets(
  tickets: number,
  input: Pick<
    PlannerCalcInput,
    'levels' | 'rewardFund' | 'fixedCosts' | 'perHeadCosts' | 'captainSharePct' | 'managerPct' | 'hostPct'
  >
) {
  return comparisonFiguresFrom(figuresAt(tickets, input))
}

function pointsFrom(planner: any, settings: EventPlannerSettings) {
  return {
    quarter: planner?.points_quarter ?? settings.ticketPointsQuarter,
    half: planner?.points_half ?? settings.ticketPointsHalf,
    threeQuarter: planner?.points_three_quarter ?? settings.ticketPointsThreeQuarter,
    target: planner?.points_target ?? settings.ticketPointsTarget,
    extra: planner?.extra_ticket_points ?? settings.extraTicketPoints,
    extraCap: planner?.extra_ticket_cap ?? settings.extraTicketCap,
  }
}

async function buildView(eventId: string, draft?: Partial<PlannerSaveInput>) {
  const event = await loadEvent(eventId)
  const settings = await getEventPlannerSettings()
  const planner = await loadPlannerRow(eventId)
  const types = await loadTicketTypes(eventId)
  const savedCosts = await loadCostLines(eventId)
  const pointsKind = (draft?.pointsKind || event.points_kind || 'none') as PlannerEventType
  const rewardFund = draft?.rewardFund ?? (planner ? num(planner.reward_fund) : 0)
  const improvementPct = draft?.improvementPct ?? (planner ? num(planner.improvement_pct) : settings.improvementPct)
  const settled = await query(`SELECT 1 FROM event_settlements WHERE event_id = $1`, [eventId])
  const storedShare = draft?.captainSharePct ?? (planner ? num(planner.captain_share_pct) : settings.captainSharePct)
  const shares = sharesForType(pointsKind, settings, {
    captainSharePct: effectiveCaptainSharePct(event.event_date, storedShare, settings, settled.rows.length > 0),
    managerPct: draft?.managerPct ?? (planner?.manager_pct != null ? num(planner.manager_pct) : null),
    hostPct: draft?.hostPct ?? (planner?.host_pct != null ? num(planner.host_pct) : null),
  })
  const costLines = draft?.costLines ?? savedCosts
  const levels = withMismatch(levelsFromTypes(types, draft?.priceLevels), rewardFund)
  const previousProfit =
    draft?.previousEventId || draft?.previousProfitManual !== undefined
      ? await previousProfitFor({
          previous_event_id: draft.previousEventId ?? planner?.previous_event_id,
          previous_profit_manual:
            draft.previousProfitManual !== undefined ? draft.previousProfitManual : planner?.previous_profit_manual,
        })
      : await previousProfitFor(planner)
  const points = pointsFrom(
    {
      points_quarter: draft?.pointsQuarter ?? planner?.points_quarter,
      points_half: draft?.pointsHalf ?? planner?.points_half,
      points_three_quarter: draft?.pointsThreeQuarter ?? planner?.points_three_quarter,
      points_target: draft?.pointsTarget ?? planner?.points_target,
      extra_ticket_points: draft?.extraTicketPoints ?? planner?.extra_ticket_points,
      extra_ticket_cap: draft?.extraTicketCap ?? planner?.extra_ticket_cap,
    },
    settings
  )
  const customTickets = draft?.customTickets !== undefined ? draft.customTickets : planner?.custom_tickets ?? null
  const paid = isPaidPlannerType(pointsKind)
  const capacity =
    draft?.capacity !== undefined
      ? draft.capacity
      : event.capacity != null
        ? Number(event.capacity)
        : null
  const calc: PlannerCalcResult | null = paid
    ? calculatePlanner(
        calcInputFrom({
          capacity,
          levels,
          rewardFund,
          costLines,
          shares,
          previousProfit,
          improvementPct,
          customTickets,
          points,
        })
      )
    : null

  const salesByType = await paidSalesByType(eventId)
  const totals = await paidSalesTotals(eventId)
  const captainSalesRaw = paid ? await loadPaidCaptainSales(eventId) : []
  const captainSales = await Promise.all(
    captainSalesRaw.map(async (row) => {
      const progress = paid ? await captainRewardProgress(eventId, row.captainId) : null
      return {
        ...row,
        percentOff: progress?.percentOff ?? 0,
        salesStillNeeded: progress?.salesStillNeeded ?? 0,
        freeTicketSales: progress?.freeTicketSales ?? null,
      }
    })
  )
  const liveFigures = calc ? calc.table.find((row) => row.key === 'custom')?.figures : null
  const soldFigures =
    calc && totals.tickets > 0
      ? calculatePlanner(
          calcInputFrom({
            capacity,
            levels,
            rewardFund,
            costLines,
            shares,
            previousProfit,
            improvementPct,
            customTickets: totals.tickets,
            points,
          })
        ).table.find((row) => row.key === 'custom')?.figures ?? null
      : calc
        ? calculatePlanner(
            calcInputFrom({
              capacity,
              levels,
              rewardFund,
              costLines,
              shares,
              previousProfit,
              improvementPct,
              customTickets: 0,
              points,
            })
          ).table.find((row) => row.key === 'custom')?.figures ?? null
        : null

  return {
    event: {
      id: event.id,
      title: event.title,
      eventDate: event.event_date,
      capacity,
      pointsKind,
      cancelled: Boolean(event.cancelled_at),
      hostRegionId: event.host_region_id,
    },
    settings,
    paidPlanner: paid,
    freeZonal: isFreeZonalType(pointsKind),
    pricesPublishedAt: planner?.prices_published_at ?? null,
    host: pointsKind === 'common_run' ? await loadHostView(eventId, event.host_region_id) : null,
    inputs: {
      rewardFund,
      improvementPct,
      captainSharePct: shares.captainSharePct,
      managerPct: shares.managerPct,
      hostPct: shares.hostPct,
      previousEventId: draft?.previousEventId ?? planner?.previous_event_id ?? null,
      previousProfitManual:
        draft?.previousProfitManual !== undefined
          ? draft.previousProfitManual
          : planner?.previous_profit_manual != null
            ? num(planner.previous_profit_manual)
            : null,
      previousProfit,
      customTickets,
      points,
      costLines,
      priceLevels: levels,
    },
    priceWarning: levels.some((level) => level.listedMismatch),
    calc,
    live: {
      paidTickets: totals.tickets,
      paidRevenue: totals.revenue,
      salesByType,
      captainSales,
      figures: soldFigures ?? liveFigures,
      breakEvenTickets: calc?.breakEven.tickets ?? null,
      matchTickets: calc?.matchPrevious.tickets ?? null,
      beatTickets: calc?.beatPrevious.tickets ?? null,
      replyCount: await replyCount(eventId),
    },
    actuals: planner?.closed_at
      ? {
          closedAt: planner.closed_at,
          tickets: planner.actual_tickets,
          revenue: planner.actual_revenue != null ? num(planner.actual_revenue) : null,
          costs: planner.actual_costs != null ? num(planner.actual_costs) : null,
          trfcKeeps: planner.actual_trfc_keeps != null ? num(planner.actual_trfc_keeps) : null,
          planned: snapshotCalc(planner.planned_snapshot),
          comparison:
            snapshotComparison(planner.planned_snapshot) ??
            (paid
              ? plannerComparison(
                  plannedFiguresAtSoldTickets(
                    num(planner.actual_tickets),
                    calcInputFrom({
                      capacity,
                      levels,
                      rewardFund,
                      costLines: savedCosts,
                      shares,
                      previousProfit,
                      improvementPct,
                      customTickets,
                      points,
                    })
                  ),
                  actualPlannerFigures({
                    tickets: num(planner.actual_tickets),
                    revenue: num(planner.actual_revenue),
                    costs: num(planner.actual_costs),
                    rewardFund,
                    captainSharePct: shares.captainSharePct,
                    managerPct: shares.managerPct,
                    hostPct: shares.hostPct,
                  })
                )
              : null),
        }
      : null,
    changes: await loadChangeLog(eventId),
    paidTicketCount: await countPaidTickets(eventId),
  }
}

export async function getEventPlanner(eventId: string) {
  return buildView(eventId)
}

function parseCostLines(raw: unknown): CostLineInput[] {
  if (!Array.isArray(raw)) throw new EventPlannerError('Cost lines must be a list')
  return raw.map((line, index) => {
    const kind = line?.kind === 'per_head' ? 'per_head' : line?.kind === 'fixed' ? 'fixed' : null
    if (!kind) throw new EventPlannerError(`Cost line ${index + 1} must be fixed or per head`)
    const label = String(line?.label || '').trim()
    if (!label || label.length > 150) throw new EventPlannerError(`Cost line ${index + 1} needs a label`)
    return { kind, label, amount: parseMoney(line?.amount, `Cost line ${index + 1}`) }
  })
}

function parsePriceLevels(raw: unknown): PriceLevelInput[] {
  if (raw == null) return []
  if (!Array.isArray(raw)) throw new EventPlannerError('Price levels must be a list')
  return raw.map((level, index) => {
    const id = typeof level?.id === 'string' ? level.id : ''
    if (!id) throw new EventPlannerError(`Price level ${index + 1} is missing`)
    const capacity =
      level.capacity === undefined || level.capacity === null || level.capacity === ''
        ? null
        : parseIntIn(level.capacity, `Price level ${index + 1} limit`, 0, 1_000_000)
    return { id, basePrice: parseMoney(level.basePrice, `Price level ${index + 1} base price`), capacity }
  })
}

export function parsePlannerSave(body: any): PlannerSaveInput {
  const type = applyPointsKind(String(body?.pointsKind || ''))
  return {
    pointsKind: type.pointsKind,
    capacity:
      body?.capacity === undefined
        ? undefined
        : body.capacity == null || body.capacity === ''
          ? null
          : parseIntIn(body.capacity, 'Capacity', 0, 1_000_000),
    rewardFund: parseMoney(body?.rewardFund ?? 0, 'Reward fund'),
    improvementPct: parsePct(body?.improvementPct ?? 10, 'Improvement target'),
    captainSharePct: parsePct(body?.captainSharePct ?? 20, 'Captain share'),
    managerPct: body?.managerPct == null || body?.managerPct === '' ? null : parsePct(body.managerPct, 'Manager share'),
    hostPct: body?.hostPct == null || body?.hostPct === '' ? null : parsePct(body.hostPct, 'Host share'),
    previousEventId: typeof body?.previousEventId === 'string' && body.previousEventId ? body.previousEventId : null,
    previousProfitManual:
      body?.previousProfitManual == null || body?.previousProfitManual === ''
        ? null
        : parseMoney(body.previousProfitManual, 'Previous profit', 100_000_000),
    customTickets:
      body?.customTickets == null || body?.customTickets === ''
        ? null
        : parseIntIn(body.customTickets, 'Custom tickets', 0, 1_000_000),
    pointsQuarter: body?.pointsQuarter == null ? null : parseIntIn(body.pointsQuarter, 'Quarter points', 0, 100),
    pointsHalf: body?.pointsHalf == null ? null : parseIntIn(body.pointsHalf, 'Half points', 0, 100),
    pointsThreeQuarter:
      body?.pointsThreeQuarter == null ? null : parseIntIn(body.pointsThreeQuarter, 'Three-quarter points', 0, 100),
    pointsTarget: body?.pointsTarget == null ? null : parseIntIn(body.pointsTarget, 'Target points', 0, 100),
    extraTicketPoints:
      body?.extraTicketPoints == null ? null : parseIntIn(body.extraTicketPoints, 'Extra ticket points', 0, 100),
    extraTicketCap: body?.extraTicketCap == null ? null : parseIntIn(body.extraTicketCap, 'Extra ticket cap', 0, 100),
    hostRegionId:
      body?.hostRegionId === undefined
        ? undefined
        : body.hostRegionId == null || body.hostRegionId === ''
          ? null
          : String(body.hostRegionId),
    costLines: parseCostLines(body?.costLines ?? []),
    priceLevels: parsePriceLevels(body?.priceLevels ?? []),
    confirmLiveChange: body?.confirmLiveChange === true,
  }
}

function snapshot(value: unknown): string {
  return JSON.stringify(value ?? null)
}

async function recordChange(eventId: string, adminId: string, field: string, oldValue: unknown, newValue: unknown) {
  if (snapshot(oldValue) === snapshot(newValue)) return
  await query(
    `INSERT INTO event_planner_changes (event_id, changed_by, field, old_value, new_value)
     VALUES ($1, $2, $3, $4, $5)`,
    [eventId, adminId, field, snapshot(oldValue), snapshot(newValue)]
  )
}

export async function previewEventPlanner(eventId: string, body: any) {
  const draft = parsePlannerSave({ ...body, pointsKind: body?.pointsKind || (await loadEvent(eventId)).points_kind })
  return buildView(eventId, draft)
}

export async function saveEventPlanner(eventId: string, body: any, adminId: string) {
  const event = await loadEvent(eventId)
  if (event.cancelled_at) throw new EventPlannerError('Cancelled events cannot be planned')
  const input = parsePlannerSave(body)
  const paidCount = await countPaidTickets(eventId)
  const existing = await loadPlannerRow(eventId)
  const existingCosts = await loadCostLines(eventId)
  const types = await loadTicketTypes(eventId)
  const liveChanged =
    paidCount > 0 &&
    (roundKes(existing?.reward_fund ?? 0) !== input.rewardFund ||
      snapshot(existingCosts.map(({ kind, label, amount }) => ({ kind, label, amount }))) !==
        snapshot(input.costLines) ||
      input.priceLevels.some((level) => {
        const current = types.find((type) => type.id === level.id)
        return current && roundKes(current.base_price) !== level.basePrice
      }))
  if (liveChanged && !input.confirmLiveChange) {
    throw new EventPlannerError('Tickets are already on sale. Confirm the price or cost change before saving.', 409)
  }

  if (input.previousEventId) {
    if (input.previousEventId === eventId) throw new EventPlannerError('An event cannot compare with itself')
    const prev = await loadEvent(input.previousEventId)
    const prevKind = prev.points_kind === 'none' && prev.is_community_run ? 'common_run' : prev.points_kind
    if (prevKind !== input.pointsKind) throw new EventPlannerError('Previous event must be the same type')
  }

  const type = applyPointsKind(input.pointsKind)
  if (input.capacity !== undefined) {
    await query(`UPDATE events SET points_kind = $2, is_community_run = $3, capacity = $4 WHERE id = $1`, [
      eventId,
      type.pointsKind,
      type.communityRun,
      input.capacity,
    ])
  } else {
    await query(`UPDATE events SET points_kind = $2, is_community_run = $3 WHERE id = $1`, [
      eventId,
      type.pointsKind,
      type.communityRun,
    ])
  }
  if (type.communityRun) {
    const hostRegionId = input.hostRegionId === undefined ? event.host_region_id : input.hostRegionId
    if (hostRegionId) {
      const zone = await query(`SELECT id FROM regions WHERE id = $1 AND is_active = true`, [hostRegionId])
      if (!zone.rows[0]) throw new EventPlannerError('Host zone not found')
    }
    await query(`UPDATE events SET host_region_id = $2 WHERE id = $1`, [eventId, hostRegionId])
    await query(
      `INSERT INTO event_host_checklists (event_id) VALUES ($1) ON CONFLICT (event_id) DO NOTHING`,
      [eventId]
    )
  } else if (event.host_region_id) {
    await query(`UPDATE events SET host_region_id = NULL WHERE id = $1`, [eventId])
  }

  for (const level of input.priceLevels) {
    await query(
      `UPDATE event_ticket_types
       SET base_price = $3, capacity = $4
       WHERE id = $1 AND event_id = $2`,
      [level.id, eventId, level.basePrice, level.capacity ?? null]
    )
  }

  await query(`DELETE FROM event_planner_cost_lines WHERE event_id = $1`, [eventId])
  for (const [index, line] of input.costLines.entries()) {
    await query(
      `INSERT INTO event_planner_cost_lines (event_id, kind, label, amount, sort_order)
       VALUES ($1, $2, $3, $4, $5)`,
      [eventId, line.kind, line.label, line.amount, index]
    )
  }

  await query(
    `INSERT INTO event_planners (
       event_id, reward_fund, improvement_pct, captain_share_pct, manager_pct, host_pct,
       previous_event_id, previous_profit_manual, custom_tickets,
       points_quarter, points_half, points_three_quarter, points_target,
       extra_ticket_points, extra_ticket_cap, updated_at, updated_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW(),$16)
     ON CONFLICT (event_id) DO UPDATE SET
       reward_fund = EXCLUDED.reward_fund,
       improvement_pct = EXCLUDED.improvement_pct,
       captain_share_pct = EXCLUDED.captain_share_pct,
       manager_pct = EXCLUDED.manager_pct,
       host_pct = EXCLUDED.host_pct,
       previous_event_id = EXCLUDED.previous_event_id,
       previous_profit_manual = EXCLUDED.previous_profit_manual,
       custom_tickets = EXCLUDED.custom_tickets,
       points_quarter = EXCLUDED.points_quarter,
       points_half = EXCLUDED.points_half,
       points_three_quarter = EXCLUDED.points_three_quarter,
       points_target = EXCLUDED.points_target,
       extra_ticket_points = EXCLUDED.extra_ticket_points,
       extra_ticket_cap = EXCLUDED.extra_ticket_cap,
       updated_at = NOW(),
       updated_by = EXCLUDED.updated_by`,
    [
      eventId,
      input.rewardFund,
      input.improvementPct,
      input.captainSharePct,
      input.managerPct,
      input.hostPct,
      input.previousEventId,
      input.previousProfitManual,
      input.customTickets,
      input.pointsQuarter,
      input.pointsHalf,
      input.pointsThreeQuarter,
      input.pointsTarget,
      input.extraTicketPoints,
      input.extraTicketCap,
      adminId,
    ]
  )

  await recordChange(eventId, adminId, 'points_kind', event.points_kind, input.pointsKind)
  await recordChange(eventId, adminId, 'reward_fund', existing?.reward_fund ?? 0, input.rewardFund)
  await recordChange(eventId, adminId, 'cost_lines', existingCosts, input.costLines)
  await recordChange(
    eventId,
    adminId,
    'price_levels',
    types.map((type) => ({ id: type.id, basePrice: type.base_price })),
    input.priceLevels
  )

  return getEventPlanner(eventId)
}

export async function closeEventPlanner(eventId: string, actualCosts: unknown, adminId: string) {
  const view = await getEventPlanner(eventId)
  if (!view.paidPlanner) throw new EventPlannerError('Only paid events store planner actuals')
  const costs = parseMoney(actualCosts, 'Actual costs', 100_000_000)
  const totals = await paidSalesTotals(eventId)
  const fund = view.inputs.rewardFund
  const revenue = totals.revenue
  const planned = plannedFiguresAtSoldTickets(
    totals.tickets,
    calcInputFrom({
      capacity: view.event.capacity,
      levels: view.inputs.priceLevels,
      rewardFund: fund,
      costLines: view.inputs.costLines,
      shares: {
        captainSharePct: view.inputs.captainSharePct,
        managerPct: view.inputs.managerPct,
        hostPct: view.inputs.hostPct,
      },
      previousProfit: view.inputs.previousProfit,
      improvementPct: view.inputs.improvementPct,
      customTickets: view.inputs.customTickets,
      points: view.inputs.points,
    })
  )
  const actual = actualPlannerFigures({
    tickets: totals.tickets,
    revenue,
    costs,
    rewardFund: fund,
    captainSharePct: view.inputs.captainSharePct,
    managerPct: view.inputs.managerPct,
    hostPct: view.inputs.hostPct,
  })
  const comparison = plannerComparison(planned, actual)

  await query(
    `INSERT INTO event_planners (event_id, reward_fund, closed_at, actual_tickets, actual_revenue, actual_costs, actual_trfc_keeps, planned_snapshot, updated_by)
     VALUES ($1, $2, NOW(), $3, $4, $5, $6, $7::jsonb, $8)
     ON CONFLICT (event_id) DO UPDATE SET
       closed_at = NOW(),
       actual_tickets = EXCLUDED.actual_tickets,
       actual_revenue = EXCLUDED.actual_revenue,
       actual_costs = EXCLUDED.actual_costs,
       actual_trfc_keeps = EXCLUDED.actual_trfc_keeps,
       planned_snapshot = EXCLUDED.planned_snapshot,
       updated_at = NOW(),
       updated_by = EXCLUDED.updated_by`,
    [
      eventId,
      fund,
      totals.tickets,
      revenue,
      costs,
      actual.trfcKeeps,
      JSON.stringify({ calc: view.calc, comparison }),
      adminId,
    ]
  )
  await recordChange(eventId, adminId, 'actual_costs', view.actuals?.costs ?? null, costs)
  await awardTicketTargetPoints(eventId)
  return getEventPlanner(eventId)
}

async function loadHostView(eventId: string, hostRegionId: string | null) {
  const zones = await query(`SELECT id, name FROM regions WHERE is_active = true ORDER BY name`)
  const last = await query(
    `SELECT host_region_id FROM events
     WHERE id <> $1 AND host_region_id IS NOT NULL
       AND (points_kind = 'common_run' OR is_community_run = true)
     ORDER BY event_date DESC
     LIMIT 1`,
    [eventId]
  )
  const zoneRows = zones.rows as Array<{ id: string; name: string }>
  let suggestedHostRegionId: string | null = zoneRows[0]?.id ?? null
  const lastId = last.rows[0]?.host_region_id as string | undefined
  if (lastId && zoneRows.length > 0) {
    const index = zoneRows.findIndex((zone) => zone.id === lastId)
    suggestedHostRegionId = zoneRows[(index + 1) % zoneRows.length]?.id ?? zoneRows[0].id
  }
  const checklist = await query(`SELECT * FROM event_host_checklists WHERE event_id = $1`, [eventId])
  const row = checklist.rows[0]
  return {
    hostRegionId,
    suggestedHostRegionId,
    zones: zoneRows,
    checklist: {
      venueConfirmed: Boolean(row?.venue_confirmed),
      routeConfirmed: Boolean(row?.route_confirmed),
      volunteersOrganized: Boolean(row?.volunteers_organized),
      complete: Boolean(row?.venue_confirmed && row?.route_confirmed && row?.volunteers_organized),
    },
  }
}

export async function publishPlannerPrices(eventId: string, confirmLiveChange: boolean, adminId: string) {
  const view = await getEventPlanner(eventId)
  if (!view.paidPlanner) throw new EventPlannerError('Only paid events can publish planner prices')
  const planner = await loadPlannerRow(eventId)
  if (!planner) throw new EventPlannerError('Save the planner before publishing prices')
  if (view.paidTicketCount > 0 && !confirmLiveChange) {
    throw new EventPlannerError('Tickets are already on sale. Confirm the price publish before continuing.', 409)
  }
  const fund = roundKes(view.inputs.rewardFund)
  for (const level of view.inputs.priceLevels) {
    await query(`UPDATE event_ticket_types SET price = $3 WHERE id = $1 AND event_id = $2 AND is_active = true`, [
      level.id,
      eventId,
      publicPrice(level.basePrice, fund),
    ])
  }
  await query(`UPDATE event_planners SET prices_published_at = NOW(), updated_at = NOW(), updated_by = $2 WHERE event_id = $1`, [
    eventId,
    adminId,
  ])
  await recordChange(eventId, adminId, 'prices_published', planner.prices_published_at ?? null, new Date().toISOString())
  return getEventPlanner(eventId)
}

export async function verifyHostChecklist(
  eventId: string,
  item: unknown,
  confirmed: unknown,
  adminId: string
) {
  const event = await loadEvent(eventId)
  const kind = event.points_kind === 'none' && event.is_community_run ? 'common_run' : event.points_kind
  if (kind !== 'common_run') throw new EventPlannerError('Only a community run has a host checklist')
  const field =
    item === 'venue' ? 'venue' : item === 'route' ? 'route' : item === 'volunteers' ? 'volunteers' : null
  if (!field) throw new EventPlannerError('Checklist item must be venue, route, or volunteers')
  const on = confirmed === true
  await query(`INSERT INTO event_host_checklists (event_id) VALUES ($1) ON CONFLICT (event_id) DO NOTHING`, [eventId])
  if (field === 'venue') {
    await query(
      `UPDATE event_host_checklists
       SET venue_confirmed = $2, venue_verified_by = $3, venue_verified_at = CASE WHEN $2 THEN NOW() ELSE NULL END, updated_at = NOW()
       WHERE event_id = $1`,
      [eventId, on, on ? adminId : null]
    )
  } else if (field === 'route') {
    await query(
      `UPDATE event_host_checklists
       SET route_confirmed = $2, route_verified_by = $3, route_verified_at = CASE WHEN $2 THEN NOW() ELSE NULL END, updated_at = NOW()
       WHERE event_id = $1`,
      [eventId, on, on ? adminId : null]
    )
  } else {
    await query(
      `UPDATE event_host_checklists
       SET volunteers_organized = $2, volunteers_verified_by = $3, volunteers_verified_at = CASE WHEN $2 THEN NOW() ELSE NULL END, updated_at = NOW()
       WHERE event_id = $1`,
      [eventId, on, on ? adminId : null]
    )
  }
  await recordChange(eventId, adminId, `host_${field}`, !on, on)
  return getEventPlanner(eventId)
}

export async function listPreviousPlannerEvents(eventId: string) {
  const event = await loadEvent(eventId)
  const kind = event.points_kind === 'none' && event.is_community_run ? 'common_run' : event.points_kind
  const result = await query(
    `SELECT e.id, e.title, e.event_date, p.actual_trfc_keeps::float AS actual_trfc_keeps, p.closed_at
     FROM events e
     JOIN event_planners p ON p.event_id = e.id
     WHERE e.id <> $1
       AND e.cancelled_at IS NULL
       AND p.closed_at IS NOT NULL
       AND (e.points_kind = $2 OR ($2 = 'common_run' AND e.is_community_run = true))
     ORDER BY e.event_date DESC
     LIMIT 40`,
    [eventId, kind]
  )
  return result.rows
}
