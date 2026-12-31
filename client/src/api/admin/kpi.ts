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

export const getKpiMonth = async (month: string): Promise<KpiMonthView> =>
  (await api.get('/admin/kpi', { params: { month } })).data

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
