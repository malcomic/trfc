import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))
vi.mock('../../utils/emailService.js', () => ({
  sendEmail: vi.fn().mockResolvedValue(true),
}))

import { getClient, query } from '../../config/db.js'
import { captainSeatPrice } from '../../utils/eventPlannerCalc.js'
import {
  awardTicketTargetPoints,
  clawbackTicketTargetPoints,
  priceCaptainOwnSeat,
} from '../../utils/eventCaptainRewards.js'
import { effectiveCaptainSharePct, publishPlannerPrices } from '../../utils/eventPlanner.js'
import { approveSettlement, computeSettlement } from '../../utils/eventSettlement.js'
import { clearTicketRulesCache } from '../../utils/ticketRules.js'

beforeEach(() => {
  vi.clearAllMocks()
  clearTicketRulesCache()
})

describe('captain seat price', () => {
  it('charges the Fit Fest fund after 33, 67, and 100 percent off', () => {
    expect(captainSeatPrice(997, 200, 33)).toBe(868)
    expect(captainSeatPrice(997, 200, 67)).toBe(529)
    expect(captainSeatPrice(997, 200, 100)).toBe(200)
  })
})

describe('publish planner prices', () => {
  it('writes listed price as base plus fund for a saved paid planner', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM event_planner_settings')) {
        return {
          rows: [
            {
              reward_fund: 200,
              improvement_pct: 10,
              captain_share_pct: 20,
              paid_manager_pct: 20,
              community_manager_pct: 10,
              community_host_pct: 10,
              ticket_points_quarter: 4,
              ticket_points_half: 4,
              ticket_points_three_quarter: 6,
              ticket_points_target: 6,
              extra_ticket_points: 1,
              extra_ticket_cap: 10,
            },
          ],
        }
      }
      if (text.includes('FROM events WHERE id = $1')) {
        return {
          rows: [
            {
              id: 'ev-1',
              title: 'Fit Fest',
              event_date: new Date('2027-01-10T04:00:00Z'),
              capacity: 150,
              points_kind: 'fit_fest',
              is_community_run: false,
              cancelled_at: null,
              host_region_id: null,
            },
          ],
        }
      }
      if (text.includes('FROM event_ticket_types')) {
        return {
          rows: [{ id: 'early', name: 'Early bird', price: 997, base_price: 997, capacity: 30, sort_order: 0, is_active: true }],
        }
      }
      if (text.includes('FROM event_planners')) {
        return { rows: [{ event_id: 'ev-1', reward_fund: 200, captain_share_pct: 20, prices_published_at: null }] }
      }
      if (text.includes("payment_status = 'paid'") && text.includes('COUNT(*)')) {
        return { rows: [{ n: 0, tickets: 0, revenue: 0 }] }
      }
      return { rows: [] }
    }) as any)

    await publishPlannerPrices('ev-1', false, 'admin-1')
    const updates = vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('UPDATE event_ticket_types SET price'))
    expect(updates[0][1]).toEqual(['early', 'ev-1', 1197])
  })
})

describe('captain own seat pricing', () => {
  it('leaves the listed price when the buyer is not a captain', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    const priced = await priceCaptainOwnSeat({
      eventId: 'ev-1',
      userId: 'user-1',
      listedPrice: 1197,
      basePrice: 997,
      seatIndex: 0,
    })
    expect(priced).toEqual({ unitPrice: 1197, discountPct: null, rewardFund: null })
  })
})

describe('published settlement', () => {
  const EVENT_START = new Date('2026-10-03T04:00:00Z')

  function publishedDb(opts: { checklist?: boolean; settledPct?: number } = {}) {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM ticket_rules') || text.includes('FROM ticket_rule')) return { rows: [] }
      if (text.includes('FROM events WHERE id = $1')) {
        return {
          rows: [
            {
              id: 'ev-1',
              title: 'Community Run',
              cancelled_at: null,
              starts_at: EVENT_START,
              points_kind: 'common_run',
              is_community_run: true,
              host_region_id: 'zone-thika',
              event_date: EVENT_START,
            },
          ],
        }
      }
      if (text.includes('AS used_count')) return { rows: [{ used_count: 10, revenue: 10000 }] }
      if (text.includes('FROM event_costs WHERE event_id')) return { rows: [{ total: 3000 }] }
      if (text.includes('FROM event_other_revenues WHERE event_id')) return { rows: [{ total: 0 }] }
      if (text.includes('AS used_tickets') && text.includes('GROUP BY r.id')) {
        return { rows: [{ region_id: 'zone-thika', region_name: 'Thika', captain_count: 2, used_tickets: 10 }] }
      }
      if (text.includes('FROM event_planners p')) {
        return {
          rows: [
            {
              reward_fund: 200,
              captain_share_pct: 20,
              manager_pct: 10,
              host_pct: 10,
              prices_published_at: new Date(),
              points_kind: 'common_run',
              is_community_run: true,
              host_region_id: 'zone-thika',
              event_date: EVENT_START,
              venue_confirmed: opts.checklist ?? false,
              route_confirmed: opts.checklist ?? false,
              volunteers_organized: opts.checklist ?? false,
            },
          ],
        }
      }
      if (text.includes('FROM event_planner_settings')) {
        return {
          rows: [
            {
              reward_fund: 200,
              captain_share_pct: 20,
              paid_manager_pct: 20,
              community_manager_pct: 10,
              community_host_pct: 10,
              captain_share_raise_pct: 30,
              captain_share_raise_at: null,
            },
          ],
        }
      }
      if (text.includes('FROM event_settlements WHERE event_id')) {
        return { rows: opts.settledPct != null ? [{ pct: opts.settledPct }] : [] }
      }
      if (text.includes('FROM captains') && text.includes('ORDER BY is_lead')) {
        return {
          rows: [
            { user_id: 'cap-1', name: 'Jane', email: 'jane@example.com', phone: '2547', is_lead: true },
            { user_id: 'cap-2', name: 'Amina', email: 'amina@example.com', phone: '2547', is_lead: false },
          ],
        }
      }
      return { rows: [] }
    }) as any)

    const calls: [string, any[]][] = []
    vi.mocked(getClient).mockResolvedValue({
      query: vi.fn(async (sql: string, params: any[] = []) => {
        calls.push([sql, params])
        if (sql.includes('INSERT INTO event_settlements')) return { rows: [{ event_id: 'ev-1' }] }
        if (sql.includes('INSERT INTO event_settlement_lines')) return { rows: [{ id: 'line-1' }] }
        if (sql.includes('INSERT INTO event_settlement_host_lines')) return { rows: [{ id: 'host-1' }] }
        return { rows: [] }
      }),
      release: vi.fn(),
    } as any)
    return { calls }
  }

  it('sets the reward fund aside, records the manager share, and withholds host pay until the checklist is done', async () => {
    publishedDb({ checklist: false })
    const breakdown = await computeSettlement('ev-1')
    // 10,000 − 3,000 costs − 2,000 fund = 5,000 gross; captains 1,000; remainder 4,000; manager 400; host 400 withheld.
    expect(breakdown).toMatchObject({
      publishedPlanner: true,
      costs: 3000,
      rewardFundTotal: 2000,
      grossProfit: 5000,
      captainPool: 1000,
      managerShare: 400,
      hostShare: 400,
      hostSharePaid: 0,
      hostWithheld: true,
      trfcKeeps: 3600,
    })
  })

  it('pays the host share after the checklist is complete and does not create a manager commission', async () => {
    const { calls } = publishedDb({ checklist: true })
    await approveSettlement('ev-1', 'admin-1')
    expect(calls.some(([sql]) => sql.includes("'event_host'"))).toBe(true)
    expect(calls.filter(([sql]) => sql.includes('INSERT INTO captain_commissions')).map(([sql]) => sql).join(' ')).not.toContain(
      'manager'
    )
    const hostInsert = calls.find(([sql]) => sql.includes('INSERT INTO event_settlement_host_lines'))
    expect(hostInsert?.[1]).toEqual(['ev-1', 'zone-thika', 400])
  })
})

describe('ticket-target points', () => {
  it('awards reached levels and extra tickets up to the monthly cap, then claws back after a cancel', async () => {
    const inserts: Array<{ kind: string; points: number }> = []
    let sales = 4
    vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
      const text = String(sql)
      if (text.includes('per_head_costs')) {
        return {
          rows: [
            {
              id: 'ev-1',
              title: 'Fit Fest',
              event_date: new Date('2027-01-10T04:00:00Z'),
              points_kind: 'fit_fest',
              is_community_run: false,
              prices_published_at: new Date(),
              closed_at: new Date(),
              reward_fund: 200,
              points_quarter: 4,
              points_half: 4,
              points_three_quarter: 6,
              points_target: 6,
              extra_ticket_points: 1,
              per_head_costs: 600,
            },
          ],
        }
      }
      if (text.includes('c.user_id AS captain_id') && text.includes('GROUP BY')) {
        return { rows: [{ captain_id: 'cap-1', tickets: sales }] }
      }
      if (text.includes('md5(')) return { rows: [{ id: '11111111-1111-4111-8111-111111111111' }] }
      if (text.includes('extra_ticket_cap')) return { rows: [{ extra_ticket_cap: 10 }] }
      if (text.includes("kind IN ('ticket_target_extra'")) return { rows: [{ n: 0 }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        inserts.push({ kind: params[2], points: params[1] })
        return { rows: [{ id: 'led-1', points: params[1], kind: params[2], month: params[3] }] }
      }
      if (text.includes('SELECT COUNT(*)::int AS tickets')) return { rows: [{ tickets: sales }] }
      if (text.includes('SELECT DISTINCT captain_id')) return { rows: [{ captain_id: 'cap-1' }] }
      if (text.includes('COALESCE(SUM(points), 0)')) {
        const kind = params[1]
        const awarded = inserts.filter((row) => row.kind === kind).reduce((sum, row) => sum + row.points, 0)
        return { rows: [{ n: awarded }] }
      }
      return { rows: [] }
    }) as any)

    await awardTicketTargetPoints('ev-1')
    expect(inserts.map((row) => row.kind)).toEqual([
      'ticket_target_quarter',
      'ticket_target_half',
      'ticket_target_three_quarter',
      'ticket_target',
      'ticket_target_extra',
    ])
    expect(inserts.find((row) => row.kind === 'ticket_target_extra')?.points).toBe(1)

    sales = 1
    await clawbackTicketTargetPoints('ev-1')
    expect(inserts.some((row) => row.kind === 'ticket_target_h_back' && row.points === -4)).toBe(true)
    expect(inserts.some((row) => row.kind === 'ticket_target_x_back')).toBe(true)
  })
})

describe('captain share raise', () => {
  it('uses 30 percent on or after the raise date and leaves earlier events at the stored share', () => {
    const settings = { captainShareRaisePct: 30, captainShareRaiseAt: '2027-01-01' }
    expect(effectiveCaptainSharePct('2026-12-31T10:00:00Z', 20, settings)).toBe(20)
    expect(effectiveCaptainSharePct('2027-01-01T10:00:00Z', 20, settings)).toBe(30)
    expect(effectiveCaptainSharePct('2027-01-02T10:00:00Z', 20, settings, true)).toBe(20)
  })
})
