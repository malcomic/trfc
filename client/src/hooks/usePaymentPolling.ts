import { useEffect, useState } from 'react'
import { checkPaymentStatus } from '../api/payments'
import { classifyPaymentStatus } from '../utils/paymentPollStatus'

export type PaymentPollStatus = 'pending' | 'success' | 'failed'

const MAX_ATTEMPTS = 100
const POLL_INTERVAL_MS = 3000

export interface PaymentPollingMessages {
  rejected?: string
  timeout?: string
  unreachable?: string
}

const DEFAULT_MESSAGES: Required<PaymentPollingMessages> = {
  rejected: 'Payment was rejected. Please try again.',
  timeout:
    'Payment confirmation timeout. If M-Pesa deducted your money, close this and check your ticket confirmation page.',
  unreachable: 'Unable to verify payment status. Please check M-Pesa.',
}

export function usePaymentPolling(
  checkoutRequestId: string | null | undefined,
  enabled: boolean,
  messages: PaymentPollingMessages = {}
) {
  const [status, setStatus] = useState<PaymentPollStatus>('pending')
  const [error, setError] = useState('')
  const [attempts, setAttempts] = useState(0)
  const msgs = { ...DEFAULT_MESSAGES, ...messages }

  useEffect(() => {
    setStatus('pending')
    setError('')
    setAttempts(0)
  }, [checkoutRequestId])

  useEffect(() => {
    if (!enabled || !checkoutRequestId || status !== 'pending') return

    const checkStatus = async () => {
      try {
        const result = await checkPaymentStatus(checkoutRequestId)
        const outcome = classifyPaymentStatus(result as Record<string, unknown>)

        if (outcome === 'success') {
          setStatus('success')
          return
        }
        if (outcome === 'failed') {
          setError(msgs.rejected)
          setStatus('failed')
          return
        }
        if (attempts < MAX_ATTEMPTS) {
          setAttempts((prev) => prev + 1)
        } else {
          setError(msgs.timeout)
          setStatus('failed')
        }
      } catch {
        if (attempts < MAX_ATTEMPTS) {
          setAttempts((prev) => prev + 1)
        } else {
          setError(msgs.unreachable)
          setStatus('failed')
        }
      }
    }

    const timer = setTimeout(() => {
      void checkStatus()
    }, attempts === 0 ? 1000 : POLL_INTERVAL_MS)

    return () => clearTimeout(timer)
  }, [enabled, checkoutRequestId, attempts, status])

  return { status, error }
}
