import { describe, it, expect, vi, beforeEach } from 'vitest'
import crypto from 'crypto'

vi.mock('../../config/env.js', () => ({
  config: {
    paystack: {
      secretKey: 'sk_test_secret',
      publicKey: 'pk_test_public',
    },
    frontendUrl: 'https://example.com/',
  },
}))

vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}))

import axios from 'axios'
import {
  channelsForMethod,
  isPaystackMethod,
  makeSignupPaystackReference,
  toPaystackAmount,
  verifyWebhookSignature,
  initializeTransaction,
  verifyTransaction,
  paystackConfigured,
} from '../../utils/paystack.js'

const mockAxios = vi.mocked(axios)

describe('paystack utils', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('is configured when keys are present', () => {
    expect(paystackConfigured()).toBe(true)
  })

  it('maps methods to Kenya channels without Paystack M-Pesa', () => {
    expect(channelsForMethod('card')).toEqual(['card'])
    expect(channelsForMethod('airtel')).toEqual(['mobile_money'])
  })

  it('accepts only card and airtel methods', () => {
    expect(isPaystackMethod('card')).toBe(true)
    expect(isPaystackMethod('airtel')).toBe(true)
    expect(isPaystackMethod('mpesa')).toBe(false)
    expect(isPaystackMethod('')).toBe(false)
  })

  it('converts KES to Paystack cents', () => {
    expect(toPaystackAmount(3497)).toBe(349700)
    expect(toPaystackAmount(10.5)).toBe(1050)
  })

  it('builds a Paystack-safe signup reference', () => {
    const ref = makeSignupPaystackReference('11111111-2222-3333-4444-555555555555')
    expect(ref).toMatch(/^SIGNUP-11111111-2222-3333-4444-555555555555-[a-f0-9]{8}$/)
  })

  it('verifies webhook HMAC-SHA512 signatures', () => {
    const body = Buffer.from(JSON.stringify({ event: 'charge.success' }))
    const signature = crypto.createHmac('sha512', 'sk_test_secret').update(body).digest('hex')
    expect(verifyWebhookSignature(body, signature)).toBe(true)
    expect(verifyWebhookSignature(body, 'bad')).toBe(false)
    expect(verifyWebhookSignature(body, undefined)).toBe(false)
  })

  it('initializes a transaction and returns access details', async () => {
    mockAxios.post.mockResolvedValue({
      data: {
        status: true,
        data: {
          authorization_url: 'https://checkout.paystack.com/abc',
          access_code: 'access_abc',
          reference: 'SIGNUP-1-ref',
        },
      },
    } as never)

    const result = await initializeTransaction({
      email: 'a@b.com',
      amountKes: 100,
      reference: 'SIGNUP-1-ref',
      callbackUrl: 'https://example.com/find-my-program/start?paystack_ref=SIGNUP-1-ref',
      metadata: { signupId: '1' },
      channels: ['card'],
    })

    expect(result).toEqual({
      authorizationUrl: 'https://checkout.paystack.com/abc',
      accessCode: 'access_abc',
      reference: 'SIGNUP-1-ref',
    })
    expect(mockAxios.post).toHaveBeenCalledWith(
      'https://api.paystack.co/transaction/initialize',
      expect.objectContaining({
        email: 'a@b.com',
        amount: 10000,
        currency: 'KES',
        channels: ['card'],
      }),
      expect.any(Object)
    )
  })

  it('verifies a successful transaction', async () => {
    mockAxios.get.mockResolvedValue({
      data: {
        status: true,
        data: {
          status: 'success',
          amount: 10000,
          currency: 'KES',
          reference: 'SIGNUP-1-ref',
          paid_at: '2026-01-01T00:00:00.000Z',
          channel: 'card',
          id: 99,
          metadata: { signupId: '1' },
        },
      },
    } as never)

    const result = await verifyTransaction('SIGNUP-1-ref')
    expect(result?.status).toBe('success')
    expect(result?.amount).toBe(10000)
    expect(result?.receipt).toBe('99')
  })
})
