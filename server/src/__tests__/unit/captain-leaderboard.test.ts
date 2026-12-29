import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import { invalidateCaptainPointsSettingsCache } from '../../utils/captainPoints.js'
import {
  awardCotm,
  competitionRanks,
  filterSameShare,
  getCaptainLeaderboard,
  loadLeaderboard,
} from '../../utils/captainLeaderboard.js'

const ADMIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const D = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const AWARD_A = '11111111-1111-4111-8111-111111111111'
const AWARD_B = '22222222-2222-4222-8222-222222222222'
const AWARD_C = '33333333-3333-4333-8333-333333333333'

const captains = [
  { user_id: A, name: 'Ada', share: 0.1, zone: 'West' },
  { user_id: B, name: 'Ben', share: 0.125, zone: 'East' },
  { user_id: C, name: 'Cara', share: 0.1, zone: 'North' },
  { user_id: D, name: 'Dan', share: 0.1, zone: 'South' },
]

beforeEach(() => {
  vi.mocked(query).mockReset()
  invalidateCaptainPointsSettingsCache()
})

describe('competition ranking', () => {
  it('ties share a place and the next captain skips', () => {
    const ranked = competitionRanks([
      { captainId: A, name: 'Ada', score: 100 },
      { captainId: B, name: 'Ben', score: 100 },
      { captainId: C, name: 'Cara', score: 80 },
    ])
    expect(ranked.map((row) => [row.captainId, row.place])).toEqual([
      [A, 1],
      [B, 1],
      [C, 3],
    ])
  })
})

describe('same-share filter', () => {
  it('hides other levels from a captain', () => {
    const rows = captains.map((c) => ({ captainId: c.user_id, share: c.share }))
    expect(filterSameShare(rows, 0.1).map((row) => row.captainId)).toEqual([A, C, D])
  })
})

function stubBoard(opts: {
  closed?: boolean
  stored?: Record<string, number>
  live?: Record<string, number>
  season?: Record<string, number>
  awards?: Array<{ captain_id: string; place: number; points: number; captain_name?: string }>
}) {
  vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
    const text = String(sql)
    if (text.includes('FROM captain_points_settings')) return { rows: [] }
    if (text.includes('FROM captain_month_closes WHERE status')) {
      return { rows: opts.closed ? [{ month: '2027-01' }] : [] }
    }
    if (text.includes('SELECT status FROM captain_month_closes WHERE month')) {
      return { rows: opts.closed ? [{ status: 'closed' }] : [] }
    }
    if (text.includes('FROM captains c') && text.includes('JOIN users u')) return { rows: captains }
    if (text.includes('FROM captain_month_results WHERE month')) {
      return {
        rows: Object.entries(opts.stored ?? {}).map(([captain_id, month_score]) => ({ captain_id, month_score })),
      }
    }
    if (text.includes('FROM captains c') && text.includes('LEFT JOIN captain_points_ledger') && text.includes('l.month = $1')) {
      return {
        rows: captains.map((c) => ({ captain_id: c.user_id, month_score: opts.live?.[c.user_id] ?? 0 })),
      }
    }
    if (text.includes('FROM captains c') && text.includes('l.month >= $1')) {
      return {
        rows: captains.map((c) => ({ captain_id: c.user_id, season_total: opts.season?.[c.user_id] ?? 0 })),
      }
    }
    if (text.includes('FROM captain_cotm_awards')) return { rows: opts.awards ?? [] }
    if (text.includes('SELECT commission_rate::float AS share FROM captains')) {
      const id = String(params?.[0] ?? '')
      const row = captains.find((c) => c.user_id === id)
      return { rows: row ? [{ share: row.share }] : [] }
    }
    return { rows: [] }
  })
}

describe('leaderboard boards', () => {
  it('admin board includes every active captain', async () => {
    stubBoard({ live: { [A]: 40, [B]: 90, [C]: 20, [D]: 10 }, season: { [A]: 40, [B]: 90, [C]: 20, [D]: 10 } })
    const board = await loadLeaderboard('2026-12')
    expect(board.rows.map((row) => row.captainId)).toEqual([B, A, C, D])
    expect(board.rows[0].monthPlace).toBe(1)
  })

  it('captain board only lists the same share', async () => {
    stubBoard({ live: { [A]: 40, [B]: 90, [C]: 20, [D]: 10 }, season: { [A]: 40, [B]: 90, [C]: 20, [D]: 10 } })
    const board = await getCaptainLeaderboard(A, '2026-12')
    expect(board.monthBoard.map((row) => row.captainId)).toEqual([A, C, D])
    expect(board.monthBoard.some((row) => row.captainId === B)).toBe(false)
    expect(board.monthPlace).toBe(1)
  })

  it('closed-month board reads stored month_score, not the post-bonus live sum', async () => {
    stubBoard({
      closed: true,
      stored: { [A]: 10, [B]: 90, [C]: 20, [D]: 5 },
      live: { [A]: 90, [B]: 90, [C]: 20, [D]: 5 },
    })
    const board = await loadLeaderboard('2027-01')
    expect(board.rows.find((row) => row.captainId === A)?.monthScore).toBe(10)
    expect(board.rows.find((row) => row.captainId === A)?.monthPlace).toBe(3)
  })
})

function stubAwards(opts: {
  monthScores: Record<string, number>
  existing?: Array<{ id: string; captain_id: string; place: number; points: number; month_score: number }>
}) {
  const awards = [...(opts.existing ?? [])]
  const ledger: Array<Record<string, unknown>> = []
  vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
    const text = String(sql)
    if (text.includes('FROM captain_points_settings')) return { rows: [] }
    if (text.includes('FROM captains c') && text.includes('JOIN users u')) return { rows: captains }
    if (text.includes('FROM captain_month_results WHERE month')) {
      return {
        rows: Object.entries(opts.monthScores).map(([captain_id, month_score]) => ({ captain_id, month_score })),
      }
    }
    if (text.includes('SELECT * FROM captain_cotm_awards WHERE captain_id')) {
      const found = awards.find((row) => row.captain_id === params?.[0])
      return { rows: found ? [found] : [] }
    }
    if (text.includes('INSERT INTO captain_cotm_awards')) {
      const captainId = String(params?.[0])
      const existing = awards.find((row) => row.captain_id === captainId)
      if (existing) return { rows: [] }
      const ids: Record<string, string> = { [A]: AWARD_A, [B]: AWARD_B, [C]: AWARD_C, [D]: AWARD_A }
      const row = {
        id: ids[captainId] ?? AWARD_A,
        captain_id: captainId,
        month: params?.[1],
        place: params?.[2],
        month_score: params?.[3],
        points: params?.[4],
      }
      awards.push(row)
      return { rows: [row] }
    }
    if (text.includes('INSERT INTO captain_points_ledger')) {
      if (ledger.some((row) => row.source_id === params?.[6] && row.kind === params?.[2])) {
        const err = { code: '23505' }
        throw err
      }
      ledger.push({
        captain_id: params?.[0],
        points: params?.[1],
        kind: params?.[2],
        month: params?.[3],
        source_id: params?.[6],
      })
      return { rows: [{ id: AWARD_A, points: params?.[1], kind: params?.[2], month: params?.[3] }] }
    }
    return { rows: [] }
  })
  return { awards, ledger }
}

describe('awardCotm', () => {
  it('writes no CotM rows for December 2026', async () => {
    stubAwards({ monthScores: { [A]: 100, [B]: 90, [C]: 80, [D]: 70 } })
    await expect(awardCotm('2026-12', ADMIN)).resolves.toEqual([])
    expect(vi.mocked(query).mock.calls.some((c) => String(c[0]).includes('INSERT INTO captain_cotm_awards'))).toBe(false)
  })

  it('awards 80 / 50 / 30 from the pre-bonus month score', async () => {
    const store = stubAwards({ monthScores: { [A]: 120, [B]: 90, [C]: 80, [D]: 10 } })
    const awarded = await awardCotm('2027-01', ADMIN)
    expect(awarded.map((row) => [row.captain_id, row.place, row.points, row.month_score])).toEqual([
      [A, 1, 80, 120],
      [B, 2, 50, 90],
      [C, 3, 30, 80],
    ])
    expect(store.ledger.map((row) => row.points)).toEqual([80, 50, 30])
    expect(store.ledger.every((row) => row.kind === 'cotm_bonus' && row.month === '2027-01')).toBe(true)
  })

  it('gives both first-place captains 80 and the next captain third-place points', async () => {
    const store = stubAwards({ monthScores: { [A]: 100, [B]: 100, [C]: 70, [D]: 10 } })
    const awarded = await awardCotm('2027-01', ADMIN)
    const byCaptain = Object.fromEntries(awarded.map((row) => [row.captain_id, row]))
    expect(byCaptain[A].points).toBe(80)
    expect(byCaptain[B].points).toBe(80)
    expect(byCaptain[C].points).toBe(30)
    expect(byCaptain[C].place).toBe(3)
    expect(store.ledger).toHaveLength(3)
  })

  it('retrying award does not double the ledger', async () => {
    const store = stubAwards({
      monthScores: { [A]: 120, [B]: 90, [C]: 80, [D]: 10 },
      existing: [
        { id: AWARD_A, captain_id: A, place: 1, points: 80, month_score: 120 },
        { id: AWARD_B, captain_id: B, place: 2, points: 50, month_score: 90 },
        { id: AWARD_C, captain_id: C, place: 3, points: 30, month_score: 80 },
      ],
    })
    await awardCotm('2027-01', ADMIN)
    await awardCotm('2027-01', ADMIN)
    expect(store.ledger).toHaveLength(3)
    expect(store.awards).toHaveLength(3)
    const awardInserts = vi.mocked(query).mock.calls.filter((c) => String(c[0]).includes('INSERT INTO captain_cotm_awards'))
    expect(awardInserts).toHaveLength(0)
  })
})
