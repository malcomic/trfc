import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import { invalidateCaptainPointsSettingsCache } from '../../utils/captainPoints.js'
import {
  closeMonth,
  draftMonth,
  evaluateMonthOutcome,
  ladderTotal,
  nextLadderStep,
  offsetToTarget,
  raiseBlockedByResults,
} from '../../utils/captainLadder.js'
import { DEFAULT_LADDER_STEPS } from '../../utils/captainPoints.js'

const CAPTAIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ADMIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

beforeEach(() => {
  vi.mocked(query).mockReset()
  invalidateCaptainPointsSettingsCache()
})

describe('ladder helpers', () => {
  it('computes next step from current share', () => {
    expect(nextLadderStep(0.1, DEFAULT_LADDER_STEPS)).toEqual({ share: 0.125, points: 250 })
    expect(nextLadderStep(0.175, DEFAULT_LADDER_STEPS)).toEqual({ share: 0.2, points: 4000 })
    expect(nextLadderStep(0.3, DEFAULT_LADDER_STEPS)).toBeNull()
  })

  it('offsets ladder total back to the lower step threshold', () => {
    expect(offsetToTarget(2300, 700)).toBe(-1600)
  })

  it('ladder total is raw ledger plus offsets', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (String(sql).includes('FROM captain_points_settings')) return { rows: [] }
      if (String(sql).includes('FROM captain_points_ledger')) return { rows: [{ total: 2300 }] }
      if (String(sql).includes('FROM captain_ladder_offsets')) return { rows: [{ total: -1600 }] }
      return { rows: [] }
    })
    await expect(ladderTotal(CAPTAIN)).resolves.toBe(700)
  })

  it('treats December 2026 as practice', () => {
    expect(
      evaluateMonthOutcome({
        month: '2026-12',
        warningsStartMonth: '2027-01',
        monthScore: 10,
        safeLine: 100,
        relegationLine: 60,
        previousResults: [],
      })
    ).toBe('practice')
  })

  it('warns under 100, relegates under 60 or two low months, demotes after three', () => {
    expect(
      evaluateMonthOutcome({
        month: '2027-01',
        warningsStartMonth: '2027-01',
        monthScore: 80,
        safeLine: 100,
        relegationLine: 60,
        previousResults: [],
      })
    ).toBe('warning')

    expect(
      evaluateMonthOutcome({
        month: '2027-01',
        warningsStartMonth: '2027-01',
        monthScore: 50,
        safeLine: 100,
        relegationLine: 60,
        previousResults: [],
      })
    ).toBe('relegated')

    expect(
      evaluateMonthOutcome({
        month: '2027-02',
        warningsStartMonth: '2027-01',
        monthScore: 80,
        safeLine: 100,
        relegationLine: 60,
        previousResults: [{ month: '2027-01', monthScore: 80, outcome: 'warning' }],
      })
    ).toBe('relegated')

    expect(
      evaluateMonthOutcome({
        month: '2027-03',
        warningsStartMonth: '2027-01',
        monthScore: 80,
        safeLine: 100,
        relegationLine: 60,
        previousResults: [
          { month: '2027-01', monthScore: 80, outcome: 'warning' },
          { month: '2027-02', monthScore: 80, outcome: 'relegated' },
        ],
      })
    ).toBe('demoted')
  })

  it('blocks raises when a warning sits in the last two closed months', () => {
    expect(
      raiseBlockedByResults(
        [
          { month: '2027-01', outcome: 'warning' },
          { month: '2027-02', outcome: 'safe' },
        ],
        '2027-02'
      )
    ).toBe(true)
    expect(
      raiseBlockedByResults(
        [
          { month: '2027-01', outcome: 'warning' },
          { month: '2027-02', outcome: 'safe' },
          { month: '2027-03', outcome: 'safe' },
        ],
        '2027-03'
      )
    ).toBe(false)
  })
})

function stubLadderQueries(opts: {
  monthScore?: number
  rawTotal?: number
  rate?: number
  previous?: Array<{ month: string; month_score: number; outcome: string }>
  closeStatus?: string | null
  prevClosed?: boolean
}) {
  const updates: string[] = []
  vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
    const text = String(sql)
    if (text.includes('FROM captain_points_settings')) return { rows: [] }
    if (text.includes('FROM captain_month_closes WHERE month') && !text.includes('JOIN')) {
      const month = String(params?.[0] ?? '')
      if (opts.closeStatus && month === '2027-01') {
        return { rows: [{ status: opts.closeStatus }] }
      }
      if (opts.prevClosed && month === '2026-12') return { rows: [{ status: 'closed' }] }
      return { rows: [] }
    }
    if (text.includes("FROM captains WHERE status = 'active'")) {
      return { rows: [{ user_id: CAPTAIN, commission_rate: opts.rate ?? 0.175 }] }
    }
    if (text.includes('FROM captains c') && text.includes('JOIN users')) {
      return { rows: [{ user_id: CAPTAIN, name: 'Ada', share: opts.rate ?? 0.175, zone: 'West' }] }
    }
    if (text.includes('FROM captain_month_results WHERE month')) {
      return { rows: [{ captain_id: CAPTAIN, month_score: opts.monthScore ?? 80 }] }
    }
    if (text.includes('FROM captain_cotm_awards')) return { rows: [] }
    if (text.includes('saturday_attendance_bonus')) return { rows: [] }
    if (text.includes('FROM users') && text.includes('captain_id = $1')) return { rows: [{ n: 0 }] }
    if (text.includes('HAVING COUNT(*) >= 3')) return { rows: [{ n: 0 }] }
    if (text.includes('INSERT INTO captain_cotm_awards')) {
      return { rows: [{ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', captain_id: CAPTAIN, place: 1, points: 80 }] }
    }
    if (text.includes('FROM captain_points_ledger') && text.includes('AND month = $2') && text.includes('SUM(points)')) {
      return { rows: [{ total: opts.monthScore ?? 80 }] }
    }
    if (text.includes('FROM captain_points_ledger') && text.includes('month >= $2')) {
      return { rows: [{ total: opts.rawTotal ?? 2300 }] }
    }
    if (text.includes('FROM captain_ladder_offsets')) return { rows: [{ total: 0 }] }
    if (text.includes('FROM captain_month_results r') && text.includes("c.status = 'closed'")) {
      return { rows: opts.previous ?? [] }
    }
    if (text.includes('INSERT INTO captain_month_results') || text.includes('INSERT INTO captain_month_closes')) {
      return { rows: [] }
    }
    if (text.includes('INSERT INTO captain_ladder_offsets') || text.includes('UPDATE captains SET commission_rate')) {
      updates.push(text)
      return { rows: [] }
    }
    if (text.includes('UPDATE captain_raise_requests')) return { rows: [] }
    if (text.includes('FROM captain_raise_requests')) return { rows: [] }
    if (text.includes('INSERT INTO captain_raise_requests')) return { rows: [] }
    if (text.includes('FROM captain_month_closes WHERE month = $1') ) return { rows: [{ month: params?.[0], status: 'draft' }] }
    if (text.includes('FROM captain_month_results r') && text.includes('JOIN users')) return { rows: [] }
    return { rows: [] }
  })
  return updates
}

describe('draft and close', () => {
  it('drafts without changing captain rates', async () => {
    const updates = stubLadderQueries({ monthScore: 40, rawTotal: 2300, rate: 0.175 })
    await draftMonth('2026-12')
    expect(updates.some((sql) => sql.includes('UPDATE captains SET commission_rate'))).toBe(false)
  })

  it('closes December as practice without relegation', async () => {
    const updates = stubLadderQueries({ monthScore: 10, rawTotal: 100, rate: 0.1 })
    await closeMonth('2026-12', ADMIN)
    expect(updates.some((sql) => sql.includes('UPDATE captains SET commission_rate'))).toBe(false)
  })

  it('relegates in January when score is under 60 and writes an offset', async () => {
    const updates = stubLadderQueries({
      monthScore: 40,
      rawTotal: 2300,
      rate: 0.175,
      prevClosed: true,
    })
    await closeMonth('2027-01', ADMIN)
    expect(updates.some((sql) => sql.includes('INSERT INTO captain_ladder_offsets'))).toBe(true)
    expect(updates.some((sql) => sql.includes('UPDATE captains SET commission_rate'))).toBe(true)
  })

  it('is idempotent when the month is already closed', async () => {
    stubLadderQueries({ closeStatus: 'closed' })
    const result = await closeMonth('2027-01', ADMIN)
    expect(result.close?.status ?? 'closed').toBeTruthy()
    const inserts = vi.mocked(query).mock.calls.filter((c) => String(c[0]).includes('INSERT INTO captain_ladder_offsets'))
    expect(inserts).toHaveLength(0)
  })
})
