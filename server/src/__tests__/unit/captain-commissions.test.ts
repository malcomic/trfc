import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

import { query, getClient } from '../../config/db.js'
import {
  backfillProgramCommissions,
  isCommissionSourceType,
  recordCaptainCommission,
  recordCaptainCommissionsForCheckout,
  resolveReferredCustomer,
  reverseCaptainCommission,
} from '../../utils/captainCommissions.js'
import { applyReferral, assignChosenCaptain, findActiveZoneByCode, normalizeReferralCode } from '../../utils/referrals.js'
import { createPayout, removeCaptain, updateCaptain } from '../../controllers/captainsController.js'

type Handler = (sql: string, params: any[]) => { rows: any[]; rowCount?: number } | undefined

function routeQueries(handler: Handler) {
  vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
    return handler(sql, params) ?? { rows: [], rowCount: 0 }
  }) as any)
}

const sqlCalls = () => vi.mocked(query).mock.calls.map(([sql]) => String(sql))
const insertCall = () => vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO captain_commissions'))

const ORDER_ID = '11111111-1111-4111-8111-111111111111'
const CUSTOMER_ID = '22222222-2222-4222-8222-222222222222'

describe('resolveReferredCustomer', () => {
  beforeEach(() => vi.clearAllMocks())

  it('uses the account user when the purchase has a user_id', async () => {
    const result = await resolveReferredCustomer({ user_id: CUSTOMER_ID, email: 'x@y.com', phone: '0712345678' })
    expect(result).toEqual({ userId: CUSTOMER_ID, method: 'account' })
    expect(query).not.toHaveBeenCalled()
  })

  it('matches guests by email (case-insensitive) before phone', async () => {
    routeQueries((sql, params) => {
      if (sql.includes('LOWER(email)')) {
        expect(params[0]).toBe('jane@example.com')
        return { rows: [{ id: CUSTOMER_ID }] }
      }
      return undefined
    })
    const result = await resolveReferredCustomer({ user_id: null, email: ' Jane@Example.com ', phone: '0712345678' })
    expect(result).toEqual({ userId: CUSTOMER_ID, method: 'email' })
    expect(sqlCalls().some((s) => s.includes('phone_normalized'))).toBe(false)
  })

  it('falls back to a normalized phone match when exactly one user has that phone', async () => {
    routeQueries((sql, params) => {
      if (sql.includes('phone_normalized')) {
        expect(params[0]).toBe('254712345678')
        return { rows: [{ id: CUSTOMER_ID }] }
      }
      return undefined
    })
    const result = await resolveReferredCustomer({ user_id: null, email: 'nobody@example.com', phone: '0712 345 678' })
    expect(result).toEqual({ userId: CUSTOMER_ID, method: 'phone' })
  })

  it('does not match when several users share the phone number', async () => {
    routeQueries((sql) => (sql.includes('phone_normalized') ? { rows: [{ id: 'a' }, { id: 'b' }] } : undefined))
    const result = await resolveReferredCustomer({ user_id: null, email: null, phone: '0712345678' })
    expect(result).toBeNull()
  })
})

describe('recordCaptainCommission', () => {
  beforeEach(() => vi.clearAllMocks())

  it('records a commission on the order subtotal (excluding shipping)', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM orders o')) {
        expect(sql).toContain('SUM(oi.quantity * oi.unit_price)')
        expect(sql).not.toContain('total_amount')
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: '2500.00' }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c1' }] }
      return undefined
    })

    const created = await recordCaptainCommission('order', ORDER_ID)

    expect(created).toBe(true)
    const [sql, params] = insertCall()!
    expect(params).toEqual([CUSTOMER_ID, 'order', 'account', 2500, ORDER_ID])
    expect(String(sql)).toContain('ROUND($4::numeric * c.commission_rate, 2)')
    expect(String(sql)).toContain('(captain_id, region_id, referred_user_id,')
  })

  it("credits the buyer's chosen captain alone, at that captain's personal rate", async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM orders o')) return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 100 }] }
      return undefined
    })

    await recordCaptainCommission('order', ORDER_ID)

    const sql = String(insertCall()![0])
    expect(sql).toContain('SELECT c.user_id, c.region_id, u.id')
    expect(sql).toContain('JOIN captains c ON c.user_id = u.captain_id')
    expect(sql).toContain('JOIN regions r ON r.id = c.region_id')
    expect(sql).toContain('JOIN orders s ON s.id = $5')
    expect(sql).not.toContain('referred_by_region_id')
  })

  it('pays nobody when the buyer has no chosen captain: the captain join yields no row', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM orders o')) return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 100 }] }
      if (sql.includes('INSERT INTO captain_commissions')) {
        expect(sql).toMatch(/\bJOIN captains c ON c\.user_id = u\.captain_id/)
        expect(sql).not.toMatch(/LEFT JOIN captains/)
        return { rows: [] }
      }
      return undefined
    })
    expect(await recordCaptainCommission('order', ORDER_ID)).toBe(false)
  })

  it('skips suspended captains, inactive zones, self-purchases and purchases from before the captain was chosen', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM orders o')) return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 100 }] }
      return undefined
    })

    await recordCaptainCommission('order', ORDER_ID)

    const sql = String(insertCall()![0])
    expect(sql).toContain("c.status = 'active'")
    expect(sql).toContain('r.is_active = true')
    expect(sql).toContain('c.user_id <> u.id')
    expect(sql).toContain('s.created_at >= COALESCE(u.captain_chosen_at')
  })

  it('is idempotent: a second call hits ON CONFLICT DO NOTHING and reports no new commission', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM orders o')) return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 100 }] }
      if (sql.includes('INSERT INTO captain_commissions')) {
        expect(sql).toContain('ON CONFLICT (source_type, source_id) DO NOTHING')
        return { rows: [] }
      }
      return undefined
    })
    expect(await recordCaptainCommission('order', ORDER_ID)).toBe(false)
  })

  it('reinstates a reversed commission only when asked to', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM orders o')) return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 100 }] }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c1' }] }
      return undefined
    })
    await recordCaptainCommission('order', ORDER_ID, { reinstate: true })
    const sql = String(insertCall()![0])
    expect(sql).toContain('DO UPDATE')
    expect(sql).toContain("WHERE captain_commissions.status = 'reversed'")
  })

  it("gives a reinstated commission to the buyer's current captain", async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM orders o')) return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 100 }] }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c1' }] }
      return undefined
    })
    await recordCaptainCommission('order', ORDER_ID, { reinstate: true })
    const sql = String(insertCall()![0])
    expect(sql).toContain('captain_id = EXCLUDED.captain_id')
    expect(sql).toContain('region_id = EXCLUDED.region_id')
    expect(sql).toContain('amount = EXCLUDED.amount')
  })

  it('uses the medal option price and the equipment total cost as the base', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM medal_purchases p')) {
        expect(sql).toContain('mo.price AS base_amount')
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: '1500' }] }
      }
      if (sql.includes('FROM equipment_hire h')) {
        expect(sql).toContain('h.total_cost')
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: '3500' }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c' }] }
      return undefined
    })

    await recordCaptainCommission('medal', ORDER_ID)
    await recordCaptainCommission('equipment_hire', ORDER_ID)

    const inserts = vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO captain_commissions'))
    expect(inserts[0][1]).toEqual([CUSTOMER_ID, 'medal', 'account', 1500, ORDER_ID])
    expect(inserts[1][1]).toEqual([CUSTOMER_ID, 'equipment_hire', 'account', 3500, ORDER_ID])
  })

  it('never treats tickets or event shares as a shop commission source', () => {
    expect(isCommissionSourceType('event_share')).toBe(false)
    expect(isCommissionSourceType('ticket')).toBe(false)
    expect(isCommissionSourceType('order')).toBe(true)
    expect(isCommissionSourceType('program')).toBe(true)
    expect(isCommissionSourceType('membership')).toBe(true)
  })

  it('uses a fixed 10% rate for paid programs and keeps the captain_chosen_at gate', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM signups s')) {
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 497 }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c1' }] }
      return undefined
    })

    expect(await recordCaptainCommission('program', ORDER_ID)).toBe(true)
    const [sql, params] = insertCall()!
    expect(params).toEqual([CUSTOMER_ID, 'program', 'account', 497, ORDER_ID, 0.1])
    expect(String(sql)).toContain('ROUND($4::numeric * $6::numeric, 2)')
    expect(String(sql)).toContain('s.created_at >= COALESCE(u.captain_chosen_at')
    expect(String(sql)).toContain('JOIN signups s ON s.id = $5')
  })

  it('uses a fixed 10% rate for paid memberships', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM memberships m')) {
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 1997 }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c1' }] }
      return undefined
    })

    expect(await recordCaptainCommission('membership', ORDER_ID)).toBe(true)
    const [sql, params] = insertCall()!
    expect(params).toEqual([CUSTOMER_ID, 'membership', 'account', 1997, ORDER_ID, 0.1])
    expect(String(sql)).toContain('COALESCE(s.paid_at, s.created_at) >= COALESCE(u.captain_chosen_at')
  })

  it('can ignore captain_chosen_at when backfilling past program purchases', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM signups s')) {
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 497 }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c1' }] }
      return undefined
    })

    await recordCaptainCommission('program', ORDER_ID, { ignoreCaptainChosenAt: true })
    const sql = String(insertCall()![0])
    expect(sql).not.toContain('captain_chosen_at')
    expect(sql).toContain('AND (TRUE)')
  })

  it('skips unpaid purchases, zero-value purchases and unmatched guests', async () => {
    routeQueries(() => undefined)
    expect(await recordCaptainCommission('order', ORDER_ID)).toBe(false)

    routeQueries((sql) => (sql.includes('FROM orders o') ? { rows: [{ user_id: CUSTOMER_ID, base_amount: 0 }] } : undefined))
    expect(await recordCaptainCommission('order', ORDER_ID)).toBe(false)

    routeQueries((sql) =>
      sql.includes('FROM orders o') ? { rows: [{ user_id: null, email: 'g@x.com', phone: null, base_amount: 100 }] } : undefined
    )
    expect(await recordCaptainCommission('order', ORDER_ID)).toBe(false)

    expect(insertCall()).toBeUndefined()
  })

  it('never throws, so payment confirmation cannot be broken by a commission error', async () => {
    vi.mocked(query).mockRejectedValue(new Error('db down'))
    await expect(recordCaptainCommission('order', ORDER_ID)).resolves.toBe(false)
    await expect(recordCaptainCommissionsForCheckout('ws_CO_123')).resolves.toBe(0)
  })
})

describe('recordCaptainCommissionsForCheckout', () => {
  beforeEach(() => vi.clearAllMocks())

  it('records commissions for paid orders, medals and hires on the checkout, but not tickets', async () => {
    routeQueries((sql) => {
      if (sql.includes('SELECT id FROM orders')) return { rows: [{ id: 'o1' }] }
      if (sql.includes('SELECT id FROM medal_purchases')) return { rows: [{ id: 'm1' }, { id: 'm2' }] }
      if (sql.includes('SELECT id FROM equipment_hire')) return { rows: [] }
      if (sql.includes('SELECT id FROM signups')) return { rows: [] }
      if (sql.includes('SELECT id FROM memberships')) return { rows: [] }
      if (sql.includes('FROM orders o') || sql.includes('FROM medal_purchases p')) {
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 100 }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c' }] }
      return undefined
    })

    expect(await recordCaptainCommissionsForCheckout('ws_CO_1')).toBe(3)
    expect(sqlCalls().some((sql) => sql.includes('FROM tickets'))).toBe(false)
  })

  it('also records program and membership commissions on the same checkout', async () => {
    routeQueries((sql) => {
      if (sql.includes('SELECT id FROM orders')) return { rows: [] }
      if (sql.includes('SELECT id FROM medal_purchases')) return { rows: [] }
      if (sql.includes('SELECT id FROM equipment_hire')) return { rows: [] }
      if (sql.includes('SELECT id FROM signups')) return { rows: [{ id: 's1' }] }
      if (sql.includes('SELECT id FROM memberships')) return { rows: [{ id: 'mem1' }] }
      if (sql.includes('FROM signups s')) {
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 497 }] }
      }
      if (sql.includes('FROM memberships m')) {
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 1997 }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) return { rows: [{ id: 'c' }] }
      return undefined
    })

    expect(await recordCaptainCommissionsForCheckout('ws_CO_1')).toBe(2)
  })
})

describe('backfillProgramCommissions', () => {
  beforeEach(() => vi.clearAllMocks())

  it('records missing program commissions with ignoreCaptainChosenAt', async () => {
    routeQueries((sql) => {
      if (sql.includes("source_type = 'program'") && sql.includes('LEFT JOIN captain_commissions')) {
        return { rows: [{ id: ORDER_ID }] }
      }
      if (sql.includes('FROM signups s') && sql.includes('base_amount')) {
        return { rows: [{ user_id: CUSTOMER_ID, email: null, phone: null, base_amount: 497 }] }
      }
      if (sql.includes('INSERT INTO captain_commissions')) {
        expect(sql).toContain('AND (TRUE)')
        expect(sql).not.toContain('captain_chosen_at')
        return { rows: [{ id: 'c1' }] }
      }
      return undefined
    })

    expect(await backfillProgramCommissions()).toBe(1)
  })
})

describe('reverseCaptainCommission', () => {
  beforeEach(() => vi.clearAllMocks())

  it('cannot reverse a commission that has already been paid out', async () => {
    routeQueries((sql) => {
      expect(sql).toContain("status IN ('pending', 'approved')")
      return { rows: [] }
    })
    expect(await reverseCaptainCommission('order', ORDER_ID)).toBe(false)
  })
})

describe('referrals', () => {
  beforeEach(() => vi.clearAllMocks())

  it('normalizes codes and rejects junk', () => {
    expect(normalizeReferralCode(' nrb-jane24 ')).toBe('NRB-JANE24')
    expect(normalizeReferralCode('x')).toBeNull()
    expect(normalizeReferralCode("'; DROP TABLE users;--")).toBeNull()
    expect(normalizeReferralCode(42)).toBeNull()
  })

  it('resolves a zone code first and falls back to a personal captain code', async () => {
    routeQueries((sql, params) => {
      expect(sql).toContain('r.is_active = true')
      expect(sql).toContain('r.referral_code = $1')
      expect(sql).toContain('SELECT c.region_id FROM captains c WHERE c.referral_code = $1')
      expect(sql).toContain('ORDER BY (r.referral_code = $1) DESC')
      expect(sql).toContain('cap.user_id AS captain_id')
      expect(params).toEqual(['NRB-JANE24'])
      return {
        rows: [
          {
            region_id: 'zone-nrb',
            region_name: 'Nairobi',
            region_code: 'NRB',
            referral_code: 'NRB',
            captain_id: '66666666-6666-4666-8666-666666666666',
            captain_name: 'Jane Wanjiku',
          },
        ],
      }
    })
    expect(await findActiveZoneByCode(' nrb-jane24 ')).toEqual({
      region_id: 'zone-nrb',
      region_name: 'Nairobi',
      region_code: 'NRB',
      referral_code: 'NRB',
    })
  })

  it('ties the user to the zone only when they have no referring zone yet, and a zone code never sets a captain', async () => {
    const zone = {
      region_id: 'zone-nrb',
      region_name: 'Nairobi',
      region_code: 'NRB',
      referral_code: 'NRB',
      captain_id: null,
      captain_name: null,
    }
    routeQueries((sql, params) => {
      if (sql.includes('FROM regions r')) return { rows: [zone] }
      if (sql.includes('SET referred_by_region_id = $2')) {
        expect(sql).toContain('u.referred_by_region_id IS NULL')
        expect(sql).toContain('c.user_id = u.id AND c.region_id = $2')
        expect(sql).not.toContain('SET captain_id')
        expect(params).toEqual([CUSTOMER_ID, 'zone-nrb'])
        return { rows: [{ id: CUSTOMER_ID }] }
      }
      // Member-referral attach and other side queries
      return { rows: [] }
    })
    expect(await applyReferral(CUSTOMER_ID, 'nrb')).toEqual(zone)
    expect(sqlCalls().some((sql) => sql.includes('SET captain_id'))).toBe(false)
  })

  it('a personal captain code joins the zone and chooses that captain', async () => {
    const CAPTAIN = '66666666-6666-4666-8666-666666666666'
    const referral = {
      region_id: 'zone-nrb',
      region_name: 'Nairobi',
      region_code: 'NRB',
      referral_code: 'NRB',
      captain_id: CAPTAIN,
      captain_name: 'Jane',
    }
    routeQueries((sql, params) => {
      if (sql.includes('FROM regions r')) return { rows: [referral] }
      if (sql.includes('SET referred_by_region_id')) {
        expect(params).toEqual([CUSTOMER_ID, 'zone-nrb'])
        return { rows: [{ id: CUSTOMER_ID }] }
      }
      if (sql.includes('SET captain_id')) {
        expect(params).toEqual([CUSTOMER_ID, CAPTAIN, 'zone-nrb'])
        return { rows: [{ id: CUSTOMER_ID }] }
      }
      return undefined
    })
    expect(await applyReferral(CUSTOMER_ID, 'NRB-JANE24')).toEqual(referral)
    expect(sqlCalls().some((sql) => sql.includes('SET captain_id'))).toBe(true)
  })

  it('does nothing for an unknown or inactive zone code', async () => {
    routeQueries(() => ({ rows: [] }))
    expect(await applyReferral(CUSTOMER_ID, 'GONE-ZONE')).toBeNull()
    expect(sqlCalls().some((sql) => sql.includes('UPDATE users'))).toBe(false)
  })

  it('ignores invalid codes without touching the database', async () => {
    expect(await applyReferral(CUSTOMER_ID, '!!')).toBeNull()
    expect(query).not.toHaveBeenCalled()
  })

  it('limits a chosen captain to the referring zone when one is given', async () => {
    const CAPTAIN = '66666666-6666-4666-8666-666666666666'
    routeQueries((sql, params) => {
      expect(sql).toContain('$3::uuid IS NULL OR c.region_id = $3::uuid')
      expect(params).toEqual([CUSTOMER_ID, CAPTAIN, 'zone-nrb'])
      return { rows: [] }
    })
    expect(await assignChosenCaptain(CUSTOMER_ID, CAPTAIN, 'zone-nrb')).toBe(false)
  })
})

describe('createPayout', () => {
  const REGION_ID = '33333333-3333-4333-8333-333333333333'
  const LEAD_ID = '77777777-7777-4777-8777-777777777777'
  const C1 = '44444444-4444-4444-8444-444444444444'
  const C2 = '55555555-5555-4555-8555-555555555555'

  function mockClient(handler: Handler) {
    const client = {
      query: vi.fn(async (sql: string, params: any[] = []) => handler(sql, params) ?? { rows: [] }),
      release: vi.fn(),
    }
    vi.mocked(getClient).mockResolvedValue(client as any)
    return client
  }

  const OTHER_ID = '66666666-6666-4666-8666-666666666666'
  const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
  const zoneCaptains = (sql: string) =>
    sql.includes('ORDER BY is_lead DESC')
      ? {
          rows: [
            { user_id: LEAD_ID, name: 'Jane', email: null, phone: '254700000001', is_lead: true },
            { user_id: OTHER_ID, name: 'Amina', email: null, phone: '254700000002', is_lead: false },
          ],
        }
      : undefined
  const bothSplits = [
    { captainId: LEAD_ID, mpesaReceipt: 'qab123' },
    { captainId: OTHER_ID, mpesaReceipt: 'qab456' },
  ]
  const body = (overrides: Record<string, unknown> = {}) => ({
    body: { regionId: REGION_ID, commissionIds: [C1, C2], splits: bothSplits, ...overrides },
    user: { id: 'admin' },
  })
  const inserted = (client: ReturnType<typeof mockClient>, table: string) =>
    client.query.mock.calls.filter(([sql]) => String(sql).includes(`INSERT INTO ${table}`))

  beforeEach(() => vi.clearAllMocks())

  it('refuses a payout when the zone has no active captains', async () => {
    const client = mockClient(() => undefined)
    const res = makeRes()

    await createPayout(body() as any, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(inserted(client, 'captain_payouts')).toHaveLength(0)
    expect(client.query).toHaveBeenCalledWith('ROLLBACK')
    expect(client.release).toHaveBeenCalled()
  })

  it('refuses when the receipts do not match the captains who are owed money', async () => {
    const client = mockClient((sql) => {
      if (sql.includes('FROM captain_commissions')) {
        return {
          rows: [
            { id: C1, amount: '100.50', source_type: 'order', event_id: null },
            { id: C2, amount: '50.50', source_type: 'order', event_id: null },
          ],
        }
      }
      return zoneCaptains(sql)
    })
    const res = makeRes()

    await createPayout(body({ splits: [bothSplits[0]] }) as any, res)

    expect(res.status).toHaveBeenCalledWith(409)
    expect(inserted(client, 'captain_payouts')).toHaveLength(0)
    expect(client.query).toHaveBeenCalledWith('ROLLBACK')
  })

  it('rejects commissions that are not approved or belong to another zone', async () => {
    const client = mockClient((sql, params) => {
      if (sql.includes('FROM captain_commissions') && sql.includes('FOR UPDATE')) {
        expect(sql).toContain('region_id = $2')
        expect(sql).toContain('captain_id IS NULL')
        expect(params[1]).toBe(REGION_ID)
        return { rows: [{ id: C1, amount: '100' }] }
      }
      return zoneCaptains(sql)
    })
    const res = makeRes()

    await createPayout(body() as any, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(client.query).toHaveBeenCalledWith('ROLLBACK')
    expect(inserted(client, 'captain_payouts')).toHaveLength(0)
    expect(client.release).toHaveBeenCalled()
  })

  it('records a legacy zone payout with an equal split and marks the commissions paid', async () => {
    const client = mockClient((sql) => {
      if (sql.includes('FROM captain_commissions')) {
        expect(sql).toContain("status = 'approved'")
        return {
          rows: [
            { id: C1, amount: '100.50', source_type: 'order', event_id: null },
            { id: C2, amount: '50.50', source_type: 'order', event_id: null },
          ],
        }
      }
      if (sql.includes('INSERT INTO captain_payouts')) return { rows: [{ id: 'p1', amount: 151 }] }
      return zoneCaptains(sql)
    })
    const res = makeRes()

    await createPayout(body({ note: ' Oct ' }) as any, res)

    expect(inserted(client, 'captain_payouts')[0][1]).toEqual([REGION_ID, 151, 'Oct', 'admin'])
    // Legacy zone money: 151 split equally, leftover shilling to the lead.
    expect(inserted(client, 'captain_payout_splits').map(([, p]) => p)).toEqual([
      ['p1', LEAD_ID, 76, '254700000001', 'QAB123'],
      ['p1', OTHER_ID, 75, '254700000002', 'QAB456'],
    ])
    expect(client.query.mock.calls.some(([sql]) => String(sql).includes("SET status = 'paid'"))).toBe(true)
    expect(client.query).toHaveBeenCalledWith('COMMIT')
    expect(res.status).toHaveBeenCalledWith(201)
  })

  it('splits an event_share payout by each captain’s members’ used tickets', async () => {
    const EVENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    const client = mockClient((sql) => {
      if (sql.includes('FROM captain_commissions')) {
        return {
          rows: [{ id: C1, amount: '300', source_type: 'event_share', event_id: EVENT_ID }],
        }
      }
      if (sql.includes('AS tickets') || sql.includes('GROUP BY 1')) {
        return {
          rows: [
            { captain_id: LEAD_ID, tickets: 2 },
            { captain_id: OTHER_ID, tickets: 1 },
          ],
        }
      }
      if (sql.includes('INSERT INTO captain_payouts')) return { rows: [{ id: 'p1', amount: 300 }] }
      return zoneCaptains(sql)
    })
    const res = makeRes()

    await createPayout(body({ commissionIds: [C1], note: null }) as any, res)

    expect(inserted(client, 'captain_payout_splits').map(([, p]) => p)).toEqual([
      ['p1', LEAD_ID, 200, '254700000001', 'QAB123'],
      ['p1', OTHER_ID, 100, '254700000002', 'QAB456'],
    ])
    expect(res.status).toHaveBeenCalledWith(201)
  })

  it('only requires receipts for captains who are owed money after weighting', async () => {
    const EVENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    const client = mockClient((sql) => {
      if (sql.includes('FROM captain_commissions')) {
        return {
          rows: [{ id: C1, amount: '300', source_type: 'event_share', event_id: EVENT_ID }],
        }
      }
      if (sql.includes('AS tickets') || sql.includes('GROUP BY 1')) {
        return { rows: [{ captain_id: LEAD_ID, tickets: 3 }] }
      }
      if (sql.includes('INSERT INTO captain_payouts')) return { rows: [{ id: 'p1', amount: 300 }] }
      return zoneCaptains(sql)
    })
    const res = makeRes()

    await createPayout(
      body({
        commissionIds: [C1],
        splits: [{ captainId: LEAD_ID, mpesaReceipt: 'qab123' }],
      }) as any,
      res
    )

    expect(inserted(client, 'captain_payout_splits').map(([, p]) => p)).toEqual([
      ['p1', LEAD_ID, 300, '254700000001', 'QAB123'],
    ])
    expect(res.status).toHaveBeenCalledWith(201)
  })

  it('requires a zone, a receipt for every owed captain and a different receipt for each', async () => {
    const res = makeRes()
    await createPayout({ body: { commissionIds: [C1], splits: bothSplits } } as any, res)
    await createPayout(body({ splits: [{ captainId: LEAD_ID, mpesaReceipt: ' ' }] }) as any, res)
    await createPayout(body({ splits: [] }) as any, res)
    await createPayout(
      body({ splits: [bothSplits[0], { captainId: OTHER_ID, mpesaReceipt: 'QAB123' }] }) as any,
      res
    )
    expect(res.status).toHaveBeenCalledTimes(4)
    expect(res.status.mock.calls.every(([code]: [number]) => code === 400)).toBe(true)
    expect(getClient).not.toHaveBeenCalled()
  })
})

describe("createPayout for one captain's own commissions", () => {
  const CAPTAIN_ID = '77777777-7777-4777-8777-777777777777'
  const OTHER_ID = '66666666-6666-4666-8666-666666666666'
  const REGION_ID = '33333333-3333-4333-8333-333333333333'
  const C1 = '44444444-4444-4444-8444-444444444444'
  const C2 = '55555555-5555-4555-8555-555555555555'
  const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
  const body = (overrides: Record<string, unknown> = {}) => ({
    body: {
      captainId: CAPTAIN_ID,
      commissionIds: [C1, C2],
      splits: [{ captainId: CAPTAIN_ID, mpesaReceipt: 'qcd789' }],
      ...overrides,
    },
    user: { id: 'admin' },
  })

  function mockClient(handler: Handler) {
    const client = {
      query: vi.fn(async (sql: string, params: any[] = []) => handler(sql, params) ?? { rows: [] }),
      release: vi.fn(),
    }
    vi.mocked(getClient).mockResolvedValue(client as any)
    return client
  }
  const captainRow = (sql: string) =>
    sql.includes('FROM captains c JOIN users u')
      ? { rows: [{ user_id: CAPTAIN_ID, name: 'Jane', phone: '254700000001', region_id: REGION_ID }] }
      : undefined
  const inserted = (client: ReturnType<typeof mockClient>, table: string) =>
    client.query.mock.calls.filter(([sql]) => String(sql).includes(`INSERT INTO ${table}`))

  beforeEach(() => vi.clearAllMocks())

  it('pays the whole amount to the captain with one receipt and marks the commissions paid', async () => {
    const client = mockClient((sql, params) => {
      if (sql.includes('FROM captain_commissions')) {
        expect(sql).toContain('captain_id = $2')
        expect(params[1]).toBe(CAPTAIN_ID)
        return { rows: [{ id: C1, amount: '100.50' }, { id: C2, amount: '50.25' }] }
      }
      if (sql.includes('INSERT INTO captain_payouts')) return { rows: [{ id: 'p1', amount: 150.75 }] }
      return captainRow(sql)
    })
    const res = makeRes()

    await createPayout(body({ note: ' Nov ' }) as any, res)

    expect(inserted(client, 'captain_payouts')[0][1]).toEqual([REGION_ID, CAPTAIN_ID, 150.75, 'QCD789', 'Nov', 'admin'])
    expect(inserted(client, 'captain_payout_splits').map(([, p]) => p)).toEqual([
      ['p1', CAPTAIN_ID, 150.75, '254700000001', 'QCD789'],
    ])
    expect(client.query.mock.calls.some(([sql]) => String(sql).includes('ORDER BY is_lead DESC'))).toBe(false)
    expect(client.query.mock.calls.some(([sql]) => String(sql).includes("SET status = 'paid'"))).toBe(true)
    expect(client.query).toHaveBeenCalledWith('COMMIT')
    expect(res.status).toHaveBeenCalledWith(201)
  })

  it("refuses zone money or another captain's commissions", async () => {
    const client = mockClient((sql) => {
      if (sql.includes('FROM captain_commissions')) return { rows: [{ id: C1, amount: '100' }] }
      return captainRow(sql)
    })
    const res = makeRes()

    await createPayout(body() as any, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(client.query).toHaveBeenCalledWith('ROLLBACK')
    expect(inserted(client, 'captain_payouts')).toHaveLength(0)
    expect(client.release).toHaveBeenCalled()
  })

  it('refuses an unknown captain', async () => {
    const client = mockClient(() => undefined)
    const res = makeRes()

    await createPayout(body() as any, res)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(inserted(client, 'captain_payouts')).toHaveLength(0)
  })

  it('requires exactly one receipt, for that captain', async () => {
    const res = makeRes()
    await createPayout(body({ splits: [{ captainId: OTHER_ID, mpesaReceipt: 'QCD789' }] }) as any, res)
    await createPayout(
      body({
        splits: [
          { captainId: CAPTAIN_ID, mpesaReceipt: 'QCD789' },
          { captainId: OTHER_ID, mpesaReceipt: 'QCD790' },
        ],
      }) as any,
      res
    )
    await createPayout(body({ captainId: 'not-a-uuid' }) as any, res)
    expect(res.status).toHaveBeenCalledTimes(3)
    expect(res.status.mock.calls.every(([code]: [number]) => code === 400)).toBe(true)
    expect(getClient).not.toHaveBeenCalled()
  })
})

describe('lead captain clean-up', () => {
  const CAPTAIN_ID = '88888888-8888-4888-8888-888888888888'
  const NEW_REGION = '99999999-9999-4999-8999-999999999999'
  const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any

  beforeEach(() => vi.clearAllMocks())

  it('stops a suspended captain leading their zone', async () => {
    const client = {
      query: vi.fn(async (sql: string) =>
        String(sql).includes('UPDATE captains SET status') ? { rows: [{ user_id: CAPTAIN_ID }] } : { rows: [] }
      ),
      release: vi.fn(),
    }
    vi.mocked(getClient).mockResolvedValue(client as any)

    await removeCaptain({ params: { id: CAPTAIN_ID } } as any, makeRes())

    const cleared = client.query.mock.calls.find(([sql]) => String(sql).includes('UPDATE regions SET lead_captain_id = NULL'))
    expect(cleared?.[1]).toEqual([CAPTAIN_ID])
    expect(client.query).toHaveBeenCalledWith('COMMIT')
  })

  it('stops a captain leading their old zone when they move to another one', async () => {
    routeQueries((sql) => (sql.includes('UPDATE captains SET') ? { rows: [{ user_id: CAPTAIN_ID }] } : undefined))
    const res = makeRes()

    await updateCaptain({ params: { id: CAPTAIN_ID }, body: { regionId: NEW_REGION } } as any, res)

    const [sql, params] = vi.mocked(query).mock.calls[0]
    expect(String(sql)).toContain('UPDATE regions r SET lead_captain_id = NULL')
    expect(String(sql)).toContain('r.lead_captain_id = updated.user_id AND r.id <> updated.region_id')
    expect(params).toEqual([NEW_REGION, CAPTAIN_ID])
    expect(res.json).toHaveBeenCalledWith({ message: 'Captain updated' })
  })
})
