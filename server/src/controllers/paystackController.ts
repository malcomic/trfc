import { Request, Response } from 'express'
import { config } from '../config/env.js'
import { query } from '../config/db.js'
import {
  activateSignup,
  notifyPaidSignupsByCheckoutId,
} from '../utils/signupActivation.js'
import { captureMetaContext, reportMetaPurchase, saveMetaContext } from '../utils/metaConversions.js'
import {
  channelsForMethod,
  initializeTransaction,
  isPaystackMethod,
  makeSignupPaystackReference,
  paystackConfigured,
  toPaystackAmount,
  verifyTransaction,
  verifyWebhookSignature,
  type PaystackMethod,
} from '../utils/paystack.js'

function frontendBase(): string {
  return (config.frontendUrl || 'https://www.thikaroadfitnesscommunity.co.ke').replace(/\/+$/, '')
}

async function fillEmptyEmail(userId: string, email: string) {
  const trimmed = email.trim().toLowerCase()
  if (!trimmed || !trimmed.includes('@')) return
  await query(
    `UPDATE users SET email = $1 WHERE id = $2 AND (email IS NULL OR TRIM(email) = '')`,
    [trimmed, userId]
  )
}

async function resolvePayEmail(
  userId: string,
  bodyEmail: unknown
): Promise<string | null> {
  const fromBody = typeof bodyEmail === 'string' ? bodyEmail.trim().toLowerCase() : ''
  if (fromBody.includes('@')) {
    await fillEmptyEmail(userId, fromBody)
    return fromBody
  }
  const row = await query(`SELECT email FROM users WHERE id = $1`, [userId])
  const fromUser = typeof row.rows[0]?.email === 'string' ? row.rows[0].email.trim().toLowerCase() : ''
  return fromUser.includes('@') ? fromUser : null
}

/**
 * Fulfills a Paystack-paid signup once. Safe to call from webhook and verify.
 * Returns how many signups were newly activated.
 */
export async function fulfillPaystackSignup(opts: {
  reference: string
  signupId?: string | null
  amountCents?: number | null
  receipt?: string | null
}): Promise<{ activated: number; signupId: string | null; paymentStatus: string }> {
  let signupId = opts.signupId || null
  let row = null as
    | {
        id: string
        amount: number
        payment_status: string
        user_id: string | null
      }
    | null

  if (signupId) {
    const result = await query(
      `SELECT id, amount::float AS amount, payment_status, user_id
       FROM signups WHERE id = $1`,
      [signupId]
    )
    row = result.rows[0] || null
  }
  if (!row) {
    const result = await query(
      `SELECT id, amount::float AS amount, payment_status, user_id
       FROM signups
       WHERE checkout_request_id = $1 AND payment_provider = 'paystack'
       ORDER BY created_at DESC
       LIMIT 1`,
      [opts.reference]
    )
    row = result.rows[0] || null
    signupId = row?.id || null
  }

  if (!row || !signupId) {
    return { activated: 0, signupId: null, paymentStatus: 'not_found' }
  }
  if (row.payment_status === 'paid') {
    return { activated: 0, signupId, paymentStatus: 'paid' }
  }
  if (row.payment_status !== 'pending') {
    return { activated: 0, signupId, paymentStatus: row.payment_status }
  }

  if (opts.amountCents != null && Number.isFinite(opts.amountCents)) {
    const expected = toPaystackAmount(Number(row.amount))
    if (expected > 0 && Math.round(opts.amountCents) !== expected) {
      console.error(
        `Paystack amount mismatch for signup ${signupId}: expected ${expected}, got ${opts.amountCents}`
      )
      return { activated: 0, signupId, paymentStatus: 'amount_mismatch' }
    }
  }

  // Ensure the reference is stored before activation (verify path may race webhook).
  await query(
    `UPDATE signups
     SET checkout_request_id = $1, payment_provider = 'paystack'
     WHERE id = $2 AND payment_status = 'pending'`,
    [opts.reference, signupId]
  )

  const activated = await activateSignup(signupId, opts.reference, opts.receipt || null)
  if (activated > 0) {
    void notifyPaidSignupsByCheckoutId(opts.reference)
    reportMetaPurchase(opts.reference)
  }
  return {
    activated,
    signupId,
    paymentStatus: activated > 0 ? 'paid' : 'pending',
  }
}

export async function initializePaystack(req: Request, res: Response) {
  try {
    const userId = req.user?.id
    if (!userId) return res.status(401).json({ error: 'Unauthorized' })
    if (!paystackConfigured()) {
      return res.status(503).json({ error: 'Card and Airtel payments are not available right now' })
    }

    const { signupId, method, email: bodyEmail } = req.body ?? {}
    if (typeof signupId !== 'string' || !signupId) {
      return res.status(400).json({ error: 'signupId is required' })
    }
    if (!isPaystackMethod(method)) {
      return res.status(400).json({ error: 'method must be card or airtel' })
    }

    const signupResult = await query(
      `SELECT id, amount::float AS amount, payment_status, user_id, tier
       FROM signups WHERE id = $1`,
      [signupId]
    )
    const signup = signupResult.rows[0]
    if (!signup) return res.status(404).json({ error: 'Signup not found' })
    if (signup.user_id !== userId) {
      return res.status(403).json({ error: 'This signup does not belong to you' })
    }
    if (signup.tier === 'free' || Number(signup.amount) <= 0) {
      return res.status(400).json({ error: 'This signup does not require payment' })
    }
    if (signup.payment_status === 'paid') {
      return res.status(409).json({ error: 'This signup has already been paid' })
    }
    if (signup.payment_status !== 'pending' && signup.payment_status !== 'failed') {
      return res.status(400).json({ error: 'This signup cannot be paid right now' })
    }

    const email = await resolvePayEmail(userId, bodyEmail)
    if (!email) {
      return res.status(400).json({ error: 'Add your email to pay by card or Airtel Money' })
    }

    const reference = makeSignupPaystackReference(signupId)
    const callbackUrl = `${frontendBase()}/find-my-program/start?paystack_ref=${encodeURIComponent(reference)}`
    const payMethod = method as PaystackMethod

    const init = await initializeTransaction({
      email,
      amountKes: Number(signup.amount),
      reference,
      callbackUrl,
      channels: channelsForMethod(payMethod),
      metadata: {
        signupId,
        userId,
        method: payMethod,
        custom_fields: [
          { display_name: 'Signup', variable_name: 'signup_id', value: signupId },
        ],
      },
    })

    await query(
      `UPDATE signups
       SET checkout_request_id = $1,
           payment_provider = 'paystack',
           payment_status = 'pending'
       WHERE id = $2 AND payment_status <> 'paid'`,
      [init.reference, signupId]
    )
    await saveMetaContext(init.reference, captureMetaContext(req))

    return res.json({
      publicKey: config.paystack.publicKey,
      accessCode: init.accessCode,
      authorizationUrl: init.authorizationUrl,
      reference: init.reference,
    })
  } catch (error: any) {
    const message =
      error?.response?.data?.message || error?.message || 'Could not start Paystack checkout'
    console.error('Paystack initialize failed:', message)
    return res.status(502).json({ error: 'Could not start payment. Please try again.' })
  }
}

export async function verifyPaystack(req: Request, res: Response) {
  try {
    const userId = req.user?.id
    if (!userId) return res.status(401).json({ error: 'Unauthorized' })
    if (!paystackConfigured()) {
      return res.status(503).json({ error: 'Card and Airtel payments are not available right now' })
    }

    const reference = typeof req.params.reference === 'string' ? req.params.reference.trim() : ''
    if (!reference) return res.status(400).json({ error: 'reference is required' })

    const owned = await query(
      `SELECT id, payment_status, amount::float AS amount, user_id
       FROM signups
       WHERE checkout_request_id = $1 AND payment_provider = 'paystack'`,
      [reference]
    )
    const signup = owned.rows[0]
    if (!signup) return res.status(404).json({ error: 'Payment not found' })
    if (signup.user_id !== userId) {
      return res.status(403).json({ error: 'This payment does not belong to you' })
    }

    if (signup.payment_status === 'paid') {
      return res.json({
        payment_status: 'paid',
        reference,
        signupId: signup.id,
        amount: Number(signup.amount),
      })
    }

    const verified = await verifyTransaction(reference)
    if (!verified) {
      return res.json({
        payment_status: 'pending',
        reference,
        signupId: signup.id,
        amount: Number(signup.amount),
      })
    }

    if (verified.status !== 'success') {
      return res.json({
        payment_status: verified.status === 'failed' || verified.status === 'abandoned' ? 'failed' : 'pending',
        reference,
        signupId: signup.id,
        amount: Number(signup.amount),
      })
    }

    const result = await fulfillPaystackSignup({
      reference: verified.reference,
      signupId: signup.id,
      amountCents: verified.amount,
      receipt: verified.receipt,
    })

    return res.json({
      payment_status: result.paymentStatus === 'paid' || signup.payment_status === 'paid' ? 'paid' : result.paymentStatus,
      reference,
      signupId: signup.id,
      amount: Number(signup.amount),
    })
  } catch (error: any) {
    console.error('Paystack verify failed:', error?.message || error)
    return res.status(502).json({ error: 'Could not verify payment. Please try again.' })
  }
}

export async function handlePaystackWebhook(req: Request, res: Response) {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}))
    const signature = req.headers['x-paystack-signature']
    if (typeof signature !== 'string' || !verifyWebhookSignature(rawBody, signature)) {
      return res.status(401).json({ error: 'Invalid signature' })
    }

    let event: { event?: string; data?: Record<string, any> }
    try {
      event = JSON.parse(rawBody.toString('utf8'))
    } catch {
      return res.status(400).json({ error: 'Invalid JSON' })
    }

    if (event.event !== 'charge.success') {
      return res.sendStatus(200)
    }

    const data = event.data || {}
    const reference = typeof data.reference === 'string' ? data.reference : ''
    if (!reference) return res.sendStatus(200)

    const metadata = data.metadata && typeof data.metadata === 'object' ? data.metadata : {}
    const signupId =
      typeof metadata.signupId === 'string'
        ? metadata.signupId
        : typeof metadata.signup_id === 'string'
          ? metadata.signup_id
          : null
    const receipt =
      (typeof data.receipt_number === 'string' && data.receipt_number) ||
      (data.id != null ? String(data.id) : null) ||
      reference

    await fulfillPaystackSignup({
      reference,
      signupId,
      amountCents: Number(data.amount) || null,
      receipt,
    })

    return res.sendStatus(200)
  } catch (error: any) {
    console.error('Paystack webhook failed:', error?.message || error)
    // Still 200 so Paystack does not hammer retries for app bugs; logs capture the failure.
    return res.sendStatus(200)
  }
}
