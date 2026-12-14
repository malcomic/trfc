import { COACH_PROGRAM_COMMISSION_RATE } from '../config/coaching.js'
import { query, getClient } from '../config/db.js'
import { getAssignedCoach } from './coachAccess.js'

export type CoachCommissionSourceType = 'program'

export class CoachPayError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export function computeCoachCommissionAmount(baseAmount: number, rate = COACH_PROGRAM_COMMISSION_RATE): number {
  if (!Number.isFinite(baseAmount) || baseAmount <= 0) return 0
  return Math.round(baseAmount * rate * 100) / 100
}

/**
 * Accrues 30% of a paid program signup to the assigned coach. Idempotent on source_id.
 * Never throws to callers that must not fail enrollment — returns null on skip/error.
 */
export async function recordCoachCommission(signupId: string): Promise<{ id: string } | null> {
  try {
    const signup = await query(
      `SELECT id, user_id, program, COALESCE(amount, 0)::float AS amount
       FROM signups WHERE id = $1 AND payment_status = 'paid'`,
      [signupId]
    )
    const row = signup.rows[0] as
      | { id: string; user_id: string | null; program: string | null; amount: number }
      | undefined
    if (!row?.program) return null
    const base = Number(row.amount) || 0
    if (base <= 0) return null

    const coach = await getAssignedCoach(row.program)
    if (!coach) {
      console.warn(`Coach commission skipped for signup ${signupId}: no assigned coach for ${row.program}`)
      return null
    }

    const amount = computeCoachCommissionAmount(base)
    if (amount <= 0) return null

    const inserted = await query(
      `INSERT INTO coach_commissions
         (coach_id, member_id, program_id, source_type, source_id, base_amount, rate, amount, status)
       VALUES ($1, $2, $3, 'program', $4, $5, $6, $7, 'pending')
       ON CONFLICT (source_type, source_id) DO NOTHING
       RETURNING id`,
      [coach.userId, row.user_id, row.program, signupId, base, COACH_PROGRAM_COMMISSION_RATE, amount]
    )
    if (!inserted.rows[0]) return null
    return { id: inserted.rows[0].id as string }
  } catch (error) {
    console.error(`Coach commission failed for signup ${signupId}:`, error)
    return null
  }
}

/** Reverse pending/approved commission for a source. No-op if paid or missing. */
export async function reverseCoachCommission(
  sourceType: CoachCommissionSourceType,
  sourceId: string
): Promise<boolean> {
  const result = await query(
    `UPDATE coach_commissions
     SET status = 'reversed', approved_at = NULL
     WHERE source_type = $1 AND source_id = $2 AND status IN ('pending', 'approved')
     RETURNING id`,
    [sourceType, sourceId]
  )
  return result.rows.length > 0
}

export async function approveCoachCommissions(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0
  const result = await query(
    `UPDATE coach_commissions SET status = 'approved', approved_at = NOW()
     WHERE id = ANY($1::uuid[]) AND status = 'pending'
     RETURNING id`,
    [ids]
  )
  return result.rows.length
}

export async function reverseCoachCommissionById(id: string): Promise<boolean> {
  const result = await query(
    `UPDATE coach_commissions SET status = 'reversed', approved_at = NULL
     WHERE id = $1 AND status IN ('pending', 'approved')
     RETURNING id`,
    [id]
  )
  return result.rows.length > 0
}

export async function createCoachPayout(input: {
  coachId: string
  commissionIds: string[]
  mpesaReceipt: string
  payoutPhone?: string | null
  note?: string | null
  paidBy: string
}): Promise<{ payoutId: string; amount: number; paidCount: number }> {
  const receipt = input.mpesaReceipt.trim().toUpperCase()
  if (!receipt) throw new CoachPayError('Enter the M-Pesa receipt', 400)
  if (input.commissionIds.length === 0) throw new CoachPayError('Select at least one approved commission', 400)

  const client = await getClient()
  try {
    await client.query('BEGIN')
    const coach = await client.query(
      `SELECT user_id, payout_phone FROM coaches WHERE user_id = $1 AND status = 'active' FOR UPDATE`,
      [input.coachId]
    )
    if (!coach.rows[0]) {
      await client.query('ROLLBACK')
      throw new CoachPayError('Coach not found', 404)
    }

    const commissions = await client.query(
      `SELECT id, amount::float AS amount FROM coach_commissions
       WHERE coach_id = $1 AND status = 'approved' AND id = ANY($2::uuid[])
       FOR UPDATE`,
      [input.coachId, input.commissionIds]
    )
    if (commissions.rows.length !== input.commissionIds.length) {
      await client.query('ROLLBACK')
      throw new CoachPayError('Every selected commission must be approved and belong to this coach', 400)
    }

    const amount = commissions.rows.reduce((sum: number, r: { amount: number }) => sum + Number(r.amount), 0)
    const phone =
      (typeof input.payoutPhone === 'string' && input.payoutPhone.trim()) ||
      (coach.rows[0].payout_phone as string | null) ||
      null

    const payout = await client.query(
      `INSERT INTO coach_payouts (coach_id, amount, mpesa_receipt, payout_phone, note, paid_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [input.coachId, amount, receipt, phone, input.note?.trim() || null, input.paidBy]
    )
    const payoutId = payout.rows[0].id as string

    await client.query(
      `UPDATE coach_commissions
       SET status = 'paid', payout_id = $2
       WHERE id = ANY($1::uuid[]) AND status = 'approved'`,
      [input.commissionIds, payoutId]
    )

    await client.query('COMMIT')
    return { payoutId, amount, paidCount: commissions.rows.length }
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch {
      /* ignore */
    }
    if (error instanceof CoachPayError) throw error
    throw error
  } finally {
    client.release()
  }
}

/** Backfill paid program signups that have an assigned coach but no commission row. */
export async function syncCoachCommissions(days = 90): Promise<number> {
  const windowDays = Math.min(3650, Math.max(1, days))
  const missing = await query(
    `SELECT s.id
     FROM signups s
     WHERE s.payment_status = 'paid'
       AND COALESCE(s.amount, 0) > 0
       AND s.program IS NOT NULL
       AND s.created_at >= NOW() - make_interval(days => $1)
       AND NOT EXISTS (
         SELECT 1 FROM coach_commissions cc
         WHERE cc.source_type = 'program' AND cc.source_id = s.id
       )
     ORDER BY s.created_at ASC
     LIMIT 500`,
    [windowDays]
  )
  let created = 0
  for (const row of missing.rows as { id: string }[]) {
    const result = await recordCoachCommission(row.id)
    if (result) created += 1
  }
  return created
}
