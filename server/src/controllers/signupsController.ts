import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { toKenyanMsisdn } from '../utils/phone.js'
import {
  FREE_PROGRAM_ID,
  isTier,
  priceFor,
  resolveProgram,
  type ProgramId,
} from '../config/onboarding.js'
import { findProgram, getPublishedContent, listPublishedCatalog } from '../utils/programCatalog.js'
import { isPlausibleFinderProgram } from '../utils/matchFinder.js'
import { notifySignupWelcome } from '../utils/signupActivation.js'
import { applyReferral } from '../utils/referrals.js'
import { sanitizeQuizAnswers } from '../utils/sanitizeFinderAnswers.js'
import { batchSummary, planJoin, sendJoinError } from '../utils/programJoin.js'
import { captureMetaContext, reportMetaInitiateCheckout } from '../utils/metaConversions.js'

async function fillEmptyPhone(userId: string, phone: string, whatsapp: string) {
  const existing = await query(
    `SELECT phone_normalized, whatsapp FROM users WHERE id = $1`,
    [userId]
  )
  if (existing.rows.length === 0) return
  const user = existing.rows[0]
  if (user.phone_normalized) return
  await query(
    `UPDATE users
     SET phone = $1,
         phone_normalized = $1,
         whatsapp = COALESCE(whatsapp, $2)
     WHERE id = $3`,
    [phone, whatsapp, userId]
  )
}

export async function createSignup(req: Request, res: Response) {
  try {
    const userId = req.user?.id
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const { name, phone, whatsapp, program, tier, quizAnswers, referralCode } = req.body ?? {}

    const trimmedName = typeof name === 'string' ? name.trim() : ''
    if (!trimmedName || trimmedName.length > 100) {
      return res.status(400).json({ error: 'Please enter your name' })
    }

    const msisdn = toKenyanMsisdn(phone)
    if (!msisdn) {
      return res.status(400).json({ error: 'Enter a valid Kenyan phone number, e.g. 07XX XXX XXX' })
    }
    const whatsappMsisdn = whatsapp ? toKenyanMsisdn(whatsapp) : msisdn
    if (!whatsappMsisdn) {
      return res.status(400).json({ error: 'Enter a valid WhatsApp number' })
    }

    if (!isTier(tier)) {
      return res.status(400).json({ error: 'Invalid access tier' })
    }

    const row = await findProgram(program)
    const content = row ? await getPublishedContent(row.id) : null
    if (!row || row.status !== 'published' || !content) {
      return res.status(400).json({ error: 'Invalid program' })
    }

    const catalogPrice = Number(content.page?.price ?? 0)
    let finalProgram =
      tier === 'free' && catalogPrice > 0
        ? FREE_PROGRAM_ID
        : ['foundations', 'fat_loss', 'endurance', 'hiking'].includes(row.id)
          ? resolveProgram(row.id as ProgramId, tier)
          : row.id

    const sanitizedQuiz = sanitizeQuizAnswers(quizAnswers)
    if (
      sanitizedQuiz?.version === 2 &&
      sanitizedQuiz.answers &&
      typeof sanitizedQuiz.answers === 'object' &&
      tier !== 'free' &&
      finalProgram !== FREE_PROGRAM_ID
    ) {
      const catalog = await listPublishedCatalog()
      if (!isPlausibleFinderProgram(finalProgram, sanitizedQuiz.answers as Record<string, unknown>, catalog)) {
        return res.status(400).json({ error: 'That program does not match your answers' })
      }
    }

    const plan = await planJoin({
      userId,
      programId: finalProgram,
      gender: req.body?.gender,
      quizAnswers: sanitizedQuiz,
    })

    const isReturning = true
    await fillEmptyPhone(userId, msisdn, whatsappMsisdn)
    if (referralCode) {
      await applyReferral(userId, referralCode)
    }
    const amount = tier === 'free' ? 0 : catalogPrice > 0 ? catalogPrice : priceFor(tier, isReturning)
    const paymentStatus = tier === 'free' || amount === 0 ? 'n/a' : 'pending'

    const inserted = await query(
      `INSERT INTO signups (user_id, program, tier, is_returning, amount, payment_status, quiz_answers, batch_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        userId,
        finalProgram,
        tier,
        isReturning,
        amount,
        paymentStatus,
        sanitizedQuiz ? JSON.stringify(sanitizedQuiz) : null,
        plan.batch?.id ?? null,
      ]
    )
    const signupId = inserted.rows[0].id as string

    if (tier === 'free') {
      void notifySignupWelcome(signupId)
    } else if (amount > 0) {
      reportMetaInitiateCheckout(
        {
          signupId,
          userId,
          email: req.user?.email ?? null,
          phone: msisdn,
          name: trimmedName,
          program: finalProgram,
          tier,
          value: amount,
        },
        captureMetaContext(req)
      )
    }

    res.status(201).json({
      signupId,
      program: finalProgram,
      tier,
      amount,
      isReturning,
      phone: msisdn,
      batch: batchSummary(plan.batch),
    })
  } catch (error) {
    if (sendJoinError(res, error)) return
    console.error('Error creating signup:', error)
    res.status(500).json({ error: 'Could not complete signup. Please try again.' })
  }
}

export async function getSignupStatus(req: Request, res: Response) {
  try {
    const result = await query(
      'SELECT id, program, tier, amount, payment_status FROM signups WHERE id = $1',
      [req.params.id]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Signup not found' })
    }
    res.json(result.rows[0])
  } catch (error) {
    console.error('Error fetching signup status:', error)
    res.status(500).json({ error: 'Failed to fetch signup status' })
  }
}

export async function getAdminSignups(req: Request, res: Response) {
  try {
    const { program, tier, payment_status: paymentStatus, from, to, user } = req.query
    const conditions: string[] = []
    const params: unknown[] = []

    const addFilter = (sql: string, value: unknown) => {
      params.push(value)
      conditions.push(sql.replace('?', `$${params.length}`))
    }

    if (typeof program === 'string' && program) addFilter('s.program = ?', program)
    // One member's payments, for the link from the Users page. Anything that is not an id matches nothing.
    if (typeof user === 'string' && user) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user)) return res.json([])
      addFilter('s.user_id = ?', user)
    }
    if (typeof tier === 'string' && tier) addFilter('s.tier = ?', tier)
    if (typeof paymentStatus === 'string' && paymentStatus) {
      addFilter('s.payment_status = ?', paymentStatus)
    }
    if (typeof from === 'string' && from) addFilter('s.created_at >= ?::date', from)
    if (typeof to === 'string' && to) {
      addFilter("s.created_at < (?::date + INTERVAL '1 day')", to)
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const result = await query(
      `SELECT s.id, s.program, s.tier, s.is_returning, s.amount, s.payment_status,
              s.mpesa_receipt, s.whatsapp_sent_at, s.created_at,
              u.id AS user_id, u.name, u.phone_normalized AS phone, u.whatsapp,
              u.access_tier, u.elite_expires_at
       FROM signups s
       LEFT JOIN users u ON s.user_id = u.id
       ${where}
       ORDER BY s.created_at DESC
       LIMIT 1000`,
      params
    )
    res.json(result.rows)
  } catch (error) {
    console.error('Error fetching admin signups:', error)
    res.status(500).json({ error: 'Failed to fetch signups' })
  }
}
