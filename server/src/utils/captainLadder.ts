import { query } from '../config/db.js'
import {
  getCaptainPointsSettings,
  nairobiMonthKey,
  sumMonthPoints,
  sumTotalPoints,
} from './captainPoints.js'
import { nairobiDateString } from './pointsStreak.js'

export class CaptainLadderError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'CaptainLadderError'
  }
}

export type MonthOutcome = 'practice' | 'safe' | 'warning' | 'relegated' | 'demoted'

export interface LadderStep {
  share: number
  points: number
}

export const START_SHARE = 0.1

export function roundShare(rate: number): number {
  return Math.round(rate * 10000) / 10000
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export function previousMonth(month: string): string {
  return shiftMonth(month, -1)
}

export function nairobiDaysLeftInMonth(at: Date = new Date()): number {
  const day = nairobiDateString(at)
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Math.max(0, last - d + 1)
}

export function stepIndexForRate(rate: number, steps: LadderStep[]): number {
  const share = roundShare(rate)
  let idx = -1
  for (let i = 0; i < steps.length; i++) {
    if (roundShare(steps[i].share) <= share + 1e-9) idx = i
  }
  return idx
}

export function rateForStepIndex(index: number, steps: LadderStep[]): number {
  if (index < 0) return START_SHARE
  return roundShare(steps[Math.min(index, steps.length - 1)].share)
}

export function thresholdForStepIndex(index: number, steps: LadderStep[]): number {
  if (index < 0) return 0
  return steps[Math.min(index, steps.length - 1)].points
}

export function nextLadderStep(rate: number, steps: LadderStep[]): LadderStep | null {
  const idx = stepIndexForRate(rate, steps)
  const next = steps[idx + 1]
  return next ? { share: roundShare(next.share), points: next.points } : null
}

export function previousLadderRate(rate: number, steps: LadderStep[]): number {
  const idx = stepIndexForRate(rate, steps)
  return rateForStepIndex(idx - 1, steps)
}

export function offsetToTarget(currentLadderTotal: number, target: number): number {
  return target - currentLadderTotal
}

const BLOCKING_OUTCOMES: MonthOutcome[] = ['warning', 'relegated', 'demoted']

export function evaluateMonthOutcome(input: {
  month: string
  warningsStartMonth: string
  monthScore: number
  safeLine: number
  relegationLine: number
  previousResults: Array<{ month: string; monthScore: number; outcome: MonthOutcome }>
}): MonthOutcome {
  if (input.month < input.warningsStartMonth) return 'practice'
  if (input.monthScore >= input.safeLine) return 'safe'

  const scored = input.previousResults
    .filter((r) => r.month >= input.warningsStartMonth && r.month < input.month)
    .sort((a, b) => a.month.localeCompare(b.month))

  const prev1 = scored[scored.length - 1]
  const prev2 = scored[scored.length - 2]
  const underThis = input.monthScore < input.safeLine
  const underPrev1 = !!prev1 && prev1.monthScore < input.safeLine
  const underPrev2 = !!prev2 && prev2.monthScore < input.safeLine

  const sixMonthStart = shiftMonth(input.month, -5)
  const recentRelegations = scored.filter(
    (r) => r.month >= sixMonthStart && (r.outcome === 'relegated' || r.outcome === 'demoted')
  ).length

  const consecutiveThree = underThis && underPrev1 && underPrev2
  const wouldRelegate = underThis && (input.monthScore < input.relegationLine || underPrev1)
  const twoRelegations = wouldRelegate && recentRelegations >= 1

  if (consecutiveThree || twoRelegations) return 'demoted'
  if (wouldRelegate) return 'relegated'
  return 'warning'
}

export function raiseBlockedByResults(
  results: Array<{ month: string; outcome: MonthOutcome }>,
  asOfMonth: string
): boolean {
  const windowStart = previousMonth(asOfMonth)
  return results.some(
    (r) => r.month >= windowStart && r.month <= asOfMonth && BLOCKING_OUTCOMES.includes(r.outcome)
  )
}

async function loadActiveCaptains() {
  const result = await query(
    `SELECT user_id, commission_rate::float AS commission_rate
     FROM captains WHERE status = 'active'`
  )
  return result.rows as Array<{ user_id: string; commission_rate: number }>
}

export async function sumLadderOffsets(captainId: string): Promise<number> {
  const result = await query(
    `SELECT COALESCE(SUM(points), 0)::int AS total FROM captain_ladder_offsets WHERE captain_id = $1`,
    [captainId]
  )
  return Number(result.rows[0]?.total ?? 0)
}

export async function ladderTotal(captainId: string): Promise<number> {
  const [raw, offsets] = await Promise.all([sumTotalPoints(captainId), sumLadderOffsets(captainId)])
  return raw + offsets
}

export async function listCaptainMonthResults(captainId: string, limit = 12) {
  const result = await query(
    `SELECT month, month_score, raw_total, ladder_total, outcome, rate_before, rate_after, needs_hc_review
     FROM captain_month_results
     WHERE captain_id = $1
     ORDER BY month DESC
     LIMIT $2`,
    [captainId, limit]
  )
  return result.rows
}

async function loadClosedResults(captainId: string, beforeMonth: string) {
  const result = await query(
    `SELECT r.month, r.month_score, r.outcome
     FROM captain_month_results r
     JOIN captain_month_closes c ON c.month = r.month AND c.status = 'closed'
     WHERE r.captain_id = $1 AND r.month < $2
     ORDER BY r.month ASC`,
    [captainId, beforeMonth]
  )
  return result.rows.map((row) => ({
    month: String(row.month).trim(),
    monthScore: Number(row.month_score),
    outcome: row.outcome as MonthOutcome,
  }))
}

async function computeCaptainMonthSnapshot(captainId: string, month: string, rate: number) {
  const settings = await getCaptainPointsSettings()
  const [monthScore, rawTotal, offsets, previous] = await Promise.all([
    sumMonthPoints(captainId, month),
    sumTotalPoints(captainId),
    sumLadderOffsets(captainId),
    loadClosedResults(captainId, month),
  ])
  const currentLadder = rawTotal + offsets
  const outcome = evaluateMonthOutcome({
    month,
    warningsStartMonth: settings.warningsStartMonth,
    monthScore,
    safeLine: settings.monthlySafeLine,
    relegationLine: settings.relegationScoreLine,
    previousResults: previous,
  })

  let rateAfter = roundShare(rate)
  let ladderAfter = currentLadder
  if (outcome === 'relegated') {
    rateAfter = previousLadderRate(rate, settings.ladderSteps)
    const target = thresholdForStepIndex(stepIndexForRate(rateAfter, settings.ladderSteps), settings.ladderSteps)
    ladderAfter = target
  } else if (outcome === 'demoted') {
    rateAfter = START_SHARE
    ladderAfter = 0
  }

  return {
    monthScore,
    rawTotal,
    ladderTotal: currentLadder,
    ladderAfter,
    outcome,
    rateBefore: roundShare(rate),
    rateAfter,
    needsHcReview: outcome === 'demoted',
  }
}

async function upsertMonthClose(month: string, status: 'draft' | 'closed', adminId?: string) {
  if (status === 'draft') {
    await query(
      `INSERT INTO captain_month_closes (month, status, drafted_at)
       VALUES ($1, 'draft', NOW())
       ON CONFLICT (month) DO UPDATE SET
         drafted_at = NOW(),
         status = CASE WHEN captain_month_closes.status = 'closed' THEN 'closed' ELSE 'draft' END`,
      [month]
    )
    return
  }
  await query(
    `INSERT INTO captain_month_closes (month, status, drafted_at, closed_by, closed_at)
     VALUES ($1, 'closed', NOW(), $2, NOW())
     ON CONFLICT (month) DO UPDATE SET
       status = 'closed',
       closed_by = $2,
       closed_at = NOW()`,
    [month, adminId ?? null]
  )
}

async function upsertMonthResult(
  captainId: string,
  month: string,
  snap: Awaited<ReturnType<typeof computeCaptainMonthSnapshot>>,
  persistAfter: boolean
) {
  await query(
    `INSERT INTO captain_month_results
       (captain_id, month, month_score, raw_total, ladder_total, outcome, rate_before, rate_after, needs_hc_review)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (captain_id, month) DO UPDATE SET
       month_score = EXCLUDED.month_score,
       raw_total = EXCLUDED.raw_total,
       ladder_total = EXCLUDED.ladder_total,
       outcome = EXCLUDED.outcome,
       rate_before = EXCLUDED.rate_before,
       rate_after = EXCLUDED.rate_after,
       needs_hc_review = EXCLUDED.needs_hc_review`,
    [
      captainId,
      month,
      snap.monthScore,
      snap.rawTotal,
      persistAfter ? snap.ladderAfter : snap.ladderTotal,
      snap.outcome,
      snap.rateBefore,
      persistAfter ? snap.rateAfter : snap.rateBefore,
      persistAfter ? snap.needsHcReview : false,
    ]
  )
}

export async function getMonthClose(month: string) {
  const close = await query(`SELECT * FROM captain_month_closes WHERE month = $1`, [month])
  const results = await query(
    `SELECT r.*, u.name AS captain_name
     FROM captain_month_results r
     JOIN users u ON u.id = r.captain_id
     WHERE r.month = $1
     ORDER BY u.name`,
    [month]
  )
  const { listCotmAwards } = await import('./captainLeaderboard.js')
  const { listSaturdayBonuses } = await import('./captainPoints.js')
  const awards = await listCotmAwards(month).catch(() => [])
  const saturdayBonuses = await listSaturdayBonuses(month).catch(() => [])
  const settings = await getCaptainPointsSettings()
  return {
    close: close.rows[0] ?? null,
    results: results.rows,
    awards,
    saturdayBonuses,
    practice: month < settings.cotmStartMonth,
  }
}

export async function draftMonth(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new CaptainLadderError('Month must be YYYY-MM', 400)
  const existing = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  if (existing.rows[0]?.status === 'closed') {
    throw new CaptainLadderError('That month is already closed', 409)
  }

  const captains = await loadActiveCaptains()
  for (const captain of captains) {
    const snap = await computeCaptainMonthSnapshot(captain.user_id, month, captain.commission_rate)
    await upsertMonthResult(captain.user_id, month, snap, false)
  }
  await upsertMonthClose(month, 'draft')
  return getMonthClose(month)
}

async function applyRelegationOrDemotion(
  captainId: string,
  month: string,
  snap: Awaited<ReturnType<typeof computeCaptainMonthSnapshot>>,
  adminId: string
) {
  if (snap.outcome !== 'relegated' && snap.outcome !== 'demoted') return
  const reason = snap.outcome === 'demoted' ? 'demotion' : 'relegation'
  const offset = offsetToTarget(snap.ladderTotal, snap.ladderAfter)
  await query(
    `INSERT INTO captain_ladder_offsets (captain_id, month, points, reason, created_by)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (captain_id, month, reason) DO NOTHING`,
    [captainId, month, offset, reason, adminId]
  )
  await query(`UPDATE captains SET commission_rate = $2 WHERE user_id = $1`, [captainId, snap.rateAfter])
  await query(
    `UPDATE captain_raise_requests
     SET status = 'rejected', decided_by = $2, decided_at = NOW()
     WHERE captain_id = $1 AND status = 'pending'`,
    [captainId, adminId]
  )
}

async function queueRaiseIfEligible(
  captainId: string,
  month: string,
  snap: Awaited<ReturnType<typeof computeCaptainMonthSnapshot>>
) {
  if (snap.outcome !== 'safe') return
  const settings = await getCaptainPointsSettings()
  const closed = await query(
    `SELECT r.month, r.outcome
     FROM captain_month_results r
     JOIN captain_month_closes c ON c.month = r.month
     WHERE r.captain_id = $1 AND (c.status = 'closed' OR r.month = $2)`,
    [captainId, month]
  )
  const results = closed.rows.map((row) => ({
    month: String(row.month).trim(),
    outcome: row.outcome as MonthOutcome,
  }))
  if (raiseBlockedByResults(results, month)) return

  const ladderAfter = snap.ladderTotal
  const next = nextLadderStep(snap.rateBefore, settings.ladderSteps)
  if (!next || ladderAfter < next.points) return

  const pending = await query(
    `SELECT 1 FROM captain_raise_requests WHERE captain_id = $1 AND status = 'pending' LIMIT 1`,
    [captainId]
  )
  if (pending.rows[0]) return

  await query(
    `INSERT INTO captain_raise_requests
       (captain_id, from_rate, to_rate, ladder_total, eligible_month, status)
     VALUES ($1, $2, $3, $4, $5, 'pending')`,
    [captainId, snap.rateBefore, next.share, ladderAfter, month]
  )
}

export async function closeMonth(month: string, adminId: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new CaptainLadderError('Month must be YYYY-MM', 400)
  const existing = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  if (existing.rows[0]?.status === 'closed') return getMonthClose(month)

  const settings = await getCaptainPointsSettings()
  if (month > settings.pointsStartMonth) {
    const prev = previousMonth(month)
    const prevClose = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [prev])
    if (prevClose.rows[0]?.status !== 'closed') {
      throw new CaptainLadderError('Close the previous month first', 400)
    }
  }

  const { awardSaturdayAttendanceBonuses } = await import('./captainPoints.js')
  await awardSaturdayAttendanceBonuses(month, adminId)

  const captains = await loadActiveCaptains()
  for (const captain of captains) {
    const snap = await computeCaptainMonthSnapshot(captain.user_id, month, captain.commission_rate)
    const apply = snap.outcome !== 'practice'
    if (apply) await applyRelegationOrDemotion(captain.user_id, month, snap, adminId)
    await upsertMonthResult(captain.user_id, month, snap, apply)
    if (apply) await queueRaiseIfEligible(captain.user_id, month, snap)
  }
  const { awardCotm } = await import('./captainLeaderboard.js')
  await awardCotm(month, adminId)
  await upsertMonthClose(month, 'closed', adminId)
  return getMonthClose(month)
}

export async function listPendingRaises() {
  const result = await query(
    `SELECT rr.*, u.name AS captain_name
     FROM captain_raise_requests rr
     JOIN users u ON u.id = rr.captain_id
     WHERE rr.status = 'pending'
     ORDER BY rr.created_at ASC`
  )
  return result.rows
}

export async function listDemotionReviews() {
  const result = await query(
    `SELECT r.*, u.name AS captain_name
     FROM captain_month_results r
     JOIN users u ON u.id = r.captain_id
     JOIN captain_month_closes c ON c.month = r.month AND c.status = 'closed'
     WHERE r.needs_hc_review = true AND r.outcome = 'demoted'
     ORDER BY r.month DESC, u.name`
  )
  return result.rows
}

export async function approveRaise(requestId: string, adminId: string) {
  const row = await query(
    `SELECT * FROM captain_raise_requests WHERE id = $1 AND status = 'pending'`,
    [requestId]
  )
  if (!row.rows[0]) throw new CaptainLadderError('Pending raise not found', 404)
  const req = row.rows[0]
  await query(`UPDATE captains SET commission_rate = $2 WHERE user_id = $1`, [
    req.captain_id,
    req.to_rate,
  ])
  const updated = await query(
    `UPDATE captain_raise_requests
     SET status = 'approved', decided_by = $2, decided_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [requestId, adminId]
  )
  return updated.rows[0]
}

export async function rejectRaise(requestId: string, adminId: string) {
  const updated = await query(
    `UPDATE captain_raise_requests
     SET status = 'rejected', decided_by = $2, decided_at = NOW()
     WHERE id = $1 AND status = 'pending'
     RETURNING *`,
    [requestId, adminId]
  )
  if (!updated.rows[0]) throw new CaptainLadderError('Pending raise not found', 404)
  return updated.rows[0]
}

export async function markDemotionReviewed(captainId: string, month: string) {
  const updated = await query(
    `UPDATE captain_month_results
     SET needs_hc_review = false
     WHERE captain_id = $1 AND month = $2 AND outcome = 'demoted'
     RETURNING *`,
    [captainId, month]
  )
  if (!updated.rows[0]) throw new CaptainLadderError('Demotion review not found', 404)
  return updated.rows[0]
}

export async function getCaptainLadderSummary(captainId: string) {
  const settings = await getCaptainPointsSettings()
  const month = nairobiMonthKey()
  const rateRow = await query(
    `SELECT commission_rate::float AS commission_rate FROM captains WHERE user_id = $1`,
    [captainId]
  )
  const share = roundShare(Number(rateRow.rows[0]?.commission_rate ?? START_SHARE))
  const [rawTotal, currentLadder, monthScore, recentClosed] = await Promise.all([
    sumTotalPoints(captainId),
    ladderTotal(captainId),
    sumMonthPoints(captainId, month),
    query(
      `SELECT r.month, r.outcome, r.month_score, r.rate_after, r.needs_hc_review
       FROM captain_month_results r
       JOIN captain_month_closes c ON c.month = r.month AND c.status = 'closed'
       WHERE r.captain_id = $1
       ORDER BY r.month DESC
       LIMIT 1`,
      [captainId]
    ),
  ])
  const next = nextLadderStep(share, settings.ladderSteps)
  const latest = recentClosed.rows[0]
    ? {
        month: String(recentClosed.rows[0].month).trim(),
        outcome: recentClosed.rows[0].outcome,
        monthScore: Number(recentClosed.rows[0].month_score),
        rateAfter: Number(recentClosed.rows[0].rate_after),
      }
    : null

  return {
    share,
    rawTotal,
    ladderTotal: currentLadder,
    nextShare: next?.share ?? null,
    nextPoints: next?.points ?? null,
    pointsToNextRaise: next ? Math.max(0, next.points - currentLadder) : 0,
    month,
    monthScore,
    line: settings.monthlySafeLine,
    daysLeft: nairobiDaysLeftInMonth(),
    latestClosed: latest,
  }
}

export async function draftPreviousNairobiMonth(now = new Date()) {
  const settings = await getCaptainPointsSettings()
  const current = nairobiMonthKey(now)
  const prev = previousMonth(current)
  if (prev < settings.pointsStartMonth) return null
  const existing = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [prev])
  if (existing.rows[0]?.status === 'closed') return null
  return draftMonth(prev)
}
