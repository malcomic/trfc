/** Known M-Pesa STK ResultCodes that mean the payment will not complete. */
const TERMINAL_FAILURE_CODES = new Set([
  '1',
  '-1',
  '1032', // cancelled by user (also used by our pendingResponse — see payment_status)
  '1037', // timeout / user unreachable
  '2001', // wrong PIN
  '1001', // unable to lock subscriber
])

export type PaymentOutcome = 'pending' | 'success' | 'failed'

/**
 * Classify a /payments/status payload.
 * Never treat ResponseCode as payment success — that only means the query was accepted.
 */
export function classifyPaymentStatus(result: Record<string, unknown>): PaymentOutcome {
  if (isPaymentSuccess(result)) return 'success'
  if (isPaymentFailed(result)) return 'failed'
  return 'pending'
}

export function isPaymentSuccess(result: Record<string, unknown>): boolean {
  if (result.payment_status === 'paid') return true
  const resultCode = result.ResultCode ?? result.resultCode
  return resultCode === '0' || resultCode === 0
}

export function isPaymentFailed(result: Record<string, unknown>): boolean {
  // Server pending shape uses ResultCode 1032 with payment_status pending — keep polling.
  if (result.payment_status === 'pending') return false
  if (result.payment_status === 'failed') return true

  const resultCode = result.ResultCode ?? result.resultCode
  if (resultCode === undefined || resultCode === null || resultCode === '') return false
  return TERMINAL_FAILURE_CODES.has(String(resultCode))
}
