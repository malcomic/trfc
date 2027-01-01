import api from '../index'

export type KpiColour = 'red' | 'yellow' | 'green'
export type KpiKind = 'flow' | 'stock'
export type KpiUnit = 'count' | 'kes' | 'percent'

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

export interface CoachKpiRow {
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
  held?: number
  started?: number
  used?: number
  limit?: number
}

export interface CoachKpiPlaceRow {
  coachId: string
  name: string
  used: number
  limit: number
}

export interface CoachKpiSplitView {
  month: string
  metric: string
  coaches: KpiSplitRow[]
  programs: KpiSplitRow[]
}

export interface CoachKpiMonthView {
  month: string
  previousMonth: string | null
  headlines: CoachKpiRow[]
  stock: CoachKpiRow[]
  metrics: CoachKpiRow[]
  care: CoachKpiRow[]
  group: CoachKpiRow[]
  places: CoachKpiPlaceRow[]
  changes: KpiChangeRow[]
  close?: KpiCloseInfo
}

export interface KpiMonthView {
  month: string
  previousMonth: string | null
  headlines: KpiRow[]
  stock: KpiRow[]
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
  close?: KpiCloseInfo
  q1?: KpiQ1View | null
}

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

export const getKpiMonth = async (month: string): Promise<KpiMonthView> =>
  (await api.get('/admin/kpi', { params: { month } })).data

export const getKpiCaptainTable = async (month: string): Promise<KpiCaptainTableView> =>
  (await api.get('/admin/kpi/captains', { params: { month } })).data

export const getKpiCaptainBoard = async (month: string, captainId: string): Promise<KpiCaptainBoardView> =>
  (await api.get(`/admin/kpi/captains/${captainId}`, { params: { month } })).data

export const getCoachKpiMonth = async (month: string): Promise<CoachKpiMonthView> =>
  (await api.get('/admin/kpi/coaches', { params: { month } })).data

export const getCoachKpiSplit = async (month: string, metric: string): Promise<CoachKpiSplitView> =>
  (await api.get('/admin/kpi/coaches/split', { params: { month, metric } })).data

export const saveCoachKpiTargets = async (
  month: string,
  targets: Array<{ metricKey: string; floor: number | null; realistic: number | null; stretch: number | null }>
) => (await api.put('/admin/kpi/coaches/targets', { month, targets })).data

export const getKpiSplit = async (month: string, metric: string): Promise<KpiSplitView> =>
  (await api.get('/admin/kpi/split', { params: { month, metric } })).data

export const saveKpiTargets = async (
  month: string,
  targets: Array<{ metricKey: string; floor: number | null; realistic: number | null; stretch: number | null }>
) => (await api.put('/admin/kpi/targets', { month, targets })).data

export const saveKpiAdSpend = async (month: string, adSpend: number | null) =>
  (await api.put('/admin/kpi/inputs', { month, adSpend })).data

export const saveKpiWhatsappSize = async (month: string, captainId: string, headcount: number) =>
  (await api.put('/admin/kpi/whatsapp-sizes', { month, captainId, headcount })).data

export const closeKpiMonth = async (month: string) =>
  (await api.post('/admin/kpi/close', { month })).data

export const reopenKpiMonth = async (month: string) =>
  (await api.post('/admin/kpi/reopen', { month })).data

export const closeCoachKpiMonth = async (month: string) =>
  (await api.post('/admin/kpi/coaches/close', { month })).data

export const reopenCoachKpiMonth = async (month: string) =>
  (await api.post('/admin/kpi/coaches/reopen', { month })).data
