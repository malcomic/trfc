import { query } from '../config/db.js'
import { nairobiMonthKey } from './captainPoints.js'
import { previousMonth } from './captainLadder.js'
import {
  COACH_KPI_START_MONTH,
  parseCoachKpiMonth,
  type CoachKpiMonthView,
  type CoachKpiRow,
} from './coachKpiDashboard.js'
import { COACH_KPI_METRIC_KEYS, type CoachKpiSplitView } from './coachKpiPhase2.js'
import { loadKpiChanges, logKpiChange } from './kpiPhase2.js'
import { KpiDashboardError } from './kpiDashboard.js'

export interface CoachKpiCloseInfo {
  status: 'open' | 'closed'
  closedAt: string | null
  closedBy: string | null
  closedByName: string | null
  canClose: boolean
  closeBlockReason: string | null
}

export interface CoachKpiMonthCloseRow {
  month: string
  status: string
  snapshot: { view: CoachKpiMonthView; splits: Record<string, CoachKpiSplitView> } | null
  closed_by: string | null
  closed_at: Date | string | null
  closed_by_name: string | null
}

function monthEnded(month: string, now = new Date()) {
  return month < nairobiMonthKey(now)
}

function asIso(value: Date | string | null | undefined) {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : String(value)
}

export async function loadCoachKpiMonthClose(month: string): Promise<CoachKpiMonthCloseRow | null> {
  const result = await query(
    `SELECT c.month, c.status, c.snapshot, c.closed_by, c.closed_at, u.name AS closed_by_name
     FROM coach_kpi_month_closes c
     LEFT JOIN users u ON u.id = c.closed_by
     WHERE c.month = $1`,
    [month]
  )
  const row = result.rows[0]
  if (!row) return null
  const snapshot = typeof row.snapshot === 'string' ? JSON.parse(row.snapshot) : row.snapshot
  return {
    month: String(row.month).trim(),
    status: String(row.status),
    snapshot: snapshot && typeof snapshot === 'object' ? snapshot : null,
    closed_by: row.closed_by == null ? null : String(row.closed_by),
    closed_at: row.closed_at ?? null,
    closed_by_name: row.closed_by_name == null ? null : String(row.closed_by_name),
  }
}

export async function isCoachKpiMonthClosed(month: string) {
  const close = await loadCoachKpiMonthClose(month)
  return close?.status === 'closed'
}

export async function assertCoachKpiMonthOpen(month: string) {
  if (await isCoachKpiMonthClosed(month)) {
    throw new KpiDashboardError('This coaches KPI month is closed. Reopen it before editing.', 409)
  }
}

export async function loadClosedCoachSnapshot(month: string) {
  const close = await loadCoachKpiMonthClose(month)
  if (close?.status !== 'closed' || !close.snapshot?.view) return null
  return close
}

function overlayPreviousRows(rows: CoachKpiRow[], previousRows: CoachKpiRow[]) {
  const byKey = new Map(previousRows.map((row) => [row.key, row]))
  return rows.map((row) => {
    const previous = byKey.get(row.key)
    if (!previous) return row
    return {
      ...row,
      previousActual: previous.actual,
      previousNoData: previous.noData,
    }
  })
}

export function applyCoachPreviousSnapshot(view: CoachKpiMonthView, previousView: CoachKpiMonthView): CoachKpiMonthView {
  return {
    ...view,
    headlines: overlayPreviousRows(view.headlines, previousView.headlines),
    stock: overlayPreviousRows(view.stock, previousView.stock),
    metrics: overlayPreviousRows(view.metrics, previousView.metrics),
    care: overlayPreviousRows(view.care, previousView.care),
    group: overlayPreviousRows(view.group, previousView.group),
  }
}

export async function coachCloseBlockReason(month: string, now = new Date()): Promise<string | null> {
  if (!monthEnded(month, now)) return 'Close this coaches KPI month after it has ended.'
  const prev = previousMonth(month)
  if (prev >= COACH_KPI_START_MONTH && !(await isCoachKpiMonthClosed(prev))) {
    return 'Close the previous coaches KPI month first.'
  }
  return null
}

export async function coachCloseInfo(month: string, now = new Date()): Promise<CoachKpiCloseInfo> {
  const close = await loadCoachKpiMonthClose(month)
  const closed = close?.status === 'closed'
  const reason = closed ? null : await coachCloseBlockReason(month, now)
  return {
    status: closed ? 'closed' : 'open',
    closedAt: closed ? asIso(close?.closed_at) : null,
    closedBy: closed ? close?.closed_by ?? null : null,
    closedByName: closed ? close?.closed_by_name ?? null : null,
    canClose: !closed && reason == null,
    closeBlockReason: closed ? null : reason,
  }
}

async function snapshotCoachSplits(month: string, now = new Date()) {
  const { getCoachKpiSplit } = await import('./coachKpiPhase2.js')
  const splits: Record<string, CoachKpiSplitView> = {}
  for (const key of COACH_KPI_METRIC_KEYS) {
    splits[key] = await getCoachKpiSplit(month, key, now)
  }
  return splits
}

export async function attachCoachPhase3(view: CoachKpiMonthView, now = new Date()): Promise<CoachKpiMonthView> {
  return { ...view, close: await coachCloseInfo(view.month, now) }
}

export async function readClosedCoachKpiMonth(month: string, now = new Date()): Promise<CoachKpiMonthView | null> {
  const close = await loadClosedCoachSnapshot(month)
  if (!close?.snapshot?.view) return null
  const view = {
    ...close.snapshot.view,
    changes: await loadKpiChanges(month, 'coaches'),
  }
  return attachCoachPhase3(view, now)
}

export async function closeCoachKpiMonth(monthInput: unknown, adminId: string, now = new Date()) {
  const month = parseCoachKpiMonth(monthInput)
  if (await isCoachKpiMonthClosed(month)) return { month, status: 'closed' as const }
  const reason = await coachCloseBlockReason(month, now)
  if (reason) throw new KpiDashboardError(reason, 400)

  const { buildLiveCoachKpiMonth } = await import('./coachKpiDashboard.js')
  const view = await buildLiveCoachKpiMonth(month, now)
  const splits = await snapshotCoachSplits(month, now)
  await query(
    `INSERT INTO coach_kpi_month_closes (month, status, snapshot, closed_by, closed_at, reopened_by, reopened_at)
     VALUES ($1, 'closed', $2::jsonb, $3, NOW(), NULL, NULL)
     ON CONFLICT (month) DO UPDATE SET
       status = 'closed',
       snapshot = EXCLUDED.snapshot,
       closed_by = EXCLUDED.closed_by,
       closed_at = NOW(),
       reopened_by = NULL,
       reopened_at = NULL`,
    [month, JSON.stringify({ view, splits }), adminId]
  )
  await logKpiChange({
    month,
    field: 'coach_month_status',
    oldValue: 'open',
    newValue: 'closed',
    adminId,
  })
  return { month, status: 'closed' as const }
}

export async function reopenCoachKpiMonth(monthInput: unknown, adminId: string) {
  const month = parseCoachKpiMonth(monthInput)
  if (!(await isCoachKpiMonthClosed(month))) {
    throw new KpiDashboardError('This coaches KPI month is already open.', 400)
  }
  await query(
    `UPDATE coach_kpi_month_closes
     SET status = 'open', reopened_by = $2, reopened_at = NOW()
     WHERE month = $1`,
    [month, adminId]
  )
  await logKpiChange({
    month,
    field: 'coach_month_status',
    oldValue: 'closed',
    newValue: 'open',
    adminId,
  })
  return { month, status: 'open' as const }
}

export async function closedCoachSplit(month: string, metric: string): Promise<CoachKpiSplitView | null> {
  const close = await loadClosedCoachSnapshot(month)
  if (!close) return null
  return close.snapshot?.splits?.[metric] ?? { month, metric, coaches: [], programs: [] }
}
