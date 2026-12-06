import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { toKenyanMsisdn } from '../utils/phone.js'
import {
  isFinderLeadEmail,
  markFinderLeadConverted,
  normalizeFinderLeadEmail,
  verifyFinderLeadUnsubscribeToken,
} from '../utils/finderLeads.js'

/**
 * Look up whether email/phone already belongs to a TRFC account.
 * Does not create users or signups.
 */
export async function lookupFinderIdentity(req: Request, res: Response) {
  try {
    const { email, phone } = req.body ?? {}
    const trimmedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (trimmedEmail && !isFinderLeadEmail(trimmedEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address' })
    }
    const msisdn = phone ? toKenyanMsisdn(phone) : null
    if (phone && !msisdn) {
      return res.status(400).json({ error: 'Enter a valid Safaricom number, e.g. 07XX XXX XXX' })
    }
    if (!trimmedEmail && !msisdn) {
      return res.status(400).json({ error: 'Enter your email or phone number' })
    }

    if (msisdn) {
      const byPhone = await query(
        `SELECT id FROM users WHERE phone_normalized = $1 ORDER BY created_at ASC LIMIT 1`,
        [msisdn]
      )
      if (byPhone.rows[0]) {
        return res.json({ isReturning: true, email: trimmedEmail || null, phone: msisdn })
      }
    }

    if (trimmedEmail) {
      const byEmail = await query(`SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`, [trimmedEmail])
      if (byEmail.rows[0]) {
        return res.json({ isReturning: true, email: trimmedEmail, phone: msisdn })
      }
    }

    res.json({ isReturning: false, email: trimmedEmail || null, phone: msisdn })
  } catch (error) {
    console.error('Finder lookup error:', error)
    res.status(500).json({ error: 'Could not check your details. Please try again.' })
  }
}

/**
 * Upsert a lean lead when the member reaches Offer (finished onboarding, not paid).
 * Stores email + optional name/program only — no quiz answers.
 */
export async function upsertFinderLead(req: Request, res: Response) {
  try {
    const { email, name, program } = req.body ?? {}
    if (!isFinderLeadEmail(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' })
    }
    const normalized = normalizeFinderLeadEmail(email)
    const trimmedName =
      typeof name === 'string' && name.trim() && name.trim().length <= 100 ? name.trim() : null
    const programId =
      typeof program === 'string' && program.trim() && program.trim().length <= 40
        ? program.trim()
        : null

    const result = await query(
      `INSERT INTO finder_leads (email, name, program)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET
         last_seen_at = NOW(),
         name = COALESCE(EXCLUDED.name, finder_leads.name),
         program = COALESCE(EXCLUDED.program, finder_leads.program)
       RETURNING id, email, name, program, created_at, last_seen_at, reminder_count,
                 converted_at, unsubscribed_at`,
      [normalized, trimmedName, programId]
    )

    const row = result.rows[0]
    res.status(201).json({
      id: row.id,
      email: row.email,
      name: row.name,
      program: row.program,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      reminderCount: row.reminder_count,
      convertedAt: row.converted_at,
      unsubscribedAt: row.unsubscribed_at,
    })
  } catch (error) {
    console.error('Finder lead upsert error:', error)
    res.status(500).json({ error: 'Could not save your email. Please try again.' })
  }
}

/** Stop finder reminder emails for this lead. */
export async function unsubscribeFinderLead(req: Request, res: Response) {
  try {
    const leadId = verifyFinderLeadUnsubscribeToken(req.body?.token)
    if (!leadId) {
      return res.status(400).json({ error: 'This unsubscribe link is invalid or expired.' })
    }
    const result = await query(
      `UPDATE finder_leads
       SET unsubscribed_at = COALESCE(unsubscribed_at, NOW())
       WHERE id = $1
       RETURNING id`,
      [leadId]
    )
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'We could not find that email preference.' })
    }
    res.json({ ok: true })
  } catch (error) {
    console.error('Finder lead unsubscribe error:', error)
    res.status(500).json({ error: 'Could not update your email preferences.' })
  }
}

/** Admin list of finder leads (unpaid finishers). */
export async function getAdminFinderLeads(req: Request, res: Response) {
  try {
    const { status, from, to, q } = req.query
    const params: unknown[] = []
    const clauses: string[] = []

    const add = (sql: string, value: unknown) => {
      params.push(value)
      clauses.push(sql.replace('?', `$${params.length}`))
    }

    if (status === 'open') {
      clauses.push('converted_at IS NULL AND unsubscribed_at IS NULL')
    } else if (status === 'converted') {
      clauses.push('converted_at IS NOT NULL')
    } else if (status === 'unsubscribed') {
      clauses.push('unsubscribed_at IS NOT NULL')
    }

    if (typeof from === 'string' && from.trim()) {
      add('created_at >= ?::date', from.trim())
    }
    if (typeof to === 'string' && to.trim()) {
      add('created_at < (?::date + INTERVAL \'1 day\')', to.trim())
    }
    if (typeof q === 'string' && q.trim()) {
      const term = `%${q.trim().toLowerCase()}%`
      params.push(term)
      const i = params.length
      clauses.push(`(LOWER(email) LIKE $${i} OR LOWER(COALESCE(name, '')) LIKE $${i})`)
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const result = await query(
      `SELECT id, email, name, program, created_at, last_seen_at, reminder_count,
              last_reminded_at, converted_at, unsubscribed_at
       FROM finder_leads
       ${where}
       ORDER BY created_at DESC
       LIMIT 1000`,
      params
    )
    res.json(result.rows)
  } catch (error) {
    console.error('Admin finder leads error:', error)
    res.status(500).json({ error: 'Failed to load finder leads' })
  }
}

/** Exposed for tests / convert hooks that already resolved an email. */
export { markFinderLeadConverted }
