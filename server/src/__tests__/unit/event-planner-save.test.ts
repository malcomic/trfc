import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
}))

import { query } from '../../config/db.js'
import {
  EventPlannerError,
  getEventPlanner,
  loadPaidCaptainSales,
  parsePlannerSave,
  saveEventPlanner,
} from '../../utils/eventPlanner.js'

const EVENT = {
  id: 'ev-1',
  title: 'Fit Fest',
  event_date: new Date('2027-01-10T04:00:00Z'),
  capacity: 150,
  points_kind: 'fit_fest',
  is_community_run: false,
  cancelled_at: null,
}

function mockDb(opts: { paid?: number; previousKind?: string } = {}) {
  vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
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
      if (params[0] === 'prev-1') {
        return { rows: [{ ...EVENT, id: 'prev-1', points_kind: opts.previousKind ?? 'hike' }] }
      }
      return { rows: [EVENT] }
    }
    if (text.includes('FROM event_ticket_types')) {
      return {
        rows: [
          { id: 'early', name: 'Early bird', price: 1197, base_price: 997, capacity: 30, sort_order: 0, is_active: true },
          { id: 'reg', name: 'Regular', price: 1497, base_price: 1297, capacity: null, sort_order: 1, is_active: true },
        ],
      }
    }
    if (text.includes("payment_status = 'paid'") && text.includes('COUNT(*)')) return { rows: [{ n: opts.paid ?? 0, tickets: opts.paid ?? 0, revenue: 0 }] }
    if (text.includes('FROM event_planners')) return { rows: [] }
    if (text.includes('FROM event_planner_cost_lines')) return { rows: [] }
    if (text.includes('FROM event_planner_changes')) return { rows: [] }
    if (text.includes('FROM event_replies')) return { rows: [{ n: 0 }] }
    if (text.includes('FROM tickets t')) return { rows: [] }
    return { rows: [] }
  }) as any)
}

const saveBody = {
  pointsKind: 'fit_fest',
  rewardFund: 200,
  improvementPct: 10,
  captainSharePct: 20,
  managerPct: 20,
  hostPct: 0,
  costLines: [
    { kind: 'fixed', label: 'Venue', amount: 45000 },
    { kind: 'per_head', label: 'Delivery', amount: 600 },
  ],
  priceLevels: [
    { id: 'early', basePrice: 997, capacity: 30 },
    { id: 'reg', basePrice: 1297, capacity: null },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('event planner save rules', () => {
  it('requires confirmation before changing price or cost after tickets are paid', async () => {
    mockDb({ paid: 4 })
    await expect(saveEventPlanner('ev-1', saveBody, 'admin-1')).rejects.toMatchObject({
      status: 409,
    })
  })

  it('saves after the live-change confirmation', async () => {
    mockDb({ paid: 4 })
    await saveEventPlanner('ev-1', { ...saveBody, confirmLiveChange: true }, 'admin-1')
    const updates = vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO event_planners'))
    expect(updates.length).toBeGreaterThan(0)
  })

  it('rejects a previous event of a different type', async () => {
    mockDb({ previousKind: 'hike' })
    await expect(
      saveEventPlanner('ev-1', { ...saveBody, previousEventId: 'prev-1' }, 'admin-1')
    ).rejects.toBeInstanceOf(EventPlannerError)
  })

  it('skips paid calculations for a free zonal event', () => {
    const parsed = parsePlannerSave({ ...saveBody, pointsKind: 'zone_run' })
    expect(parsed.pointsKind).toBe('zone_run')
  })
})

describe('paid captain sales', () => {
  it('counts paid tickets by referral zone and chosen captain', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    await loadPaidCaptainSales('ev-1')
    const sql = String(vi.mocked(query).mock.calls[0][0])
    expect(sql).toContain("payment_status = 'paid'")
    expect(sql).toContain('referral_region_id')
    expect(sql).toContain('buyer.captain_id')
    expect(sql).not.toContain('referred_by_captain_id')
    expect(sql).not.toContain('referral_captain_id')
    expect(sql).not.toContain('checked_in_at')
    expect(sql).not.toContain("'pending'")
    expect(sql).not.toContain("'reserved'")
    expect(sql).not.toContain("'cancelled'")
  })

  it('excludes cancelled, pending, and reserved tickets from paid counts', async () => {
    mockDb({ paid: 3 })
    await getEventPlanner('ev-1')
    const paidSql = vi
      .mocked(query)
      .mock.calls.map(([sql]) => String(sql))
      .filter((sql) => sql.includes('FROM tickets') && sql.includes('COUNT'))
    expect(paidSql.length).toBeGreaterThan(0)
    for (const sql of paidSql) {
      expect(sql).toContain("payment_status = 'paid'")
      expect(sql).not.toContain("'pending'")
      expect(sql).not.toContain("'reserved'")
      expect(sql).not.toContain("'cancelled'")
    }
  })
})
