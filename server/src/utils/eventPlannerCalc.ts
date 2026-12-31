/** Pure event-planner math. Money is rounded to the nearest shilling; percents to the nearest whole percent. */

export const PLANNER_EVENT_TYPES = ['zone_run', 'common_run', 'hike', 'fit_fest', 'marathon', 'none'] as const
export type PlannerEventType = (typeof PLANNER_EVENT_TYPES)[number]

export const PAID_PLANNER_TYPES: PlannerEventType[] = ['common_run', 'hike', 'fit_fest', 'marathon']

export function roundKes(n: number): number {
  return Math.round(n)
}

export function roundPct(n: number): number {
  return Math.round(n)
}

export function isPaidPlannerType(type: string | null | undefined): boolean {
  return PAID_PLANNER_TYPES.includes((type || 'none') as PlannerEventType)
}

export function isFreeZonalType(type: string | null | undefined): boolean {
  return type === 'zone_run'
}

export interface PlannerPriceLevel {
  id?: string
  name: string
  basePrice: number
  limit: number | null
}

export interface PlannerCalcInput {
  capacity: number | null
  levels: PlannerPriceLevel[]
  rewardFund: number
  fixedCosts: number
  perHeadCosts: number
  captainSharePct: number
  managerPct: number
  hostPct: number
  previousProfit: number | null
  improvementPct: number
  customTickets?: number | null
  pointsQuarter?: number
  pointsHalf?: number
  pointsThreeQuarter?: number
  pointsTarget?: number
}

export interface FilledLevel {
  name: string
  tickets: number
  basePrice: number
  publicPrice: number
  contribution: number
}

export interface SalesFigures {
  tickets: number
  levels: FilledLevel[]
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

export interface TargetResult {
  tickets: number | null
  reachable: boolean
  message: string | null
  figures: SalesFigures | null
  levels: FilledLevel[] | null
}

export interface ProfitTableRow {
  key: string
  label: string
  reachable: boolean
  message: string | null
  figures: SalesFigures | null
}

export interface RewardStep {
  sales: number
  percentOff: number
  free: boolean
}

export interface PointsLevelPreview {
  key: 'quarter' | 'half' | 'threeQuarter' | 'target'
  label: string
  percentOff: number
  salesNeeded: number
  points: number
  totalPoints: number
}

export interface PlannerCalcResult {
  deliveryCostPerHead: number
  rewardFund: number
  publicLevels: Array<PlannerPriceLevel & { publicPrice: number; contribution: number }>
  breakEven: TargetResult
  matchPrevious: TargetResult
  beatPrevious: TargetResult
  table: ProfitTableRow[]
  freeTicketSales: number | null
  ladder: RewardStep[]
  pointsLevels: PointsLevelPreview[]
}

const SEARCH_CAP = 10_000

export function publicPrice(basePrice: number, rewardFund: number): number {
  return roundKes(basePrice + rewardFund)
}

export function contributionPerTicket(basePrice: number, perHeadCosts: number): number {
  return roundKes(basePrice - perHeadCosts)
}

export function sortedLevels(levels: PlannerPriceLevel[], rewardFund: number): PlannerPriceLevel[] {
  return [...levels].sort((a, b) => {
    const priceDiff = publicPrice(a.basePrice, rewardFund) - publicPrice(b.basePrice, rewardFund)
    if (priceDiff !== 0) return priceDiff
    return a.basePrice - b.basePrice
  })
}

export function maxSearchTickets(capacity: number | null, levels: PlannerPriceLevel[]): number {
  if (capacity != null && capacity >= 0) return capacity
  if (levels.length > 0 && levels.every((level) => level.limit != null)) {
    return levels.reduce((sum, level) => sum + (level.limit ?? 0), 0)
  }
  return SEARCH_CAP
}

export function fillLevels(
  tickets: number,
  levels: PlannerPriceLevel[],
  rewardFund: number,
  perHeadCosts: number
): FilledLevel[] {
  const ordered = sortedLevels(levels, rewardFund)
  let remaining = Math.max(0, tickets)
  return ordered.map((level) => {
    const cap = level.limit == null ? remaining : Math.max(0, level.limit)
    const taken = Math.min(remaining, cap)
    remaining -= taken
    return {
      name: level.name,
      tickets: taken,
      basePrice: roundKes(level.basePrice),
      publicPrice: publicPrice(level.basePrice, rewardFund),
      contribution: contributionPerTicket(level.basePrice, perHeadCosts),
    }
  })
}

export function figuresAt(
  tickets: number,
  input: Pick<
    PlannerCalcInput,
    'levels' | 'rewardFund' | 'fixedCosts' | 'perHeadCosts' | 'captainSharePct' | 'managerPct' | 'hostPct'
  >
): SalesFigures {
  const filled = fillLevels(tickets, input.levels, input.rewardFund, input.perHeadCosts)
  const sold = filled.reduce((sum, level) => sum + level.tickets, 0)
  const revenue = filled.reduce((sum, level) => sum + level.tickets * level.publicPrice, 0)
  const costsAndFund = roundKes(input.fixedCosts + sold * input.perHeadCosts + sold * input.rewardFund)
  const grossProfit = roundKes(revenue - costsAndFund)
  const captainShare = grossProfit > 0 ? roundKes((input.captainSharePct / 100) * grossProfit) : 0
  const remainder = roundKes(grossProfit - captainShare)
  const managerShare = remainder > 0 ? roundKes((input.managerPct / 100) * remainder) : 0
  const hostShare = remainder > 0 ? roundKes((input.hostPct / 100) * remainder) : 0
  const trfcKeeps = roundKes(remainder - managerShare - hostShare)
  return {
    tickets: sold,
    levels: filled,
    revenue: roundKes(revenue),
    costsAndFund,
    grossProfit,
    captainShare,
    managerShare,
    hostShare,
    trfcKeeps,
    profitPerHead: sold > 0 ? roundKes(trfcKeeps / sold) : 0,
  }
}

function unreachable(message = 'not reachable at these prices'): TargetResult {
  return { tickets: null, reachable: false, message, figures: null, levels: null }
}

function found(figures: SalesFigures): TargetResult {
  return {
    tickets: figures.tickets,
    reachable: true,
    message: null,
    figures,
    levels: figures.levels,
  }
}

export function findSmallestTickets(
  input: PlannerCalcInput,
  predicate: (figures: SalesFigures) => boolean
): TargetResult {
  const maxN = maxSearchTickets(input.capacity, input.levels)
  if (maxN <= 0 && !predicate(figuresAt(0, input))) return unreachable()
  for (let n = 0; n <= maxN; n++) {
    const figures = figuresAt(n, input)
    if (predicate(figures)) return found(figures)
  }
  return unreachable()
}

export function freeTicketSales(perHeadCosts: number, rewardFund: number): number | null {
  if (!(rewardFund > 0) || !(perHeadCosts > 0)) return null
  return Math.ceil(perHeadCosts / rewardFund)
}

export function percentOffAfterSales(sales: number, target: number): number {
  if (target <= 0) return 0
  return Math.min(100, roundPct((sales / target) * 100))
}

/** Captain own-seat price: discount the base, then still charge the reward fund. */
export function captainSeatPrice(basePrice: number, rewardFund: number, percentOff: number): number {
  const off = Math.min(100, Math.max(0, percentOff))
  const discountedBase = roundKes(roundKes(basePrice) * (1 - off / 100))
  return roundKes(discountedBase + roundKes(rewardFund))
}

export function salesStillNeeded(sales: number, target: number | null): number {
  if (target == null || target <= 0) return 0
  return Math.max(0, target - Math.max(0, sales))
}

export function nextPointsLevel(
  sales: number,
  target: number | null
): { key: 'quarter' | 'half' | 'threeQuarter' | 'target'; salesNeeded: number } | null {
  if (target == null || target <= 0) return null
  const levels = pointsLevelSales(target)
  if (sales < levels.quarter) return { key: 'quarter', salesNeeded: levels.quarter }
  if (sales < levels.half) return { key: 'half', salesNeeded: levels.half }
  if (sales < levels.threeQuarter) return { key: 'threeQuarter', salesNeeded: levels.threeQuarter }
  if (sales < levels.target) return { key: 'target', salesNeeded: levels.target }
  return null
}

export function buildLadder(target: number | null): RewardStep[] {
  if (target == null || target <= 0) return []
  return Array.from({ length: target }, (_, i) => {
    const sales = i + 1
    const percentOff = percentOffAfterSales(sales, target)
    return { sales, percentOff, free: sales >= target }
  })
}

export function pointsLevelSales(target: number): { quarter: number; half: number; threeQuarter: number; target: number } {
  return {
    quarter: Math.max(1, Math.ceil(0.25 * target)),
    half: Math.max(1, Math.ceil(0.5 * target)),
    threeQuarter: Math.max(1, Math.ceil(0.75 * target)),
    target,
  }
}

export function buildPointsPreview(
  target: number | null,
  points: { quarter: number; half: number; threeQuarter: number; target: number }
): PointsLevelPreview[] {
  if (target == null || target <= 0) return []
  const sales = pointsLevelSales(target)
  const rows: Array<Omit<PointsLevelPreview, 'totalPoints'>> = [
    { key: 'quarter', label: 'Quarter of the target', percentOff: 25, salesNeeded: sales.quarter, points: points.quarter },
    { key: 'half', label: 'Half of the target', percentOff: 50, salesNeeded: sales.half, points: points.half },
    {
      key: 'threeQuarter',
      label: 'Three quarters of the target',
      percentOff: 75,
      salesNeeded: sales.threeQuarter,
      points: points.threeQuarter,
    },
    { key: 'target', label: 'Target reached, free ticket', percentOff: 100, salesNeeded: sales.target, points: points.target },
  ]
  let total = 0
  return rows.map((row) => {
    total += row.points
    return { ...row, totalPoints: total }
  })
}

function tableRow(key: string, label: string, target: TargetResult): ProfitTableRow {
  return {
    key,
    label,
    reachable: target.reachable,
    message: target.message,
    figures: target.figures,
  }
}

function ticketsRow(key: string, label: string, tickets: number, input: PlannerCalcInput): ProfitTableRow {
  const maxN = maxSearchTickets(input.capacity, input.levels)
  if (tickets > maxN) {
    return { key, label, reachable: false, message: 'not reachable at these prices', figures: null }
  }
  return { key, label, reachable: true, message: null, figures: figuresAt(tickets, input) }
}

export function calculatePlanner(input: PlannerCalcInput): PlannerCalcResult {
  const deliveryCostPerHead = roundKes(input.perHeadCosts)
  const publicLevels = sortedLevels(input.levels, input.rewardFund).map((level) => ({
    ...level,
    publicPrice: publicPrice(level.basePrice, input.rewardFund),
    contribution: contributionPerTicket(level.basePrice, deliveryCostPerHead),
  }))

  const breakEven = findSmallestTickets(input, (figures) => figures.grossProfit >= 0)
  const matchPrevious =
    input.previousProfit == null
      ? unreachable('Enter the previous event profit to match it')
      : findSmallestTickets(input, (figures) => figures.trfcKeeps >= input.previousProfit!)
  const beatTarget =
    input.previousProfit == null ? null : roundKes(input.previousProfit * (1 + input.improvementPct / 100))
  const beatPrevious =
    beatTarget == null
      ? unreachable('Enter the previous event profit to beat it')
      : findSmallestTickets(input, (figures) => figures.trfcKeeps >= beatTarget)

  const maxN = maxSearchTickets(input.capacity, input.levels)
  const half = input.capacity != null ? Math.round(input.capacity * 0.5) : Math.round(maxN * 0.5)
  const threeQuarter = input.capacity != null ? Math.round(input.capacity * 0.75) : Math.round(maxN * 0.75)

  const table: ProfitTableRow[] = [
    tableRow('breakEven', 'Break-even', breakEven),
    tableRow('match', 'Match previous event', matchPrevious),
    tableRow('beat', 'Beat previous event', beatPrevious),
    ticketsRow('half', '50% of capacity', half, input),
    ticketsRow('threeQuarter', '75% of capacity', threeQuarter, input),
    ticketsRow('full', 'Full capacity', maxN, input),
  ]
  if (input.customTickets != null && input.customTickets >= 0) {
    table.push(ticketsRow('custom', `${input.customTickets} tickets`, input.customTickets, input))
  }

  const freeSales = freeTicketSales(deliveryCostPerHead, input.rewardFund)
  return {
    deliveryCostPerHead,
    rewardFund: roundKes(input.rewardFund),
    publicLevels,
    breakEven,
    matchPrevious,
    beatPrevious,
    table,
    freeTicketSales: freeSales,
    ladder: buildLadder(freeSales),
    pointsLevels: buildPointsPreview(freeSales, {
      quarter: input.pointsQuarter ?? 4,
      half: input.pointsHalf ?? 4,
      threeQuarter: input.pointsThreeQuarter ?? 6,
      target: input.pointsTarget ?? 6,
    }),
  }
}

export function sharesForType(
  type: string | null | undefined,
  settings: {
    captainSharePct: number
    paidManagerPct: number
    communityManagerPct: number
    communityHostPct: number
  },
  overrides?: { captainSharePct?: number | null; managerPct?: number | null; hostPct?: number | null }
): { captainSharePct: number; managerPct: number; hostPct: number } {
  const captainSharePct = overrides?.captainSharePct ?? settings.captainSharePct
  if (type === 'common_run') {
    return {
      captainSharePct,
      managerPct: overrides?.managerPct ?? settings.communityManagerPct,
      hostPct: overrides?.hostPct ?? settings.communityHostPct,
    }
  }
  if (type === 'hike' || type === 'fit_fest' || type === 'marathon') {
    return {
      captainSharePct,
      managerPct: overrides?.managerPct ?? settings.paidManagerPct,
      hostPct: 0,
    }
  }
  return { captainSharePct: 0, managerPct: 0, hostPct: 0 }
}

export function comparisonFiguresFrom(figures: Pick<SalesFigures, keyof ComparisonFigures>): ComparisonFigures {
  return {
    tickets: figures.tickets,
    revenue: figures.revenue,
    costsAndFund: figures.costsAndFund,
    grossProfit: figures.grossProfit,
    captainShare: figures.captainShare,
    managerShare: figures.managerShare,
    hostShare: figures.hostShare,
    trfcKeeps: figures.trfcKeeps,
    profitPerHead: figures.profitPerHead,
  }
}

/** Actual close figures from paid revenue and the costs the admin typed. Same rounding as planner close. */
export function actualPlannerFigures(input: {
  tickets: number
  revenue: number
  costs: number
  rewardFund: number
  captainSharePct: number
  managerPct: number
  hostPct: number
}): ComparisonFigures {
  const tickets = Math.max(0, Number(input.tickets) || 0)
  const revenue = Number(input.revenue) || 0
  const costs = Number(input.costs) || 0
  const rewardFund = Number(input.rewardFund) || 0
  const costsAndFund = roundKes(costs + tickets * rewardFund)
  const grossProfit = roundKes(revenue - costs - tickets * rewardFund)
  const captainShare = grossProfit > 0 ? roundKes((input.captainSharePct / 100) * grossProfit) : 0
  const remainder = roundKes(grossProfit - captainShare)
  const managerShare = remainder > 0 ? roundKes((input.managerPct / 100) * remainder) : 0
  const hostShare = remainder > 0 ? roundKes((input.hostPct / 100) * remainder) : 0
  const trfcKeeps = roundKes(remainder - managerShare - hostShare)
  return {
    tickets,
    revenue: roundKes(revenue),
    costsAndFund,
    grossProfit,
    captainShare,
    managerShare,
    hostShare,
    trfcKeeps,
    profitPerHead: tickets > 0 ? roundKes(trfcKeeps / tickets) : 0,
  }
}

export function plannerComparison(planned: ComparisonFigures, actual: ComparisonFigures): PlannerComparison {
  const difference = (key: keyof ComparisonFigures) => roundKes(actual[key] - planned[key])
  return {
    planned,
    actual,
    difference: {
      tickets: actual.tickets - planned.tickets,
      revenue: difference('revenue'),
      costsAndFund: difference('costsAndFund'),
      grossProfit: difference('grossProfit'),
      captainShare: difference('captainShare'),
      managerShare: difference('managerShare'),
      hostShare: difference('hostShare'),
      trfcKeeps: difference('trfcKeeps'),
      profitPerHead: difference('profitPerHead'),
    },
  }
}
