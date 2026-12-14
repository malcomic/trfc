import { Request, Response } from 'express'
import { query } from '../config/db.js'

function coachId(req: Request): string {
  return req.user!.id
}

export async function getMyPay(req: Request, res: Response) {
  try {
    const id = coachId(req)
    const [totals, commissions, payouts] = await Promise.all([
      query(
        `SELECT
           COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0)::float AS pending,
           COALESCE(SUM(amount) FILTER (WHERE status = 'approved'), 0)::float AS approved,
           COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::float AS paid
         FROM coach_commissions WHERE coach_id = $1`,
        [id]
      ),
      query(
        `SELECT cc.id, cc.program_id, cc.base_amount::float AS base_amount, cc.rate::float AS rate,
                cc.amount::float AS amount, cc.status, cc.created_at, cc.approved_at,
                p.name AS program_name, p.slug AS program_slug,
                split_part(COALESCE(u.name, 'A member'), ' ', 1) AS member_first_name
         FROM coach_commissions cc
         JOIN programs p ON p.id = cc.program_id
         LEFT JOIN users u ON u.id = cc.member_id
         WHERE cc.coach_id = $1 AND cc.status <> 'reversed'
         ORDER BY cc.created_at DESC
         LIMIT 100`,
        [id]
      ),
      query(
        `SELECT id, amount::float AS amount, mpesa_receipt, payout_phone, note, paid_at
         FROM coach_payouts WHERE coach_id = $1
         ORDER BY paid_at DESC LIMIT 50`,
        [id]
      ),
    ])
    const t = totals.rows[0] || { pending: 0, approved: 0, paid: 0 }
    res.json({
      totals: {
        pending: Number(t.pending) || 0,
        approved: Number(t.approved) || 0,
        paid: Number(t.paid) || 0,
      },
      commissions: commissions.rows.map((r) => ({
        id: r.id,
        programId: r.program_id,
        programName: r.program_name,
        programSlug: r.program_slug,
        memberFirstName: r.member_first_name,
        baseAmount: r.base_amount,
        rate: r.rate,
        amount: r.amount,
        status: r.status,
        createdAt: r.created_at,
        approvedAt: r.approved_at,
      })),
      payouts: payouts.rows.map((r) => ({
        id: r.id,
        amount: r.amount,
        mpesaReceipt: r.mpesa_receipt,
        payoutPhone: r.payout_phone,
        note: r.note,
        paidAt: r.paid_at,
      })),
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load pay' })
  }
}
