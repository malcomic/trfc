import { describe, expect, it } from 'vitest'
import {
  actualPlannerFigures,
  buildLadder,
  calculatePlanner,
  captainSeatPrice,
  comparisonFiguresFrom,
  figuresAt,
  fillLevels,
  freeTicketSales,
  percentOffAfterSales,
  plannerComparison,
  pointsLevelSales,
  type PlannerCalcInput,
} from '../../utils/eventPlannerCalc.js'

const fitFest = (overrides: Partial<PlannerCalcInput> = {}): PlannerCalcInput => ({
  capacity: 150,
  levels: [
    { name: 'Early bird', basePrice: 997, limit: 30 },
    { name: 'Regular', basePrice: 1297, limit: null },
  ],
  rewardFund: 200,
  fixedCosts: 45000,
  perHeadCosts: 600,
  captainSharePct: 20,
  managerPct: 0,
  hostPct: 0,
  previousProfit: 30000,
  improvementPct: 10,
  ...overrides,
})

describe('event planner calculator', () => {
  it('fills the cheapest price level first', () => {
    const filled = fillLevels(78, fitFest().levels, 200, 600)
    expect(filled.map((level) => [level.name, level.tickets])).toEqual([
      ['Early bird', 30],
      ['Regular', 48],
    ])
  })

  it('matches the Fit Fest brief table when manager and host are 0', () => {
    const result = calculatePlanner(fitFest())
    const row = (key: string) => result.table.find((item) => item.key === key)?.figures

    expect(result.breakEven.tickets).toBe(78)
    expect(result.breakEven.levels?.map((level) => level.tickets)).toEqual([30, 48])
    expect(row('half')).toMatchObject({ tickets: 75, revenue: 103275, costsAndFund: 105000, grossProfit: -1725, captainShare: 0, trfcKeeps: -1725 })
    expect(row('breakEven')).toMatchObject({ tickets: 78, revenue: 107766, costsAndFund: 107400, grossProfit: 366, captainShare: 73, trfcKeeps: 293 })
    expect(row('threeQuarter')).toMatchObject({ tickets: 113, revenue: 160161, grossProfit: 24761, captainShare: 4952, trfcKeeps: 19809 })
    expect(result.matchPrevious.tickets).toBe(132)
    expect(row('match')).toMatchObject({ tickets: 132, revenue: 188604, grossProfit: 38004, captainShare: 7601, trfcKeeps: 30403 })
    expect(result.beatPrevious.tickets).toBe(137)
    expect(row('beat')).toMatchObject({ tickets: 137, revenue: 196089, grossProfit: 41489, captainShare: 8298, trfcKeeps: 33191 })
    expect(row('full')).toMatchObject({ tickets: 150, revenue: 215550, grossProfit: 50550, captainShare: 10110, trfcKeeps: 40440 })
  })

  it('recomputes match and beat from TRFC keeps when the paid-event manager is 20%', () => {
    const result = calculatePlanner(fitFest({ managerPct: 20 }))
    expect(result.breakEven.tickets).toBe(78)
    expect(result.matchPrevious.reachable).toBe(true)
    expect(result.matchPrevious.tickets).toBeGreaterThan(132)
    expect(result.matchPrevious.figures?.trfcKeeps).toBeGreaterThanOrEqual(30000)
    if ((result.beatPrevious.tickets ?? 0) > 150 || !result.beatPrevious.reachable) {
      expect(result.beatPrevious.message).toBe('not reachable at these prices')
    } else {
      expect(result.beatPrevious.figures?.trfcKeeps).toBeGreaterThanOrEqual(33000)
    }
  })

  it('splits a community run of 10,000 gross profit', () => {
    const figures = figuresAt(1, {
      levels: [{ name: 'Run', basePrice: 10600, limit: null }],
      rewardFund: 0,
      fixedCosts: 0,
      perHeadCosts: 600,
      captainSharePct: 20,
      managerPct: 10,
      hostPct: 10,
    })
    expect(figures.grossProfit).toBe(10000)
    expect(figures.captainShare).toBe(2000)
    expect(figures.managerShare).toBe(800)
    expect(figures.hostShare).toBe(800)
    expect(figures.trfcKeeps).toBe(6400)
  })

  it('marks a beat target above capacity as unreachable', () => {
    const result = calculatePlanner(fitFest({ previousProfit: 100000, improvementPct: 10, managerPct: 20 }))
    expect(result.beatPrevious.reachable).toBe(false)
    expect(result.beatPrevious.message).toBe('not reachable at these prices')
  })

  it('rounds the Fit Fest free-ticket ladder and points levels', () => {
    expect(freeTicketSales(600, 200)).toBe(3)
    expect(percentOffAfterSales(1, 3)).toBe(33)
    expect(percentOffAfterSales(2, 3)).toBe(67)
    expect(percentOffAfterSales(3, 3)).toBe(100)
    expect(buildLadder(3).map((step) => step.percentOff)).toEqual([33, 67, 100])
    expect(pointsLevelSales(3)).toEqual({ quarter: 1, half: 2, threeQuarter: 3, target: 3 })
    expect(pointsLevelSales(12)).toEqual({ quarter: 3, half: 6, threeQuarter: 9, target: 12 })
    const result = calculatePlanner(fitFest())
    expect(result.freeTicketSales).toBe(3)
    expect(result.pointsLevels.map((level) => level.salesNeeded)).toEqual([1, 2, 3, 3])
  })

  it('discounts the captain base price and still charges the reward fund', () => {
    expect(captainSeatPrice(997, 200, 33)).toBe(868)
    expect(captainSeatPrice(997, 200, 67)).toBe(529)
    expect(captainSeatPrice(997, 200, 100)).toBe(200)
  })

  it('builds planned figures at the sold ticket count', () => {
    const planned = comparisonFiguresFrom(figuresAt(75, fitFest()))
    expect(planned).toMatchObject({
      tickets: 75,
      revenue: 103275,
      costsAndFund: 105000,
      grossProfit: -1725,
      captainShare: 0,
      trfcKeeps: -1725,
    })
  })

  it('takes captains share from actual paid revenue after costs and the reward fund', () => {
    const actual = actualPlannerFigures({
      tickets: 1,
      revenue: 1000,
      costs: 300,
      rewardFund: 200,
      captainSharePct: 20,
      managerPct: 10,
      hostPct: 10,
    })
    expect(actual).toMatchObject({
      tickets: 1,
      revenue: 1000,
      costsAndFund: 500,
      grossProfit: 500,
      captainShare: 100,
      managerShare: 40,
      hostShare: 40,
      trfcKeeps: 320,
    })
  })

  it('subtracts planned figures from actual figures for the close comparison', () => {
    const planned = comparisonFiguresFrom(figuresAt(1, {
      levels: [{ name: 'General Admission', basePrice: 800, limit: 40 }],
      rewardFund: 200,
      fixedCosts: 1000,
      perHeadCosts: 600,
      captainSharePct: 20,
      managerPct: 10,
      hostPct: 10,
    }))
    const actual = actualPlannerFigures({
      tickets: 1,
      revenue: 1000,
      costs: 300,
      rewardFund: 200,
      captainSharePct: 20,
      managerPct: 10,
      hostPct: 10,
    })
    const comparison = plannerComparison(planned, actual)
    expect(comparison.difference.captainShare).toBe(actual.captainShare - planned.captainShare)
    expect(comparison.difference.trfcKeeps).toBe(actual.trfcKeeps - planned.trfcKeeps)
  })
})
