import crypto from 'crypto'
import axios from 'axios'
import { config } from '../config/env.js'

const PAYSTACK_BASE = 'https://api.paystack.co'

export type PaystackMethod = 'card' | 'airtel'

export function paystackConfigured(): boolean {
  return Boolean(config.paystack.secretKey && config.paystack.publicKey)
}

/** Kenya: card channel, or mobile_money (Airtel Money). Never enable Paystack M-Pesa here. */
export function channelsForMethod(method: PaystackMethod): string[] {
  if (method === 'airtel') return ['mobile_money']
  return ['card']
}

export function isPaystackMethod(value: unknown): value is PaystackMethod {
  return value === 'card' || value === 'airtel'
}

/** Amount in Paystack subunits (KES cents). */
export function toPaystackAmount(amountKes: number): number {
  return Math.round(Number(amountKes) * 100)
}

export function makeSignupPaystackReference(signupId: string): string {
  const short = crypto.randomBytes(4).toString('hex')
  return `SIGNUP-${signupId}-${short}`
}

export function verifyWebhookSignature(rawBody: Buffer | string, signature: string | undefined): boolean {
  if (!signature || !config.paystack.secretKey) return false
  const hash = crypto.createHmac('sha512', config.paystack.secretKey).update(rawBody).digest('hex')
  const expected = Buffer.from(hash)
  const received = Buffer.from(signature)
  if (expected.length !== received.length) return false
  return crypto.timingSafeEqual(expected, received)
}

export interface PaystackInitResult {
  authorizationUrl: string
  accessCode: string
  reference: string
}

export async function initializeTransaction(opts: {
  email: string
  amountKes: number
  reference: string
  callbackUrl: string
  metadata: Record<string, unknown>
  channels: string[]
}): Promise<PaystackInitResult> {
  if (!config.paystack.secretKey) {
    throw new Error('Paystack is not configured')
  }
  const response = await axios.post(
    `${PAYSTACK_BASE}/transaction/initialize`,
    {
      email: opts.email,
      amount: toPaystackAmount(opts.amountKes),
      currency: 'KES',
      reference: opts.reference,
      callback_url: opts.callbackUrl,
      metadata: opts.metadata,
      channels: opts.channels,
    },
    {
      headers: {
        Authorization: `Bearer ${config.paystack.secretKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 20_000,
    }
  )
  const data = response.data?.data
  if (!response.data?.status || !data?.authorization_url || !data?.access_code) {
    throw new Error(response.data?.message || 'Paystack initialize failed')
  }
  return {
    authorizationUrl: data.authorization_url as string,
    accessCode: data.access_code as string,
    reference: (data.reference as string) || opts.reference,
  }
}

export interface PaystackVerifyResult {
  status: string
  amount: number
  currency: string
  reference: string
  paidAt: string | null
  channel: string | null
  receipt: string | null
  metadata: Record<string, unknown> | null
}

export async function verifyTransaction(reference: string): Promise<PaystackVerifyResult | null> {
  if (!config.paystack.secretKey) {
    throw new Error('Paystack is not configured')
  }
  const response = await axios.get(
    `${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${config.paystack.secretKey}` },
      timeout: 20_000,
    }
  )
  const data = response.data?.data
  if (!response.data?.status || !data) return null
  const receipt =
    (typeof data.receipt_number === 'string' && data.receipt_number) ||
    (data.id != null ? String(data.id) : null) ||
    (typeof data.reference === 'string' ? data.reference : null)
  return {
    status: String(data.status || ''),
    amount: Number(data.amount) || 0,
    currency: String(data.currency || ''),
    reference: String(data.reference || reference),
    paidAt: data.paid_at ? String(data.paid_at) : null,
    channel: data.channel ? String(data.channel) : null,
    receipt,
    metadata: data.metadata && typeof data.metadata === 'object' ? data.metadata : null,
  }
}
