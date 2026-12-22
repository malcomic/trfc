import { describe, it, expect, vi, beforeEach } from 'vitest'
import crypto from 'crypto'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
}))

vi.mock('../../config/env.js', () => ({
  config: {
    paystack: {
      secretKey: 'sk_test_secret',
      publicKey: 'pk_test_public',
    },
    frontendUrl: 'https://example.com/',
  },
}))

vi.mock('../../utils/signupActivation.js', () => ({
  activateSignup: vi.fn(),
  notifyPaidSignupsByCheckoutId: vi.fn(),
}))

vi.mock('../../utils/metaConversions.js', () => ({
  captureMetaContext: vi.fn().mockReturnValue({}),
  saveMetaContext: vi.fn().mockResolvedValue(undefined),
  reportMetaPurchase: vi.fn(),
}))

vi.mock('../../utils/paystack.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/paystack.js')>()
  return {
    ...actual,
    paystackConfigured: vi.fn().mockReturnValue(true),
    initializeTransaction: vi.fn(),
    verifyTransaction: vi.fn(),
  }
})

import { query } from '../../config/db.js'
import { activateSignup, notifyPaidSignupsByCheckoutId } from '../../utils/signupActivation.js'
import { reportMetaPurchase, saveMetaContext } from '../../utils/metaConversions.js'
import {
  initializeTransaction,
  verifyTransaction,
  verifyWebhookSignature,
} from '../../utils/paystack.js'
import {
  fulfillPaystackSignup,
  handlePaystackWebhook,
  initializePaystack,
  verifyPaystack,
} from '../../controllers/paystackController.js'

const mockQuery = vi.mocked(query)
const mockActivate = vi.mocked(activateSignup)
const mockInit = vi.mocked(initializeTransaction)
const mockVerify = vi.mocked(verifyTransaction)

function mockRes() {
  return {
    json: vi.fn(),
    status: vi.fn().mockReturnThis(),
    sendStatus: vi.fn(),
  } as any
}

describe('paystackController', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockActivate.mockResolvedValue(1)
  })

  describe('initializePaystack', () => {
    it('rejects a signup that belongs to someone else', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 's1', amount: 1000, payment_status: 'pending', user_id: 'other', tier: 'plus' }],
      } as never)
      const res = mockRes()
      await initializePaystack(
        { body: { signupId: 's1', method: 'card' }, user: { id: 'me' } } as any,
        res
      )
      expect(res.status).toHaveBeenCalledWith(403)
    })

    it('requires email for card/airtel', async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [{ id: 's1', amount: 1000, payment_status: 'pending', user_id: 'me', tier: 'plus' }],
        } as never)
        .mockResolvedValueOnce({ rows: [{ email: null }] } as never)
      const res = mockRes()
      await initializePaystack(
        { body: { signupId: 's1', method: 'airtel' }, user: { id: 'me' } } as any,
        res
      )
      expect(res.status).toHaveBeenCalledWith(400)
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.stringMatching(/email/i) })
      )
    })

    it('initializes card with card channel and stores paystack reference', async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [{ id: 's1', amount: 3497, payment_status: 'pending', user_id: 'me', tier: 'plus' }],
        } as never)
        .mockResolvedValueOnce({ rows: [{ email: 'a@b.com' }] } as never)
        .mockResolvedValueOnce({ rows: [] } as never)
      mockInit.mockResolvedValue({
        authorizationUrl: 'https://checkout.paystack.com/x',
        accessCode: 'code',
        reference: 'SIGNUP-s1-abc',
      })

      const res = mockRes()
      await initializePaystack(
        {
          body: { signupId: 's1', method: 'card' },
          user: { id: 'me', email: 'a@b.com' },
        } as any,
        res
      )

      expect(mockInit).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'a@b.com',
          amountKes: 3497,
          channels: ['card'],
        })
      )
      expect(saveMetaContext).toHaveBeenCalled()
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          publicKey: 'pk_test_public',
          accessCode: 'code',
          reference: 'SIGNUP-s1-abc',
        })
      )
      const updateSql = String(mockQuery.mock.calls[2][0])
      expect(updateSql).toMatch(/payment_provider = 'paystack'/)
    })

    it('uses mobile_money channel for airtel', async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [{ id: 's1', amount: 1000, payment_status: 'pending', user_id: 'me', tier: 'plus' }],
        } as never)
        // fillEmptyEmail update, then signup payment_provider update
        .mockResolvedValueOnce({ rows: [] } as never)
        .mockResolvedValueOnce({ rows: [] } as never)
      mockInit.mockResolvedValue({
        authorizationUrl: 'https://checkout.paystack.com/x',
        accessCode: 'code',
        reference: 'SIGNUP-s1-xyz',
      })

      const res = mockRes()
      await initializePaystack(
        { body: { signupId: 's1', method: 'airtel', email: 'a@b.com' }, user: { id: 'me' } } as any,
        res
      )
      expect(mockInit).toHaveBeenCalledWith(expect.objectContaining({ channels: ['mobile_money'] }))
    })
  })

  describe('fulfillPaystackSignup / webhook idempotency', () => {
    it('activates a pending signup once', async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [{ id: 's1', amount: 10, payment_status: 'pending', user_id: 'u1' }],
        } as never)
        .mockResolvedValueOnce({ rows: [] } as never)

      const first = await fulfillPaystackSignup({
        reference: 'ref-1',
        signupId: 's1',
        amountCents: 1000,
        receipt: 'rcpt',
      })
      expect(first.activated).toBe(1)
      expect(mockActivate).toHaveBeenCalledWith('s1', 'ref-1', 'rcpt')
      expect(notifyPaidSignupsByCheckoutId).toHaveBeenCalledWith('ref-1')
      expect(reportMetaPurchase).toHaveBeenCalledWith('ref-1')
    })

    it('does not double-activate an already paid signup', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 's1', amount: 10, payment_status: 'paid', user_id: 'u1' }],
      } as never)

      const second = await fulfillPaystackSignup({
        reference: 'ref-1',
        signupId: 's1',
        amountCents: 1000,
        receipt: 'rcpt',
      })
      expect(second.activated).toBe(0)
      expect(mockActivate).not.toHaveBeenCalled()
    })
  })

  describe('handlePaystackWebhook', () => {
    it('rejects invalid signatures', async () => {
      const res = mockRes()
      await handlePaystackWebhook(
        {
          body: Buffer.from('{}'),
          headers: { 'x-paystack-signature': 'nope' },
        } as any,
        res
      )
      expect(res.status).toHaveBeenCalledWith(401)
    })

    it('fulfills charge.success with a valid signature', async () => {
      const payload = {
        event: 'charge.success',
        data: {
          reference: 'ref-1',
          amount: 1000,
          id: 55,
          metadata: { signupId: 's1' },
        },
      }
      const raw = Buffer.from(JSON.stringify(payload))
      const signature = crypto.createHmac('sha512', 'sk_test_secret').update(raw).digest('hex')
      expect(verifyWebhookSignature(raw, signature)).toBe(true)

      mockQuery
        .mockResolvedValueOnce({
          rows: [{ id: 's1', amount: 10, payment_status: 'pending', user_id: 'u1' }],
        } as never)
        .mockResolvedValueOnce({ rows: [] } as never)

      const res = mockRes()
      await handlePaystackWebhook(
        { body: raw, headers: { 'x-paystack-signature': signature } } as any,
        res
      )
      expect(mockActivate).toHaveBeenCalled()
      expect(res.sendStatus).toHaveBeenCalledWith(200)
    })
  })

  describe('verifyPaystack', () => {
    it('returns paid when Paystack verify succeeds', async () => {
      const pending = {
        id: 's1',
        payment_status: 'pending',
        amount: 10,
        user_id: 'me',
      }
      mockQuery
        // Ownership lookup by reference
        .mockResolvedValueOnce({ rows: [pending] } as never)
        // fulfillPaystackSignup: load by signupId
        .mockResolvedValueOnce({ rows: [pending] } as never)
        // fulfillPaystackSignup: store reference before activate
        .mockResolvedValueOnce({ rows: [] } as never)
      mockVerify.mockResolvedValue({
        status: 'success',
        amount: 1000,
        currency: 'KES',
        reference: 'ref-1',
        paidAt: null,
        channel: 'card',
        receipt: '55',
        metadata: { signupId: 's1' },
      })

      const res = mockRes()
      await verifyPaystack(
        { params: { reference: 'ref-1' }, user: { id: 'me' } } as any,
        res
      )
      expect(mockActivate).toHaveBeenCalledWith('s1', 'ref-1', '55')
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ payment_status: 'paid', signupId: 's1' })
      )
    })
  })
})
