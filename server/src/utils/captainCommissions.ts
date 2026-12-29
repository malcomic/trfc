import { query } from '../config/db.js'
import { toKenyanMsisdn } from './phone.js'

/**
 * Shop purchases earn commission for the buyer's chosen captain alone; it is never shared with the zone.
 * Tickets earn no referral commission; zones are paid for tickets through the event profit share.
 * Shop uses the captain's personal ladder rate. Paid programs and memberships stay at a fixed 10%.
 */
export type CommissionSourceType = 'order' | 'medal' | 'equipment_hire' | 'program' | 'membership'
export type CommissionMatchMethod = 'account' | 'email' | 'phone'

interface SourceConfig {
  table: string
  purchaseQuery: string
  /** null = zone commission_rate; otherwise a fixed rate for this source. */
  fixedRate: number | null
  /** SQL boolean on the bare table name (checkout lookup). */
  paidFilter: string
  /** Same filter with table alias `s` (sync lookup). */
  paidFilterAliased: string
  /** SQL expression on alias `s` used for captain_chosen_at timing and sync windows. */
  timingExpr: string
}

const SOURCES: Record<CommissionSourceType, SourceConfig> = {
  order: {
    table: 'orders',
    purchaseQuery: `
    SELECT o.user_id, o.email, o.phone,
           COALESCE((SELECT SUM(oi.quantity * oi.unit_price) FROM order_items oi WHERE oi.order_id = o.id), 0) AS base_amount
    FROM orders o
    WHERE o.id = $1 AND o.payment_status = 'paid'`,
    fixedRate: null,
    paidFilter: `payment_status = 'paid'`,
    paidFilterAliased: `s.payment_status = 'paid'`,
    timingExpr: 's.created_at',
  },
  medal: {
    table: 'medal_purchases',
    purchaseQuery: `
    SELECT p.user_id, p.email, p.phone, mo.price AS base_amount
    FROM medal_purchases p
    JOIN medal_options mo ON mo.id = p.medal_option_id
    WHERE p.id = $1 AND p.payment_status = 'paid'`,
    fixedRate: null,
    paidFilter: `payment_status = 'paid'`,
    paidFilterAliased: `s.payment_status = 'paid'`,
    timingExpr: 's.created_at',
  },
  equipment_hire: {
    table: 'equipment_hire',
    purchaseQuery: `
    SELECT h.user_id, NULL AS email, h.phone, COALESCE(h.total_cost, 0) AS base_amount
    FROM equipment_hire h
    WHERE h.id = $1 AND h.payment_status = 'paid'`,
    fixedRate: null,
    paidFilter: `payment_status = 'paid'`,
    paidFilterAliased: `s.payment_status = 'paid'`,
    timingExpr: 's.created_at',
  },
  program: {
    table: 'signups',
    purchaseQuery: `
    SELECT s.user_id, NULL AS email, NULL AS phone, COALESCE(s.amount, 0) AS base_amount
    FROM signups s
    WHERE s.id = $1 AND s.payment_status = 'paid'`,
    fixedRate: 0.1,
    paidFilter: `payment_status = 'paid'`,
    paidFilterAliased: `s.payment_status = 'paid'`,
    timingExpr: 's.created_at',
  },
  membership: {
    table: 'memberships',
    purchaseQuery: `
    SELECT m.user_id, NULL AS email, NULL AS phone, COALESCE(m.amount, 0) AS base_amount
    FROM memberships m
    WHERE m.id = $1 AND m.status = 'paid'`,
    fixedRate: 0.1,
    paidFilter: `status = 'paid'`,
    paidFilterAliased: `s.status = 'paid'`,
    timingExpr: 'COALESCE(s.paid_at, s.created_at)',
  },
}

/** Tables keyed for shop-style sources that still use payment_status (legacy helpers / tests). */
const SOURCE_TABLES: Record<CommissionSourceType, string> = {
  order: SOURCES.order.table,
  medal: SOURCES.medal.table,
  equipment_hire: SOURCES.equipment_hire.table,
  program: SOURCES.program.table,
  membership: SOURCES.membership.table,
}

interface PurchaseRow {
  user_id: string | null
  email: string | null
  phone: string | null
  base_amount: string | number
}

export function isCommissionSourceType(value: unknown): value is CommissionSourceType {
  return typeof value === 'string' && value in SOURCES
}

export async function resolveReferredCustomer(
  purchase: Pick<PurchaseRow, 'user_id' | 'email' | 'phone'>
): Promise<{ userId: string; method: CommissionMatchMethod } | null> {
  if (purchase.user_id) {
    return { userId: purchase.user_id, method: 'account' }
  }

  const email = purchase.email?.trim().toLowerCase()
  if (email) {
    const byEmail = await query('SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1', [email])
    if (byEmail.rows.length > 0) {
      return { userId: byEmail.rows[0].id, method: 'email' }
    }
  }

  const msisdn = toKenyanMsisdn(purchase.phone)
  if (msisdn) {
    const byPhone = await query('SELECT id FROM users WHERE phone_normalized = $1 LIMIT 2', [msisdn])
    if (byPhone.rows.length === 1) {
      return { userId: byPhone.rows[0].id, method: 'phone' }
    }
  }

  return null
}

/**
 * Creates the commission for one paid purchase for the buyer's chosen captain.
 * Shop sources use the zone rate; programs and memberships use a fixed 10%.
 * Buyers without an active chosen captain earn nobody a commission, captains never earn
 * on their own purchases, and (unless `ignoreCaptainChosenAt`) purchases made before the
 * captain was chosen don't count.
 * Safe to call repeatedly: (source_type, source_id) is unique. A reversed commission stays
 * reversed unless `reinstate` is set (admin explicitly re-marked the purchase as paid), in which
 * case it goes to the buyer's current captain.
 */
export async function recordCaptainCommission(
  sourceType: CommissionSourceType,
  sourceId: string,
  options: { reinstate?: boolean; ignoreCaptainChosenAt?: boolean } = {}
): Promise<boolean> {
  try {
    const source = SOURCES[sourceType]
    const purchaseResult = await query(source.purchaseQuery, [sourceId])
    const purchase = purchaseResult.rows[0] as PurchaseRow | undefined
    if (!purchase) return false

    const baseAmount = Math.round(Number(purchase.base_amount) * 100) / 100
    if (!(baseAmount > 0)) return false

    const customer = await resolveReferredCustomer(purchase)
    if (!customer) return false

    const onConflict = options.reinstate
      ? `ON CONFLICT (source_type, source_id) DO UPDATE
           SET status = 'pending', approved_at = NULL,
               captain_id = EXCLUDED.captain_id, region_id = EXCLUDED.region_id,
               rate = EXCLUDED.rate, amount = EXCLUDED.amount
           WHERE captain_commissions.status = 'reversed'`
      : 'ON CONFLICT (source_type, source_id) DO NOTHING'

    const timingClause = options.ignoreCaptainChosenAt
      ? 'TRUE'
      : `${source.timingExpr} >= COALESCE(u.captain_chosen_at, '-infinity'::timestamptz)`

    const rateExpr = source.fixedRate != null ? '$6::numeric' : 'c.commission_rate'
    const params: unknown[] =
      source.fixedRate != null
        ? [customer.userId, sourceType, customer.method, baseAmount, sourceId, source.fixedRate]
        : [customer.userId, sourceType, customer.method, baseAmount, sourceId]

    const inserted = await query(
      `INSERT INTO captain_commissions
         (captain_id, region_id, referred_user_id, source_type, source_id, match_method, base_amount, rate, amount)
       SELECT c.user_id, c.region_id, u.id, $2, s.id, $3, $4::numeric, ${rateExpr},
              ROUND($4::numeric * ${rateExpr}, 2)
       FROM users u
       JOIN captains c ON c.user_id = u.captain_id AND c.status = 'active'
       JOIN regions r ON r.id = c.region_id AND r.is_active = true
       JOIN ${source.table} s ON s.id = $5
       WHERE u.id = $1
         AND c.user_id <> u.id
         AND (${timingClause})
       ${onConflict}
       RETURNING id, captain_id, source_type, source_id`,
      params
    )
    if (inserted.rows.length > 0) {
      const row = inserted.rows[0]
      const saleKind =
        sourceType === 'program' ? 'program' : sourceType === 'membership' ? 'membership' : 'merch'
      const { awardSalePoints } = await import('./captainPoints.js')
      await awardSalePoints({
        captainId: row.captain_id,
        kind: saleKind,
        sourceType: 'captain_commission',
        sourceId: row.id,
      }).catch((err: Error) => console.error('Captain sale points failed:', err?.message || err))
      return true
    }
    return false
  } catch (error) {
    console.error(`Failed to record captain commission for ${sourceType} ${sourceId}:`, error)
    return false
  }
}

export async function recordCaptainCommissionsForCheckout(checkoutRequestId: string): Promise<number> {
  let created = 0
  try {
    for (const sourceType of Object.keys(SOURCES) as CommissionSourceType[]) {
      const source = SOURCES[sourceType]
      const rows = await query(
        `SELECT id FROM ${source.table}
         WHERE checkout_request_id = $1 AND ${source.paidFilter}`,
        [checkoutRequestId]
      )
      for (const row of rows.rows) {
        if (await recordCaptainCommission(sourceType, row.id)) created++
      }
    }
  } catch (error) {
    console.error(`Failed to record captain commissions for checkout ${checkoutRequestId}:`, error)
  }
  return created
}

export async function recordCaptainCommissionsForMedalBatch(batchId: string): Promise<number> {
  let created = 0
  try {
    const rows = await query(
      `SELECT id FROM medal_purchases WHERE purchase_batch_id = $1 AND payment_status = 'paid'`,
      [batchId]
    )
    for (const row of rows.rows) {
      if (await recordCaptainCommission('medal', row.id)) created++
    }
  } catch (error) {
    console.error(`Failed to record captain commissions for medal batch ${batchId}:`, error)
  }
  return created
}

/** Reverses a commission that has not been paid out yet. Returns true if one was reversed. */
export async function reverseCaptainCommission(
  sourceType: CommissionSourceType,
  sourceId: string
): Promise<boolean> {
  try {
    const result = await query(
      `UPDATE captain_commissions SET status = 'reversed', approved_at = NULL
       WHERE source_type = $1 AND source_id = $2 AND status IN ('pending', 'approved')
       RETURNING id`,
      [sourceType, sourceId]
    )
    return result.rows.length > 0
  } catch (error) {
    console.error(`Failed to reverse captain commission for ${sourceType} ${sourceId}:`, error)
    return false
  }
}

/** Records any missing commissions for purchases paid in the last `days` days. */
export async function syncCaptainCommissions(days = 90): Promise<number> {
  let created = 0
  for (const sourceType of Object.keys(SOURCES) as CommissionSourceType[]) {
    const source = SOURCES[sourceType]
    const rows = await query(
      `SELECT s.id FROM ${source.table} s
       LEFT JOIN captain_commissions cc ON cc.source_type = $1 AND cc.source_id = s.id
       WHERE ${source.paidFilterAliased}
         AND ${source.timingExpr} >= NOW() - ($2::int * INTERVAL '1 day')
         AND cc.id IS NULL`,
      [sourceType, days]
    )
    for (const row of rows.rows) {
      if (await recordCaptainCommission(sourceType, row.id)) created++
    }
  }
  return created
}

/**
 * One-time / ops backfill: every paid program signup with amount &gt; 0 that has no commission yet,
 * credited to the buyer's current chosen captain (ignores captain_chosen_at).
 */
export async function backfillProgramCommissions(): Promise<number> {
  let created = 0
  try {
    const rows = await query(
      `SELECT s.id FROM signups s
       LEFT JOIN captain_commissions cc ON cc.source_type = 'program' AND cc.source_id = s.id
       WHERE s.payment_status = 'paid'
         AND COALESCE(s.amount, 0) > 0
         AND cc.id IS NULL`
    )
    for (const row of rows.rows) {
      if (await recordCaptainCommission('program', row.id, { ignoreCaptainChosenAt: true })) created++
    }
  } catch (error) {
    console.error('Failed to backfill program commissions:', error)
  }
  return created
}

export { SOURCE_TABLES }
