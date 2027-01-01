import { query } from '../config/db.js'
import { nairobiMonthKey } from './captainPoints.js'
import { previousMonth } from './captainLadder.js'
import {
  KPI_START_MONTH,
  KpiDashboardError,
  parseKpiMonth,
  type KpiMonthView,
  type KpiRow,
} from './kpiDashboard.js'
import { getKpiSplit, loadKpiChanges, logKpiChange, type KpiSplitView } from './kpiPhase2.js'
import type { KpiCaptainBoardView } from './kpiCaptainBoard.js'
import type { KpiCaptainTableView } from './kpiCaptains.js'

export interface KpiCloseInfo {
  status: 'open' | 'closed'
  closedAt: string | null
  closedBy: string | null
  closedByName: string | null
  canClose: boolean
  closeBlockReason: string | null
}

export interface KpiQ1Row {
  key: string
  label: string
  month: string
  actual: number | null
  noData: boolean
  realistic: number | null
  reached: boolean
}

export interface KpiQ1View {
  ready: boolean
  rows: KpiQ1Row[]
}

export interface KpiMonthCloseRow {
  month: string
  status: string
  snapshot: {
    view: KpiMonthView
    splits: Record<string, KpiSplitView>
    captains?: KpiCaptainTableView
    captainBoards?: Record<string, KpiCaptainBoardView>
  } | null
  closed_by: string | null
  closed_at: Date | string | null
  closed_by_name: string | null
}

const Q1_START = '2027-03'
const CAPTAIN_MONTHS = ['2026-12', '2027-01', '2027-02', '2027-03']

function monthEnded(month: string, now = new Date()) {
  return month < nairobiMonthKey(now)
}

function asIso(value: Date | string | null | undefined) {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : String(value)
}

export async function loadKpiMonthClose(month: string): Promise<KpiMonthCloseRow | null> {
  const result = await query(
    `SELECT c.month, c.status, c.snapshot, c.closed_by, c.closed_at, u.name AS closed_by_name
     FROM kpi_month_closes c
     LEFT JOIN users u ON u.id = c.closed_by
     WHERE c.month = $1`,
    [month]
  )
  const row = result.rows[0]
  if (!row) return null
  const snapshot =
    typeof row.snapshot === 'string' ? JSON.parse(row.snapshot) : row.snapshot
  return {
    month: String(row.month).trim(),
    status: String(row.status),
    snapshot: snapshot && typeof snapshot === 'object' ? snapshot : null,
    closed_by: row.closed_by == null ? null : String(row.closed_by),
    closed_at: row.closed_at ?? null,
    closed_by_name: row.closed_by_name == null ? null : String(row.closed_by_name),
  }
}

export async function isKpiMonthClosed(month: string) {
  const close = await loadKpiMonthClose(month)
  return close?.status === 'closed'
}

export async function assertKpiMonthOpen(month: string) {
  if (await isKpiMonthClosed(month)) {
    throw new KpiDashboardError('This KPI month is closed. Reopen it before editing.', 409)
  }
}

export async function loadClosedSnapshot(month: string) {
  const close = await loadKpiMonthClose(month)
  if (close?.status !== 'closed' || !close.snapshot?.view) return null
  return close
}

function overlayPreviousRows(rows: KpiRow[], previousRows: KpiRow[]) {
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

export function applyPreviousSnapshot(view: KpiMonthView, previousView: KpiMonthView): KpiMonthView {
  return {
    ...view,
    headlines: overlayPreviousRows(view.headlines, previousView.headlines),
    stock: overlayPreviousRows(view.stock, previousView.stock),
    metrics: overlayPreviousRows(view.metrics, previousView.metrics),
    care: overlayPreviousRows(view.care, previousView.care),
    retention: overlayPreviousRows([view.retention], [previousView.retention])[0],
  }
}

export async function closeBlockReason(month: string, now = new Date()): Promise<string | null> {
  if (!monthEnded(month, now)) return 'Close this KPI month after it has ended.'
  const prev = previousMonth(month)
  if (prev >= KPI_START_MONTH && !(await isKpiMonthClosed(prev))) {
    return 'Close the previous KPI month first.'
  }
  const missingWhatsapp = await query(
    `SELECT u.name
     FROM captains c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN captain_whatsapp_group_sizes s ON s.captain_id = c.user_id AND s.month = $1
     WHERE c.status = 'active' AND s.headcount IS NULL
     ORDER BY u.name`,
    [month]
  )
  if (missingWhatsapp.rows.length > 0) {
    return 'Enter a WhatsApp group size for every active captain before closing.'
  }
  const openPaid = await query(
    `SELECT e.title
     FROM events e
     LEFT JOIN event_planners p ON p.event_id = e.id
     WHERE e.cancelled_at IS NULL
       AND (
         e.points_kind IN ('common_run', 'hike', 'fit_fest', 'marathon')
         OR e.is_community_run = true
       )
       AND e.event_date >= $1::timestamp
       AND e.event_date < ($1::date + INTERVAL '1 month')
       AND e.event_date <= $2
       AND p.closed_at IS NULL
     ORDER BY e.event_date`,
    [`${month}-01`, now]
  )
  if (openPaid.rows.length > 0) {
    return 'Close every started paid event planner before closing the KPI month.'
  }
  return null
}

export async function closeInfo(month: string, now = new Date()): Promise<KpiCloseInfo> {
  const close = await loadKpiMonthClose(month)
  const closed = close?.status === 'closed'
  const reason = closed ? null : await closeBlockReason(month, now)
  return {
    status: closed ? 'closed' : 'open',
    closedAt: closed ? asIso(close?.closed_at) : null,
    closedBy: closed ? close?.closed_by ?? null : null,
    closedByName: closed ? close?.closed_by_name ?? null : null,
    canClose: !closed && reason == null,
    closeBlockReason: closed ? null : reason,
  }
}

async function snapshotSplits(month: string, view: KpiMonthView) {
  const keys = [
    ...view.headlines.map((row) => row.key),
    ...view.stock.map((row) => row.key),
    ...view.metrics.map((row) => row.key),
    ...view.care.map((row) => row.key),
    view.retention.key,
    'scans',
    'ticket_sales',
    'paid_event_trfc_keeps',
  ]
  const splits: Record<string, KpiSplitView> = {}
  for (const key of [...new Set(keys)]) {
    splits[key] = await getKpiSplit(month, key)
  }
  return splits
}

function findRow(view: KpiMonthView, key: string): KpiRow | undefined {
  return [...view.headlines, ...view.stock, ...view.metrics, ...view.care, view.retention].find(
    (row) => row.key === key
  )
}

function q1Reached(actual: number | null, noData: boolean, realistic: number | null) {
  if (noData || actual == null || realistic == null) return false
  return actual >= realistic
}

export async function loadQ1Readiness(selectedMonth: string, currentView: KpiMonthView): Promise<KpiQ1View | null> {
  if (selectedMonth < Q1_START) return null
  const { getKpiMonth } = await import('./kpiDashboard.js')
  const views = new Map<string, KpiMonthView>()
  views.set(selectedMonth, currentView)
  for (const month of ['2027-01', '2027-02', '2027-03', ...CAPTAIN_MONTHS]) {
    if (!views.has(month)) views.set(month, await getKpiMonth(month))
  }
  const march = views.get('2027-03')!
  const january = views.get('2027-01')!
  const fitFest = january.paidEvents.find(
    (row) => row.pointsKind === 'fit_fest' || row.title.toLowerCase().includes('fit fest')
  )
  const retention = findRow(march, 'march_retention')
  const rows: KpiQ1Row[] = [
    q1FromRow('paid_memberships', 'Paid memberships by 31 March', '2027-03', findRow(march, 'paid_memberships')),
    q1FromRow('free_accounts', 'Free accounts by 31 March', '2027-03', findRow(march, 'free_accounts')),
    q1FromRow('whatsapp_share', 'WhatsApp account share', '2027-03', findRow(march, 'whatsapp_share')),
    q1FromRow('saturday_3plus', 'Members at 3 or more Saturdays in January', '2027-01', findRow(january, 'saturday_3plus')),
    q1FromRow('march_retention', 'January paid joiners still coming in March', '2027-03', retention),
    {
      key: 'fit_fest_tickets',
      label: 'Fit Fest tickets in January',
      month: '2027-01',
      actual: fitFest?.ticketsNoData ? null : fitFest?.ticketsSold ?? null,
      noData: !fitFest || fitFest.ticketsNoData || fitFest.ticketsSold == null,
      realistic: fitFest?.realistic ?? 113,
      reached: q1Reached(
        fitFest?.ticketsNoData ? null : fitFest?.ticketsSold ?? null,
        !fitFest || fitFest.ticketsNoData || fitFest.ticketsSold == null,
        fitFest?.realistic ?? 113
      ),
    },
    ...CAPTAIN_MONTHS.map((month) =>
      q1FromRow(
        `captains_100plus_${month}`,
        `Captains scoring 100 or more in ${month}`,
        month,
        findRow(views.get(month)!, 'captains_100plus')
      )
    ),
  ]
  return { ready: rows.every((row) => row.reached), rows }
}

function q1FromRow(key: string, label: string, month: string, row: KpiRow | undefined): KpiQ1Row {
  const actual = row?.actual ?? null
  const noData = !row || row.noData
  const realistic = row?.realistic ?? null
  return {
    key,
    label,
    month,
    actual,
    noData,
    realistic,
    reached: q1Reached(actual, noData, realistic),
  }
}

export async function attachPhase3(view: KpiMonthView): Promise<KpiMonthView> {
  const close = await closeInfo(view.month)
  const q1 = await loadQ1Readiness(view.month, view)
  return { ...view, close, q1 }
}

export async function readClosedKpiMonth(month: string): Promise<KpiMonthView | null> {
  const close = await loadClosedSnapshot(month)
  if (!close?.snapshot?.view) return null
  const view = {
    ...close.snapshot.view,
    changes: await loadKpiChanges(month, 'captains'),
  }
  return attachPhase3(view)
}

export async function closeKpiMonth(monthInput: unknown, adminId: string, now = new Date()) {
  const month = parseKpiMonth(monthInput)
  if (await isKpiMonthClosed(month)) return { month, status: 'closed' as const }
  const reason = await closeBlockReason(month, now)
  if (reason) throw new KpiDashboardError(reason, 400)

  const { buildLiveKpiMonth } = await import('./kpiDashboard.js')
  const { buildLiveKpiCaptainTable } = await import('./kpiCaptains.js')
  const { buildLiveKpiCaptainBoard } = await import('./kpiCaptainBoard.js')
  const view = await buildLiveKpiMonth(month)
  const splits = await snapshotSplits(month, view)
  const captains = await buildLiveKpiCaptainTable(month)
  const { overlayBoardPrevious } = await import('./kpiCaptainBoard.js')
  const previousClose = previousMonth(month) >= KPI_START_MONTH ? await loadClosedSnapshot(previousMonth(month)) : null
  const captainBoards: Record<string, KpiCaptainBoardView> = {}
  for (const row of captains.captains) {
    const key = row.captainId ?? 'none'
    let board = await buildLiveKpiCaptainBoard(month, key)
    const previousBoard = previousClose?.snapshot?.captainBoards?.[key]
    if (previousBoard) board = overlayBoardPrevious(board, previousBoard)
    captainBoards[key] = board
  }
  await query(
    `INSERT INTO kpi_month_closes (month, status, snapshot, closed_by, closed_at, reopened_by, reopened_at)
     VALUES ($1, 'closed', $2::jsonb, $3, NOW(), NULL, NULL)
     ON CONFLICT (month) DO UPDATE SET
       status = 'closed',
       snapshot = EXCLUDED.snapshot,
       closed_by = EXCLUDED.closed_by,
       closed_at = NOW(),
       reopened_by = NULL,
       reopened_at = NULL`,
    [month, JSON.stringify({ view, splits, captains, captainBoards }), adminId]
  )
  await logKpiChange({
    month,
    field: 'month_status',
    oldValue: 'open',
    newValue: 'closed',
    adminId,
  })
  return { month, status: 'closed' as const }
}

export async function reopenKpiMonth(monthInput: unknown, adminId: string) {
  const month = parseKpiMonth(monthInput)
  if (!(await isKpiMonthClosed(month))) {
    throw new KpiDashboardError('This KPI month is already open.', 400)
  }
  await query(
    `UPDATE kpi_month_closes
     SET status = 'open', reopened_by = $2, reopened_at = NOW()
     WHERE month = $1`,
    [month, adminId]
  )
  await logKpiChange({
    month,
    field: 'month_status',
    oldValue: 'closed',
    newValue: 'open',
    adminId,
  })
  return { month, status: 'open' as const }
}

export async function closedSplit(month: string, metric: string): Promise<KpiSplitView | null> {
  const close = await loadClosedSnapshot(month)
  return close?.snapshot?.splits?.[metric] ?? null
}
