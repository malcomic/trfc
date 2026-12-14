import { Request, Response } from 'express'
import { query } from '../config/db.js'
import {
  approveCoachCommissions,
  createCoachPayout,
  CoachPayError,
  reverseCoachCommissionById,
  syncCoachCommissions,
} from '../utils/coachCommissions.js'
import { UUID_PATTERN } from '../utils/progressEntry.js'
import { COACH_COMMISSION_STATUSES } from '../config/coaching.js'

function parseIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((id): id is string => typeof id === 'string' && UUID_PATTERN.test(id))
}

export async function listCoachCommissions(req: Request, res: Response) {
  try {
    const params: unknown[] = []
    const conditions: string[] = []
    const status = req.query.status
    if (typeof status === 'string' && (COACH_COMMISSION_STATUSES as readonly string[]).includes(status)) {
      params.push(status)
      conditions.push(`cc.status = $${params.length}`)
    }
    if (typeof req.query.coachId === 'string' && UUID_PATTERN.test(req.query.coachId)) {
      params.push(req.query.coachId)
      conditions.push(`cc.coach_id = $${params.length}`)
    }
    if (typeof req.query.from === 'string' && !Number.isNaN(Date.parse(req.query.from))) {
      params.push(req.query.from)
      conditions.push(`cc.created_at >= $${params.length}::date`)
    }
    if (typeof req.query.to === 'string' && !Number.isNaN(Date.parse(req.query.to))) {
      params.push(req.query.to)
      conditions.push(`cc.created_at < ($${params.length}::date + INTERVAL '1 day')`)
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const result = await query(
      `SELECT cc.id, cc.coach_id, cc.member_id, cc.program_id, cc.source_type, cc.source_id,
              cc.base_amount::float AS base_amount, cc.rate::float AS rate, cc.amount::float AS amount,
              cc.status, cc.payout_id, cc.approved_at, cc.created_at,
              cu.name AS coach_name, mu.name AS member_name, p.name AS program_name, p.slug AS program_slug
       FROM coach_commissions cc
       JOIN users cu ON cu.id = cc.coach_id
       LEFT JOIN users mu ON mu.id = cc.member_id
       JOIN programs p ON p.id = cc.program_id
       ${where}
       ORDER BY cc.created_at DESC
       LIMIT 1000`,
      params
    )
    res.json({
      commissions: result.rows.map((r) => ({
        id: r.id,
        coachId: r.coach_id,
        coachName: r.coach_name,
        memberId: r.member_id,
        memberName: r.member_name,
        programId: r.program_id,
        programName: r.program_name,
        programSlug: r.program_slug,
        sourceType: r.source_type,
        sourceId: r.source_id,
        baseAmount: r.base_amount,
        rate: r.rate,
        amount: r.amount,
        status: r.status,
        payoutId: r.payout_id,
        approvedAt: r.approved_at,
        createdAt: r.created_at,
      })),
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load coach commissions' })
  }
}

export async function approveCoachCommissionsHandler(req: Request, res: Response) {
  try {
    const ids = parseIds(req.body?.ids)
    if (ids.length === 0) return res.status(400).json({ error: 'Select at least one commission' })
    const approved = await approveCoachCommissions(ids)
    res.json({ approved })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to approve commissions' })
  }
}

export async function reverseCoachCommissionHandler(req: Request, res: Response) {
  try {
    if (!UUID_PATTERN.test(req.params.id)) {
      return res.status(400).json({ error: 'Commission not found or already paid/reversed' })
    }
    const ok = await reverseCoachCommissionById(req.params.id)
    if (!ok) return res.status(400).json({ error: 'Commission not found or already paid/reversed' })
    res.json({ message: 'Commission reversed' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to reverse commission' })
  }
}

export async function syncCoachCommissionsHandler(req: Request, res: Response) {
  try {
    const days = Math.min(3650, Math.max(1, parseInt(String(req.body?.days ?? '90'), 10) || 90))
    const created = await syncCoachCommissions(days)
    res.json({ created, days })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to sync coach commissions' })
  }
}

export async function listCoachPayouts(_req: Request, res: Response) {
  try {
    const result = await query(
      `SELECT p.id, p.coach_id, p.amount::float AS amount, p.mpesa_receipt, p.payout_phone, p.note,
              p.paid_by, p.paid_at, u.name AS coach_name, admin.name AS paid_by_name
       FROM coach_payouts p
       JOIN users u ON u.id = p.coach_id
       LEFT JOIN users admin ON admin.id = p.paid_by
       ORDER BY p.paid_at DESC
       LIMIT 500`
    )
    res.json({
      payouts: result.rows.map((r) => ({
        id: r.id,
        coachId: r.coach_id,
        coachName: r.coach_name,
        amount: r.amount,
        mpesaReceipt: r.mpesa_receipt,
        payoutPhone: r.payout_phone,
        note: r.note,
        paidBy: r.paid_by,
        paidByName: r.paid_by_name,
        paidAt: r.paid_at,
      })),
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load coach payouts' })
  }
}

export async function createCoachPayoutHandler(req: Request, res: Response) {
  try {
    const coachId = req.body?.coachId
    if (typeof coachId !== 'string' || !UUID_PATTERN.test(coachId)) {
      return res.status(400).json({ error: 'A valid coachId is required' })
    }
    const ids = parseIds(req.body?.commissionIds)
    const receipt = typeof req.body?.mpesaReceipt === 'string' ? req.body.mpesaReceipt : ''
    const result = await createCoachPayout({
      coachId,
      commissionIds: ids,
      mpesaReceipt: receipt,
      payoutPhone: typeof req.body?.payoutPhone === 'string' ? req.body.payoutPhone : null,
      note: typeof req.body?.note === 'string' ? req.body.note : null,
      paidBy: req.user!.id,
    })
    res.status(201).json(result)
  } catch (error) {
    if (error instanceof CoachPayError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to record payout' })
  }
}
