import { Request, Response } from 'express'
import { query } from '../config/db.js'
import {
  clearMPesaTokenCache,
  describeMpesaError,
  getMPesaToken,
  initiateStkPush as mpesaInitiateStkPush,
  queryPaymentStatus as mpesaQueryPaymentStatus,
  parseCallbackResponse,
  STKPushResponse,
} from '../utils/mpesa.js'
import {
  logSTKInitiation,
  logCallbackProcessing,
  logPaymentStatusQuery,
  logError,
  logDuplicateCallback,
} from '../utils/paymentLogger.js'
import { sendTicketBatchEmail } from '../utils/ticketEmail.js'
import { sendMedalBatchEmail } from '../utils/medalEmail.js'
import { sendOrderConfirmationEmail } from '../utils/orderEmail.js'
import { decrementOrderStock } from '../utils/orderStock.js'
import {
  validatePaymentReference,
  markEntitiesFailedByCheckoutId,
  markEntitiesPaidByCheckoutId,
  isMpesaSuccessCode,
  isMpesaTerminalFailureCode,
  toNonSuccessStatusResponse,
} from '../utils/paymentValidation.js'
import { getLocalPaymentStatus, toStatusResponse } from '../utils/paymentStatus.js'
import { activateSignup, notifyPaidSignupsByCheckoutId } from '../utils/signupActivation.js'
import { MPESA_PHONE_ERROR, toKenyanMsisdn } from '../utils/phone.js'
import { recordCaptainCommissionsForCheckout } from '../utils/captainCommissions.js'
import { settleWalletCheckout } from '../utils/walletPayments.js'
import { MEMBERSHIP_ACCOUNT_PREFIX, settleMembershipByCheckoutId } from '../utils/membership.js'
import { captureMetaContext, reportMetaPurchase, saveMetaContext } from '../utils/metaConversions.js'
import { checkDuplicateCallback, storeCbResponse } from '../utils/idempotency.js'
import { earnFromSpend } from '../utils/rewardLedger.js'

async function awardSpendRewards(kind: 'order' | 'ticket' | 'ticket-batch', id: string) {
  try {
    if (kind === 'order') {
      const row = await query(
        `SELECT user_id, total_amount FROM orders WHERE id = $1 AND user_id IS NOT NULL`,
        [id]
      )
      if (row.rows[0]) {
        await earnFromSpend(row.rows[0].user_id, Number(row.rows[0].total_amount), `order:${id}`)
      }
      return
    }
    if (kind === 'ticket') {
      const row = await query(
        `SELECT user_id, unit_price FROM tickets WHERE id = $1 AND user_id IS NOT NULL`,
        [id]
      )
      if (row.rows[0]) {
        await earnFromSpend(row.rows[0].user_id, Number(row.rows[0].unit_price), `ticket:${id}`)
      }
      return
    }
    const rows = await query(
      `SELECT user_id, SUM(unit_price)::float AS amount
       FROM tickets WHERE purchase_batch_id = $1 AND user_id IS NOT NULL
       GROUP BY user_id`,
      [id]
    )
    for (const row of rows.rows) {
      await earnFromSpend(row.user_id, Number(row.amount), `ticket-batch:${id}:${row.user_id}`)
    }
  } catch (error: any) {
    console.error('Reward points earn failed:', error?.message || error)
  }
}

const MPESA_QUERY_GRACE_MS = 10_000
const MPESA_QUERY_INTERVAL_MS = 12_000
const MPESA_QUERY_TRACK_MS = 10 * 60_000
const mpesaQueryTimes = new Map<string, { firstSeen: number; lastQueried: number }>()

/**
 * Whether this status poll may ask Safaricom directly. The page polls every few seconds;
 * Safaricom is only asked after a short grace period and then at most once per interval.
 */
export function shouldQueryMpesa(checkoutRequestId: string, now = Date.now()): boolean {
  for (const [id, times] of mpesaQueryTimes) {
    if (now - times.firstSeen > MPESA_QUERY_TRACK_MS) mpesaQueryTimes.delete(id)
  }

  const times = mpesaQueryTimes.get(checkoutRequestId)
  if (!times) {
    mpesaQueryTimes.set(checkoutRequestId, { firstSeen: now, lastQueried: 0 })
    return false
  }
  if (now - times.firstSeen < MPESA_QUERY_GRACE_MS) return false
  if (now - times.lastQueried < MPESA_QUERY_INTERVAL_MS) return false
  times.lastQueried = now
  return true
}

export function resetMpesaQueryThrottle(): void {
  mpesaQueryTimes.clear()
}

function pendingResponse(checkoutRequestId: string) {
  return {
    ResultCode: '1032',
    ResultDesc: 'Payment still pending. Complete the M-Pesa prompt on your phone.',
    payment_status: 'pending',
    CheckoutRequestID: checkoutRequestId,
  }
}

async function maybeSendTicketEmail(checkoutRequestId: string) {
  const paidTickets = await query(
    `SELECT id FROM tickets
     WHERE checkout_request_id = $1 AND payment_status = 'paid'
     LIMIT 1`,
    [checkoutRequestId]
  )
  if (paidTickets.rows.length > 0) {
    sendTicketBatchEmail(checkoutRequestId).catch((error: Error) => {
      console.error(
        `Error sending ticket batch email for ${checkoutRequestId}: ${error.message}`
      )
    })
  }
}

async function maybeSendMedalEmail(checkoutRequestId: string) {
  const paidMedals = await query(
    `SELECT id FROM medal_purchases
     WHERE checkout_request_id = $1 AND payment_status = 'paid'
     LIMIT 1`,
    [checkoutRequestId]
  )
  if (paidMedals.rows.length > 0) {
    sendMedalBatchEmail(checkoutRequestId).catch((error: Error) => {
      console.error(
        `Error sending medal batch email for ${checkoutRequestId}: ${error.message}`
      )
    })
  }
}

async function maybeSendOrderEmails(checkoutRequestId: string) {
  const paidOrders = await query(
    `SELECT id FROM orders
     WHERE checkout_request_id = $1 AND payment_status = 'paid'
       AND email IS NOT NULL AND confirmation_email_sent_at IS NULL`,
    [checkoutRequestId]
  )
  for (const order of paidOrders.rows) {
    sendOrderConfirmationEmail(order.id).catch((error: Error) => {
      console.error(`Error sending order confirmation email for ${order.id}: ${error.message}`)
    })
  }
}

async function applyPaymentFromAccountRef(
  accountRef: string,
  checkoutRequestId: string,
  mpesaReceipt: string | null
): Promise<number> {
  if (accountRef.startsWith('TICKET-BATCH-')) {
    const batchId = accountRef.replace('TICKET-BATCH-', '')
    const result = await query(
      `UPDATE tickets SET payment_status = $1, mpesa_receipt = $2, checkout_request_id = $3
       WHERE purchase_batch_id = $4 AND payment_status IN ('pending', 'failed')`,
      ['paid', mpesaReceipt, checkoutRequestId, batchId]
    )
    if ((result.rowCount || 0) > 0) void awardSpendRewards('ticket-batch', batchId)
    return result.rowCount || 0
  }

  if (accountRef.startsWith(MEMBERSHIP_ACCOUNT_PREFIX)) {
    return settleMembershipByCheckoutId(
      checkoutRequestId,
      mpesaReceipt,
      accountRef.slice(MEMBERSHIP_ACCOUNT_PREFIX.length)
    )
  }

  if (accountRef.startsWith('MEDAL-BATCH-')) {
    const batchId = accountRef.replace('MEDAL-BATCH-', '')
    const result = await query(
      `UPDATE medal_purchases SET payment_status = $1, mpesa_receipt = $2, checkout_request_id = $3
       WHERE purchase_batch_id = $4`,
      ['paid', mpesaReceipt, checkoutRequestId, batchId]
    )
    return result.rowCount || 0
  }

  if (accountRef.startsWith('WALLET-') || accountRef.startsWith('PLAN-')) {
    return settleWalletCheckout(checkoutRequestId, mpesaReceipt)
  }

  if (accountRef.startsWith('SIGNUP-')) {
    return activateSignup(accountRef.replace('SIGNUP-', ''), checkoutRequestId, mpesaReceipt)
  }

  const dashIdx = accountRef.indexOf('-')
  if (dashIdx === -1) return 0
  const type = accountRef.slice(0, dashIdx)
  const refId = accountRef.slice(dashIdx + 1)

  if (type === 'ORDER') {
    const result = await query(
      `UPDATE orders SET payment_status = $1, mpesa_receipt = $2, checkout_request_id = $3
       WHERE id = $4 AND payment_status = 'pending'`,
      ['paid', mpesaReceipt, checkoutRequestId, refId]
    )
    if ((result.rowCount || 0) > 0) {
      await decrementOrderStock(refId)
      void awardSpendRewards('order', refId)
    }
    return result.rowCount || 0
  }
  if (type === 'TICKET') {
    const result = await query(
      'UPDATE tickets SET payment_status = $1, mpesa_receipt = $2, checkout_request_id = $3 WHERE id = $4',
      ['paid', mpesaReceipt, checkoutRequestId, refId]
    )
    if ((result.rowCount || 0) > 0) void awardSpendRewards('ticket', refId)
    return result.rowCount || 0
  }
  if (type === 'HIRE') {
    const result = await query(
      'UPDATE equipment_hire SET payment_status = $1, mpesa_receipt = $2, checkout_request_id = $3 WHERE id = $4',
      ['paid', mpesaReceipt, checkoutRequestId, refId]
    )
    return result.rowCount || 0
  }
  return 0
}

export async function initiateSTKPush(req: Request, res: Response) {
  try {
    const {
      phone,
      amount,
      orderId,
      ticketId,
      ticketBatchId,
      equipmentHireId,
      medalBatchId,
      signupId,
    } = req.body

    if (!phone || !amount) {
      logSTKInitiation(phone || 'N/A', amount || 0, orderId, ticketId, equipmentHireId, null, 'Missing required fields')
      return res.status(400).json({ error: 'Phone and amount are required' })
    }

    if (amount <= 0 || amount > 999999) {
      logSTKInitiation(phone, amount, orderId, ticketId, equipmentHireId, null, 'Invalid amount range')
      return res
        .status(400)
        .json({ error: 'Amount must be between 1 and 999999' })
    }

    let accountReference = ''
    if (orderId) {
      accountReference = `ORDER-${orderId}`
    } else if (ticketBatchId) {
      accountReference = `TICKET-BATCH-${ticketBatchId}`
    } else if (medalBatchId) {
      accountReference = `MEDAL-BATCH-${medalBatchId}`
    } else if (ticketId) {
      accountReference = `TICKET-${ticketId}`
    } else if (equipmentHireId) {
      accountReference = `HIRE-${equipmentHireId}`
    } else if (signupId) {
      accountReference = `SIGNUP-${signupId}`
    } else {
      logSTKInitiation(phone, amount, orderId, ticketId, equipmentHireId, null, 'No reference provided')
      return res
        .status(400)
        .json({
          error:
            'One of orderId, ticketBatchId, ticketId, equipmentHireId, medalBatchId, or signupId is required',
        })
    }

    const validation = await validatePaymentReference(
      orderId,
      ticketId,
      ticketBatchId,
      equipmentHireId,
      phone,
      amount,
      medalBatchId,
      signupId
    )
    if (!validation.ok) {
      logSTKInitiation(phone, amount, orderId, ticketId, equipmentHireId, null, validation.error)
      return res.status(validation.status).json({ error: validation.error })
    }

    const stkResponse = await sendStkPush(phone, amount, accountReference)

    logSTKInitiation(phone, amount, orderId, ticketId, equipmentHireId, stkResponse.ResponseCode, null)

    if (stkResponse.ResponseCode !== '0') {
      logError('STK_PUSH_FAILED', stkResponse.ResponseCode, {
        phone,
        amount,
        accountReference,
        customerMessage: stkResponse.CustomerMessage,
      })
      return res.status(400).json({
        error: stkResponse.CustomerMessage || 'Failed to initiate payment. Please try again.',
        responseCode: stkResponse.ResponseCode,
      })
    }

    const checkoutRequestId = stkResponse.CheckoutRequestID
    await saveMetaContext(checkoutRequestId, captureMetaContext(req))
    if (orderId) {
      await query(
        'UPDATE orders SET checkout_request_id = $1 WHERE id = $2',
        [checkoutRequestId, orderId]
      )
    } else if (ticketBatchId) {
      await query(
        'UPDATE tickets SET checkout_request_id = $1, payment_provider = $2 WHERE purchase_batch_id = $3',
        [checkoutRequestId, 'mpesa', ticketBatchId]
      )
    } else if (medalBatchId) {
      await query(
        'UPDATE medal_purchases SET checkout_request_id = $1, payment_provider = $2 WHERE purchase_batch_id = $3',
        [checkoutRequestId, 'mpesa', medalBatchId]
      )
    } else if (ticketId) {
      await query(
        'UPDATE tickets SET checkout_request_id = $1, payment_provider = $2 WHERE id = $3',
        [checkoutRequestId, 'mpesa', ticketId]
      )
    } else if (equipmentHireId) {
      await query(
        'UPDATE equipment_hire SET checkout_request_id = $1 WHERE id = $2',
        [checkoutRequestId, equipmentHireId]
      )
    } else if (signupId) {
      // A retry after a failed or cancelled prompt resets the signup to pending
      await query(
        `UPDATE signups
         SET checkout_request_id = $1, payment_provider = 'mpesa', payment_status = 'pending'
         WHERE id = $2 AND payment_status <> 'paid'`,
        [checkoutRequestId, signupId]
      )
    }

    res.json({
      checkoutRequestId: stkResponse.CheckoutRequestID,
      merchantRequestId: stkResponse.MerchantRequestID,
      responseCode: stkResponse.ResponseCode,
      customerMessage: stkResponse.CustomerMessage,
    })
  } catch (error: any) {
    console.error('Error initiating STK push:', describeMpesaError(error))
    if (error?.response?.status === 401) clearMPesaTokenCache()
    logError('STK_PUSH_EXCEPTION', describeMpesaError(error), { phone: req.body.phone })
    res.status(500).json({ error: stkErrorMessage(error) })
  }
}

/** Sends an STK push, retrying up to twice when Safaricom times out. */
export async function sendStkPush(phone: string, amount: number, accountReference: string): Promise<STKPushResponse> {
  const msisdn = toKenyanMsisdn(phone)
  if (!msisdn) throw new InvalidMpesaPhoneError()
  const token = await getMPesaToken()
  const maxRetries = 2
  for (let attempt = 0; ; attempt++) {
    try {
      return await Promise.race([
        mpesaInitiateStkPush(msisdn, amount, accountReference, `TRFC Payment for ${accountReference}`, token),
        new Promise<STKPushResponse>((_, reject) =>
          setTimeout(() => reject(new Error('STK Push request timeout')), 30000)
        ),
      ])
    } catch (error: any) {
      if (attempt >= maxRetries || error.message !== 'STK Push request timeout') throw error
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)))
    }
  }
}

export class InvalidMpesaPhoneError extends Error {
  constructor() {
    super(MPESA_PHONE_ERROR)
  }
}

export function stkErrorMessage(error: any): string {
  if (error instanceof InvalidMpesaPhoneError) return error.message
  if (error?.message === 'STK Push request timeout') {
    return 'Payment request timeout. M-Pesa service is currently busy. Please try again.'
  }
  if (error?.response?.status === 401) return 'Authentication failed with M-Pesa service. Please try again.'
  if (error?.response?.status === 503) return 'M-Pesa service is temporarily unavailable. Please try again later.'
  if (error?.code === 'ECONNREFUSED') {
    return 'Unable to connect to M-Pesa service. Please check your internet connection and try again.'
  }
  return 'Failed to initiate payment'
}

export async function handleCallback(req: Request, res: Response) {
  try {
    const payload = req.body

    const callback = parseCallbackResponse(payload)

    const checkoutRequestId = callback.checkoutRequestId

    if (callback.resultCode !== 0) {
      await markEntitiesFailedByCheckoutId(checkoutRequestId)
      logCallbackProcessing(
        checkoutRequestId,
        'FAILED',
        null,
        0,
        callback.resultDesc
      )
      return res.json({ ResultCode: 0, ResultDesc: 'Received' })
    }

    const mpesaReceipt = callback.mpesaReceiptNumber

    if (await checkDuplicateCallback(checkoutRequestId)) {
      logDuplicateCallback(checkoutRequestId)
      return res.json({ ResultCode: 0, ResultDesc: 'Received' })
    }

    await storeCbResponse(
      checkoutRequestId,
      mpesaReceipt || null,
      callback.merchantRequestId,
      payload,
      'paid'
    )

    const metadataItems = payload.Body?.stkCallback?.CallbackMetadata?.Item
    const accountRefMatch = Array.isArray(metadataItems)
      ? metadataItems.find((item: any) => item.Name === 'AccountReference')?.Value
      : metadataItems?.Name === 'AccountReference'
        ? metadataItems.Value
        : undefined

    let updateCount = 0

    if (accountRefMatch) {
      updateCount = await applyPaymentFromAccountRef(
        String(accountRefMatch),
        checkoutRequestId,
        mpesaReceipt || null
      )
    }
    if (updateCount === 0) {
      updateCount = await markEntitiesPaidByCheckoutId(
        checkoutRequestId,
        mpesaReceipt || null
      )
      const paidOrders = await query(
        `SELECT id FROM orders
         WHERE checkout_request_id = $1 AND payment_status = 'paid'`,
        [checkoutRequestId]
      )
      for (const order of paidOrders.rows) {
        await decrementOrderStock(order.id)
      }
    }

    if (updateCount > 0) {
      await maybeSendTicketEmail(checkoutRequestId)
      await maybeSendMedalEmail(checkoutRequestId)
      await maybeSendOrderEmails(checkoutRequestId)
      await notifyPaidSignupsByCheckoutId(checkoutRequestId)
      await recordCaptainCommissionsForCheckout(checkoutRequestId)
      reportMetaPurchase(checkoutRequestId)
    }

    logCallbackProcessing(
      checkoutRequestId,
      'SUCCESS',
      mpesaReceipt || null,
      updateCount,
      null
    )

    res.json({ ResultCode: 0, ResultDesc: 'Received' })
  } catch (error) {
    console.error('Error handling callback:', error)
    logError('CALLBACK_PROCESSING_ERROR', String(error), { payload: req.body })
    res.status(500).json({ error: 'Failed to process callback' })
  }
}

export async function queryPaymentStatus(req: Request, res: Response) {
  try {
    const { checkoutRequestId } = req.params

    if (!checkoutRequestId) {
      logError('STATUS_QUERY_ERROR', 'Missing checkoutRequestId', {})
      return res.status(400).json({ error: 'checkoutRequestId is required' })
    }

    let localStatus = null
    try {
      localStatus = await getLocalPaymentStatus(checkoutRequestId)
    } catch (dbError) {
      console.error('Local payment status lookup failed:', dbError)
      logError('STATUS_QUERY_DB_FALLBACK', String(dbError), { checkoutRequestId })
    }

    if (localStatus && localStatus.payment_status !== 'pending') {
      const response = toStatusResponse(localStatus, checkoutRequestId)
      logPaymentStatusQuery(checkoutRequestId, String(response.ResultCode), 'local_db')
      return res.json(response)
    }

    if (!shouldQueryMpesa(checkoutRequestId)) {
      return res.json(pendingResponse(checkoutRequestId))
    }

    try {
      const token = await getMPesaToken()
      const statusResponse = await mpesaQueryPaymentStatus(checkoutRequestId, token)
      const resultCode = statusResponse.ResultCode ?? statusResponse.resultCode
      logPaymentStatusQuery(checkoutRequestId, resultCode, null)

      if (isMpesaSuccessCode(resultCode)) {
        const mpesaReceipt =
          statusResponse.MpesaReceiptNumber ??
          statusResponse.mpesaReceiptNumber ??
          null
        const updateCount = await markEntitiesPaidByCheckoutId(checkoutRequestId, mpesaReceipt)
        const paidOrders = await query(
          `SELECT id FROM orders
           WHERE checkout_request_id = $1 AND payment_status = 'paid'`,
          [checkoutRequestId]
        )
        for (const order of paidOrders.rows) {
          await decrementOrderStock(order.id)
        }

        if (updateCount > 0) {
          await maybeSendTicketEmail(checkoutRequestId)
          await maybeSendMedalEmail(checkoutRequestId)
          await maybeSendOrderEmails(checkoutRequestId)
          await notifyPaidSignupsByCheckoutId(checkoutRequestId)
          reportMetaPurchase(checkoutRequestId)
        }

        return res.json({
          ...statusResponse,
          ResultCode: 0,
          payment_status: 'paid',
          MpesaReceiptNumber: mpesaReceipt,
          CheckoutRequestID: checkoutRequestId,
        })
      }

      if (isMpesaTerminalFailureCode(resultCode)) {
        await markEntitiesFailedByCheckoutId(checkoutRequestId)
      }

      return res.json(
        toNonSuccessStatusResponse(
          checkoutRequestId,
          resultCode,
          statusResponse.ResultDesc ?? statusResponse.resultDesc
        )
      )
    } catch (mpesaError: unknown) {
      const err = mpesaError as { response?: { status?: number; data?: unknown }; message?: string }
      if (err.response?.status === 401) clearMPesaTokenCache()
      const mpesaData = err.response?.data
      if (
        mpesaData &&
        typeof mpesaData === 'object' &&
        ('ResultCode' in mpesaData || 'resultCode' in mpesaData)
      ) {
        const body = mpesaData as Record<string, unknown>
        const errCode = body.ResultCode ?? body.resultCode
        logPaymentStatusQuery(
          checkoutRequestId,
          String(errCode ?? ''),
          'mpesa_error_body'
        )
        if (isMpesaTerminalFailureCode(errCode)) {
          await markEntitiesFailedByCheckoutId(checkoutRequestId)
        }
        return res.json(
          toNonSuccessStatusResponse(checkoutRequestId, errCode, body.ResultDesc ?? body.resultDesc)
        )
      }

      const description = describeMpesaError(mpesaError)
      console.error('M-Pesa status query failed, returning pending:', description)
      logError('STATUS_QUERY_MPESA_FALLBACK', description, { checkoutRequestId })

      return res.json(pendingResponse(checkoutRequestId))
    }
  } catch (error) {
    console.error('Error querying payment status:', describeMpesaError(error))
    logError('STATUS_QUERY_EXCEPTION', describeMpesaError(error), { checkoutRequestId: req.params.checkoutRequestId })
    return res.json(pendingResponse(req.params.checkoutRequestId))
  }
}

export async function getPaymentHistory(req: Request, res: Response) {
  try {
    const userId = req.user?.id

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const orderPayments = await query(
      `SELECT
        id, 'order' as type, total_amount as amount, payment_status,
        mpesa_receipt, checkout_request_id, created_at
       FROM orders
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    )

    const ticketPayments = await query(
      `SELECT
        id, 'ticket' as type, NULL as amount, payment_status,
        mpesa_receipt, checkout_request_id, created_at
       FROM tickets
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    )

    const equipmentPayments = await query(
      `SELECT
        id, 'equipment_hire' as type, total_cost as amount, payment_status,
        mpesa_receipt, checkout_request_id, created_at
       FROM equipment_hire
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    )

    const medalPayments = await query(
      `SELECT
        p.id, 'medal' as type, o.price as amount, p.payment_status,
        p.mpesa_receipt, p.checkout_request_id, p.created_at
       FROM medal_purchases p
       JOIN medal_options o ON p.medal_option_id = o.id
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC`,
      [userId]
    )

    const walletPayments = await query(
      `SELECT
        id, 'wallet' as type, type as wallet_type,
        COALESCE(mpesa_amount, ABS(amount))::float as amount,
        amount::float as wallet_amount,
        CASE status WHEN 'completed' THEN 'paid' ELSE status END as payment_status,
        mpesa_receipt, checkout_request_id, note, created_at
       FROM wallet_transactions
       WHERE user_id = $1 AND NOT (status = 'failed' AND type <> 'topup')
       ORDER BY created_at DESC`,
      [userId]
    )

    const programPayments = await query(
      `SELECT
        s.id, 'program' as type, s.amount, s.payment_status,
        s.mpesa_receipt, s.checkout_request_id, s.created_at,
        s.program, p.name as program_name
       FROM signups s
       LEFT JOIN programs p ON p.id = s.program
       WHERE s.user_id = $1
         AND s.payment_status IN ('pending', 'paid', 'failed')
         AND s.amount > 0
       ORDER BY s.created_at DESC`,
      [userId]
    )

    const allPayments = [
      ...orderPayments.rows,
      ...ticketPayments.rows,
      ...equipmentPayments.rows,
      ...medalPayments.rows,
      ...walletPayments.rows,
      ...programPayments.rows,
    ].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )

    res.json(allPayments)
  } catch (error) {
    console.error('Error fetching payment history:', error)
    res.status(500).json({ error: 'Failed to fetch payment history' })
  }
}
