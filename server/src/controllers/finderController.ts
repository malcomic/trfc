import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { toKenyanMsisdn } from '../utils/phone.js'
import {
  DISABLED_FINDER_FUNNEL_STEPS,
  FINDER_FUNNEL_MILESTONES,
  parseFinderFunnelBatch,
} from '../utils/finderFunnel.js'
import {
  isFinderLeadEmail,
  markFinderLeadConverted,
  normalizeFinderLeadEmail,
  verifyFinderLeadUnsubscribeToken,
} from '../utils/finderLeads.js'
import { captureMetaContext, reportMetaLead } from '../utils/metaConversions.js'
import { findProgramById } from '../utils/programCatalog.js'
import { getBatchFill, resolveJoinBatch } from '../utils/programBatches.js'

/**
 * Public fill stats for the open batch of a program (finder Offer places bar).
 * Auth not required.
 */
export async function getFinderBatchFill(req: Request, res: Response) {
  try {
    const programId = typeof req.query.programId === 'string' ? req.query.programId.trim() : ''
    if (!programId || programId.length > 40) {
      return res.status(400).json({ error: 'programId is required' })
    }
    const program = await findProgramById(programId)
    if (!program) {
      return res.status(404).json({ error: 'Program not found' })
    }

    const join = await resolveJoinBatch(program.id)
    if (join.mode !== 'batch') {
      return res.json({ available: false as const })
    }

    const fill = await getBatchFill(join.batch)
    return res.json({ available: true as const, ...fill })
  } catch (error) {
    console.error('Finder batch fill error:', error)
    res.status(500).json({ error: 'Could not load batch places' })
  }
}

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
    reportMetaLead(
      { leadId: String(row.id), email: row.email, name: row.name, program: row.program },
      captureMetaContext(req)
    )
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

/**
 * Public ingest for anonymous Find My Program step events.
 * Accepts a single event or `{ events: [...] }` (max 20). Never stores quiz answers.
 */
export async function ingestFinderFunnel(req: Request, res: Response) {
  try {
    const events = parseFinderFunnelBatch(req.body)
    if (!events.length) {
      return res.status(400).json({ error: 'No valid funnel events' })
    }

    const values: unknown[] = []
    const rowsSql: string[] = []
    for (const event of events) {
      const base = values.length
      rowsSql.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8})`
      )
      values.push(
        event.sessionId,
        event.stepId,
        event.event,
        event.phase,
        event.goal,
        event.sex,
        event.programId,
        event.isReturning
      )
    }

    await query(
      `INSERT INTO finder_funnel_events
         (session_id, step_id, event, phase, goal, sex, program_id, is_returning)
       VALUES ${rowsSql.join(', ')}`,
      values
    )
    res.status(204).send()
  } catch (error) {
    console.error('Finder funnel ingest error:', error)
    res.status(500).json({ error: 'Could not record funnel event' })
  }
}

/** Admin aggregate: milestone unique sessions + per-step views/abandons. */
export async function getAdminFinderFunnel(req: Request, res: Response) {
  try {
    const params: unknown[] = []
    const clauses: string[] = []
    const add = (sql: string, value: unknown) => {
      params.push(value)
      clauses.push(sql.replace('?', `$${params.length}`))
    }

    if (typeof req.query.from === 'string' && req.query.from.trim()) {
      add('occurred_at >= ?::date', req.query.from.trim())
    }
    if (typeof req.query.to === 'string' && req.query.to.trim()) {
      add(`occurred_at < (?::date + INTERVAL '1 day')`, req.query.to.trim())
    }
    if (typeof req.query.goal === 'string' && req.query.goal.trim()) {
      add('goal = ?', req.query.goal.trim())
    }
    if (req.query.sex === 'men' || req.query.sex === 'women') {
      add('sex = ?', req.query.sex)
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''

    const [milestonesResult, stepsResult] = await Promise.all([
      query(
        `SELECT step_id,
                COUNT(DISTINCT session_id)::int AS sessions
         FROM finder_funnel_events
         ${where ? `${where} AND` : 'WHERE'} step_id = ANY($${params.length + 1}::text[])
           AND event IN ('view', 'complete')
         GROUP BY step_id`,
        [...params, FINDER_FUNNEL_MILESTONES as unknown as string[]]
      ),
      query(
        `SELECT step_id,
                COUNT(DISTINCT session_id) FILTER (WHERE event = 'view')::int AS views,
                COUNT(*) FILTER (WHERE event = 'abandon')::int AS abandons,
                MAX(phase) AS phase
         FROM finder_funnel_events
         ${where}
         GROUP BY step_id`,
        params
      ),
    ])

    const milestoneMap = new Map(
      milestonesResult.rows.map((row) => [row.step_id as string, Number(row.sessions) || 0])
    )
    const milestones = FINDER_FUNNEL_MILESTONES.map((stepId) => ({
      stepId,
      sessions: milestoneMap.get(stepId) ?? 0,
    }))

    const steps = stepsResult.rows
      .map((row) => ({
        stepId: row.step_id as string,
        views: Number(row.views) || 0,
        abandons: Number(row.abandons) || 0,
        phase: (row.phase as string | null) ?? null,
      }))
      .filter((row) => !DISABLED_FINDER_FUNNEL_STEPS.has(row.stepId))
      .sort((a, b) => b.abandons - a.abandons || b.views - a.views)

    res.json({ milestones, steps })
  } catch (error) {
    console.error('Admin finder funnel error:', error)
    res.status(500).json({ error: 'Failed to load finder funnel' })
  }
}

/** Exposed for tests / convert hooks that already resolved an email. */
export { markFinderLeadConverted }
