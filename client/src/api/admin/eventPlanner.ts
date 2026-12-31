import api from '../index'

export type PlannerEventType = 'none' | 'zone_run' | 'common_run' | 'hike' | 'fit_fest' | 'marathon'

export interface PlannerSettings {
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

export interface PlannerCostLine {
  id?: string
  kind: 'fixed' | 'per_head'
  label: string
  amount: number
}

export interface PlannerPriceLevel {
  id: string
  name: string
  basePrice: number
  limit: number | null
  listedPrice: number
  publicPrice: number
  listedMismatch: boolean
}

export interface SalesFigures {
  tickets: number
  levels: Array<{ name: string; tickets: number; basePrice: number; publicPrice: number; contribution: number }>
  revenue: number
  costsAndFund: number
  grossProfit: number
  captainShare: number
  managerShare: number
  hostShare: number
  trfcKeeps: number
  profitPerHead: number
}

export interface ComparisonFigures {
  tickets: number
  revenue: number
  costsAndFund: number
  grossProfit: number
  captainShare: number
  managerShare: number
  hostShare: number
  trfcKeeps: number
  profitPerHead: number
}

export interface PlannerComparison {
  planned: ComparisonFigures
  actual: ComparisonFigures
  difference: ComparisonFigures
}

export interface PlannerCalc {
  deliveryCostPerHead: number
  rewardFund: number
  breakEven: { tickets: number | null; reachable: boolean; message: string | null; figures: SalesFigures | null }
  matchPrevious: { tickets: number | null; reachable: boolean; message: string | null; figures: SalesFigures | null }
  beatPrevious: { tickets: number | null; reachable: boolean; message: string | null; figures: SalesFigures | null }
  table: Array<{ key: string; label: string; reachable: boolean; message: string | null; figures: SalesFigures | null }>
  freeTicketSales: number | null
  ladder: Array<{ sales: number; percentOff: number; free: boolean }>
  pointsLevels: Array<{
    key: string
    label: string
    percentOff: number
    salesNeeded: number
    points: number
    totalPoints: number
  }>
}

export interface PlannerView {
  event: {
    id: string
    title: string
    eventDate: string
    capacity: number | null
    pointsKind: PlannerEventType
    cancelled: boolean
    hostRegionId: string | null
  }
  settings: PlannerSettings
  paidPlanner: boolean
  freeZonal: boolean
  pricesPublishedAt: string | null
  host: {
    hostRegionId: string | null
    suggestedHostRegionId: string | null
    zones: Array<{ id: string; name: string }>
    checklist: {
      venueConfirmed: boolean
      routeConfirmed: boolean
      volunteersOrganized: boolean
      complete: boolean
    }
  } | null
  inputs: {
    rewardFund: number
    improvementPct: number
    captainSharePct: number
    managerPct: number
    hostPct: number
    previousEventId: string | null
    previousProfitManual: number | null
    previousProfit: number | null
    customTickets: number | null
    points: {
      quarter: number
      half: number
      threeQuarter: number
      target: number
      extra: number
      extraCap: number
    }
    costLines: PlannerCostLine[]
    priceLevels: PlannerPriceLevel[]
  }
  priceWarning: boolean
  calc: PlannerCalc | null
  live: {
    paidTickets: number
    paidRevenue: number
    salesByType: Array<{ ticketTypeId: string | null; name: string; tickets: number; revenue: number }>
    captainSales: Array<{
      captainId: string
      captainName: string
      zoneName: string
      tickets: number
      percentOff: number
      salesStillNeeded: number
      freeTicketSales: number | null
    }>
    figures: SalesFigures | null
    breakEvenTickets: number | null
    matchTickets: number | null
    beatTickets: number | null
    replyCount: number
  }
  actuals: {
    closedAt: string
    tickets: number | null
    revenue: number | null
    costs: number | null
    trfcKeeps: number | null
    planned: PlannerCalc | null
    comparison: PlannerComparison | null
  } | null
  changes: Array<{
    field: string
    old_value: string | null
    new_value: string | null
    created_at: string
    changed_by_name: string | null
  }>
  paidTicketCount: number
}

export interface PlannerSavePayload {
  pointsKind: PlannerEventType
  capacity: number | null
  rewardFund: number
  improvementPct: number
  captainSharePct: number
  managerPct: number
  hostPct: number
  previousEventId: string | null
  previousProfitManual: number | null
  customTickets: number | null
  pointsQuarter: number
  pointsHalf: number
  pointsThreeQuarter: number
  pointsTarget: number
  extraTicketPoints: number
  extraTicketCap: number
  hostRegionId?: string | null
  costLines: Array<{ kind: 'fixed' | 'per_head'; label: string; amount: number }>
  priceLevels: Array<{ id: string; basePrice: number; capacity: number | null }>
  confirmLiveChange?: boolean
}

export const getPlannerSettings = async (): Promise<PlannerSettings> =>
  (await api.get('/admin/event-planner/settings')).data

export const updatePlannerSettings = async (data: Partial<PlannerSettings>): Promise<PlannerSettings> =>
  (await api.put('/admin/event-planner/settings', data)).data

export const getEventPlanner = async (eventId: string): Promise<PlannerView> =>
  (await api.get(`/admin/events/${eventId}/planner`)).data

export const previewEventPlanner = async (eventId: string, data: PlannerSavePayload): Promise<PlannerView> =>
  (await api.post(`/admin/events/${eventId}/planner/preview`, data)).data

export const saveEventPlanner = async (eventId: string, data: PlannerSavePayload): Promise<PlannerView> =>
  (await api.put(`/admin/events/${eventId}/planner`, data)).data

export const closeEventPlanner = async (eventId: string, actualCosts: number): Promise<PlannerView> =>
  (await api.post(`/admin/events/${eventId}/planner/close`, { actualCosts })).data

export const listPreviousPlannerEvents = async (
  eventId: string
): Promise<Array<{ id: string; title: string; event_date: string; actual_trfc_keeps: number | null }>> =>
  (await api.get(`/admin/events/${eventId}/planner/previous`)).data

export const publishPlannerPrices = async (eventId: string, confirmLiveChange = false): Promise<PlannerView> =>
  (await api.post(`/admin/events/${eventId}/planner/publish-prices`, { confirmLiveChange })).data

export const verifyHostChecklist = async (
  eventId: string,
  item: 'venue' | 'route' | 'volunteers',
  confirmed: boolean
): Promise<PlannerView> => (await api.post(`/admin/events/${eventId}/planner/host-checklist`, { item, confirmed })).data
