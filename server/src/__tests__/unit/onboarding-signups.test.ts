import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

vi.mock('../../utils/whatsapp.js', () => ({
  sendSignupWelcome: vi.fn().mockResolvedValue(true),
  isWhatsAppConfigured: vi.fn().mockReturnValue(true),
}))

vi.mock('../../utils/programCatalog.js', () => ({
  findProgram: vi.fn(),
  getPublishedContent: vi.fn(),
}))

vi.mock('../../utils/coachWelcome.js', () => ({ sendWelcomeMessage: vi.fn().mockResolvedValue(true) }))

vi.mock('../../utils/captainCommissions.js', () => ({
  recordCaptainCommission: vi.fn().mockResolvedValue(true),
}))

vi.mock('../../utils/programJoin.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/programJoin.js')>()),
  planJoin: vi.fn(),
}))

import { query } from '../../config/db.js'
import { recordCaptainCommission } from '../../utils/captainCommissions.js'
import { sendWelcomeMessage } from '../../utils/coachWelcome.js'
import { planJoin } from '../../utils/programJoin.js'
import { toKenyanMsisdn, phonesMatch } from '../../utils/phone.js'
import { priceFor, resolveProgram, PRICES } from '../../config/onboarding.js'
import { createSignup } from '../../controllers/signupsController.js'
import { validatePaymentReference } from '../../utils/paymentValidation.js'
import { activateSignup, activateSignupsByCheckoutId } from '../../utils/signupActivation.js'
import { findProgram, getPublishedContent } from '../../utils/programCatalog.js'

const mockQuery = vi.mocked(query)

function mockRes() {
  return { json: vi.fn(), status: vi.fn().mockReturnThis() } as any
}

function authReq(body: Record<string, unknown>, userId = 'auth-user-1') {
  return { body, user: { id: userId } } as any
}

function sqlCalls(): string[] {
  return mockQuery.mock.calls.map((call) => String(call[0]))
}

describe('toKenyanMsisdn', () => {
  it.each([
    ['0712345678', '254712345678'],
    ['0712 345 678', '254712345678'],
    ['+254712345678', '254712345678'],
    ['254712345678', '254712345678'],
    ['712345678', '254712345678'],
    ['0112345678', '254112345678'],
  ])('normalises %s', (input, expected) => {
    expect(toKenyanMsisdn(input)).toBe(expected)
  })

  it.each(['', '12345', '0812345678', '25471234567', 'abc'])('rejects %s', (input) => {
    expect(toKenyanMsisdn(input)).toBeNull()
  })

  it('phonesMatch treats local and international forms as equal', () => {
    expect(phonesMatch('0712345678', '254712345678')).toBe(true)
    expect(phonesMatch('0712345678', '254712345679')).toBe(false)
  })
})

describe('onboarding pricing rules', () => {
  it('free never unlocks a paid program', () => {
    expect(resolveProgram('fat_loss', 'free')).toBe('foundations')
    expect(resolveProgram('endurance', 'free')).toBe('foundations')
    expect(resolveProgram('hiking', 'free')).toBe('foundations')
    expect(resolveProgram('foundations', 'free')).toBe('foundations')
  })

  it('paid tiers keep the matched program', () => {
    expect(resolveProgram('hiking', 'plus')).toBe('hiking')
    expect(resolveProgram('endurance', 'elite')).toBe('endurance')
  })

  it('prices by tier and returning status', () => {
    expect(priceFor('free', true)).toBe(0)
    expect(priceFor('plus', true)).toBe(PRICES.plusReturning)
    expect(priceFor('plus', false)).toBe(PRICES.plusNew)
    expect(priceFor('elite', false)).toBe(PRICES.elite)
    expect(priceFor('elite', true)).toBe(PRICES.elite)
  })
})

describe('createSignup', () => {
  beforeEach(() => {
    mockQuery.mockReset()
    vi.mocked(findProgram).mockReset()
    vi.mocked(getPublishedContent).mockReset()
    vi.mocked(planJoin).mockReset()
    vi.mocked(planJoin).mockResolvedValue({ gender: 'woman', batch: null, alreadyEnrolled: false })
  })

  it('rejects when unauthenticated', async () => {
    const res = mockRes()
    await createSignup(
      { body: { name: 'A', phone: '0712345678', program: 'foundations', tier: 'free' } } as any,
      res
    )
    expect(res.status).toHaveBeenCalledWith(401)
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('passes the chosen gender and quiz answers to the join check and stores the batch', async () => {
    vi.mocked(findProgram).mockResolvedValue({
      id: 'hiking',
      slug: 'hiking',
      name: 'Hiking',
      status: 'published',
      is_core: true,
      sort_order: 4,
    } as any)
    vi.mocked(getPublishedContent).mockResolvedValue({ page: { price: 997 } } as any)
    vi.mocked(planJoin).mockResolvedValue({
      gender: 'man',
      batch: {
        id: 'b-1',
        name: 'January',
        startDate: '2027-01-09',
        enrolClosesOn: '2027-01-02',
        graduationDate: null,
        programId: 'hiking',
        status: 'scheduled',
        placesLimit: 100,
        weekOpens: [],
      },
      alreadyEnrolled: false,
    })
    mockQuery
      .mockResolvedValueOnce({ rows: [{ phone_normalized: '254712345678', whatsapp: '254712345678' }] } as any)
      .mockResolvedValueOnce({ rows: [{ id: 'signup-9' }] } as any)
      .mockResolvedValue({ rows: [] } as any)

    const res = mockRes()
    await createSignup(
      authReq({ name: 'Joe', phone: '0712345678', program: 'hiking', tier: 'plus', gender: 'man' }),
      res
    )

    expect(vi.mocked(planJoin)).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'auth-user-1', gender: 'man' })
    )
    const signupInsert = mockQuery.mock.calls.find((call) => String(call[0]).includes('INSERT INTO signups'))
    expect(String(signupInsert?.[0])).toContain('batch_id')
    expect(signupInsert?.[1]).toEqual(expect.arrayContaining(['b-1']))
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ batch: expect.objectContaining({ id: 'b-1', startDate: '2027-01-09' }) })
    )
  })

  it('rejects an invalid phone number', async () => {
    const res = mockRes()
    await createSignup(authReq({ name: 'A', phone: '123', program: 'foundations', tier: 'free' }), res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('forces Foundations when Free is chosen for a paid program and uses the JWT user', async () => {
    vi.mocked(findProgram).mockResolvedValue({
      id: 'hiking',
      slug: 'hiking',
      name: 'Hiking',
      status: 'published',
      is_core: true,
      sort_order: 4,
    } as any)
    vi.mocked(getPublishedContent).mockResolvedValue({ page: { price: 997 } } as any)
    mockQuery
      .mockResolvedValueOnce({ rows: [{ phone_normalized: null, whatsapp: null }] } as any) // fillEmptyPhone lookup
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as any) // fill phone update
      .mockResolvedValueOnce({ rows: [{ id: 'signup-1' }] } as any) // signup insert
      .mockResolvedValue({ rows: [] } as any) // welcome notification lookups

    const res = mockRes()
    await createSignup(
      authReq({ name: 'Jane', phone: '0712345678', whatsapp: '', program: 'hiking', tier: 'free' }),
      res
    )

    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        signupId: 'signup-1',
        program: 'foundations',
        tier: 'free',
        amount: 0,
        isReturning: true,
        phone: '254712345678',
      })
    )
    const signupInsert = mockQuery.mock.calls.find((call) => String(call[0]).includes('INSERT INTO signups'))
    expect(signupInsert?.[1]).toEqual(
      expect.arrayContaining(['auth-user-1', 'foundations', 'free', true, 0, 'n/a'])
    )
    expect(sqlCalls().some((sql) => sql.includes('INSERT INTO users'))).toBe(false)
  })

  it('charges the catalog price for the authenticated user without creating a soft account', async () => {
    vi.mocked(findProgram).mockResolvedValue({
      id: 'fat_loss',
      slug: 'fat-loss',
      name: 'Fat Loss',
      status: 'published',
      is_core: true,
      sort_order: 2,
    } as any)
    vi.mocked(getPublishedContent).mockResolvedValue({ page: { price: 3497 } } as any)
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ phone_normalized: '254700000000', whatsapp: '254700000000' }],
      } as any)
      .mockResolvedValueOnce({ rows: [{ id: 'signup-2' }] } as any)

    const res = mockRes()
    await createSignup(
      authReq(
        { name: 'Old', phone: '+254712345678', program: 'fat_loss', tier: 'plus' },
        'real-member'
      ),
      res
    )

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 3497,
        isReturning: true,
        program: 'fat_loss',
        tier: 'plus',
      })
    )
    const signupInsert = mockQuery.mock.calls.find((call) => String(call[0]).includes('INSERT INTO signups'))
    expect(signupInsert?.[1]?.[0]).toBe('real-member')
    expect(sqlCalls().some((sql) => sql.includes('INSERT INTO users'))).toBe(false)
    expect(sqlCalls().some((sql) => sql.includes('UPDATE users') && sql.includes('phone_normalized'))).toBe(
      false
    )
  })

  it('fills an empty account phone from the checkout MSISDN', async () => {
    vi.mocked(findProgram).mockResolvedValue({
      id: 'endurance',
      slug: 'endurance',
      name: 'Endurance',
      status: 'published',
      is_core: true,
      sort_order: 3,
    } as any)
    vi.mocked(getPublishedContent).mockResolvedValue({ page: { price: 1697 } } as any)
    mockQuery
      .mockResolvedValueOnce({ rows: [{ phone_normalized: null, whatsapp: null }] } as any)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as any)
      .mockResolvedValueOnce({ rows: [{ id: 'signup-3' }] } as any)

    const res = mockRes()
    await createSignup(
      authReq({ name: 'New', phone: '0722000111', program: 'endurance', tier: 'plus' }),
      res
    )

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ amount: 1697, isReturning: true }))
    const phoneUpdate = mockQuery.mock.calls.find(
      (call) => String(call[0]).includes('UPDATE users') && String(call[0]).includes('phone_normalized')
    )
    expect(phoneUpdate?.[1]).toEqual(['254722000111', '254722000111', 'auth-user-1'])
  })
})

describe('validatePaymentReference for signups', () => {
  beforeEach(() => {
    mockQuery.mockReset()
  })

  const signupRow = (overrides: Record<string, unknown> = {}) => ({
    rows: [
      {
        amount: 497,
        tier: 'plus',
        payment_status: 'pending',
        ...overrides,
      },
    ],
  })

  it('accepts a matching amount regardless of STK phone', async () => {
    mockQuery.mockResolvedValueOnce(signupRow() as any)
    const result = await validatePaymentReference(
      undefined,
      undefined,
      undefined,
      undefined,
      '254712345678',
      497,
      undefined,
      'signup-1'
    )
    expect(result).toEqual({ ok: true })
  })

  it('accepts when STK phone differs from the account phone', async () => {
    mockQuery.mockResolvedValueOnce(signupRow() as any)
    const result = await validatePaymentReference(
      undefined,
      undefined,
      undefined,
      undefined,
      '254799999999',
      497,
      undefined,
      'signup-1'
    )
    expect(result).toEqual({ ok: true })
  })

  it('rejects an amount that differs from the stored signup price', async () => {
    mockQuery.mockResolvedValueOnce(signupRow() as any)
    const result = await validatePaymentReference(
      undefined,
      undefined,
      undefined,
      undefined,
      '254712345678',
      197,
      undefined,
      'signup-1'
    )
    expect(result).toMatchObject({ ok: false, status: 400 })
  })

  it('rejects free signups', async () => {
    mockQuery.mockResolvedValueOnce(signupRow({ tier: 'free', amount: 0 }) as any)
    const result = await validatePaymentReference(
      undefined,
      undefined,
      undefined,
      undefined,
      '254712345678',
      1,
      undefined,
      'signup-1'
    )
    expect(result).toMatchObject({ ok: false, status: 400 })
  })

  it('rejects already-paid signups', async () => {
    mockQuery.mockResolvedValueOnce(signupRow({ payment_status: 'paid' }) as any)
    const result = await validatePaymentReference(
      undefined,
      undefined,
      undefined,
      undefined,
      '254712345678',
      497,
      undefined,
      'signup-1'
    )
    expect(result).toMatchObject({ ok: false, status: 409 })
  })
})

describe('signup activation', () => {
  beforeEach(() => {
    mockQuery.mockReset()
    vi.mocked(sendWelcomeMessage).mockClear()
    vi.mocked(recordCaptainCommission).mockClear()
  })

  function mockPaidSignup(row: Record<string, unknown>) {
    mockQuery
      .mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as any) // grantTier
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as any) // enrollments
      .mockResolvedValueOnce({ rows: [{ email: 'a@b.com' }] } as any) // finder email
  }

  it('sends the coach welcome message when the paid member is enrolled', async () => {
    mockPaidSignup({ user_id: 'user-1', tier: 'plus', program: 'fat_loss', amount: 497, quiz_answers: null })

    await activateSignup('signup-1', 'chk-1', 'RCPT1')

    expect(sendWelcomeMessage).toHaveBeenCalledTimes(1)
    expect(sendWelcomeMessage).toHaveBeenCalledWith({ userId: 'user-1', programId: 'fat_loss' })
    expect(recordCaptainCommission).toHaveBeenCalledWith('program', 'signup-1')
  })

  it('does not send a welcome when the signup was already processed', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any)
    await activateSignup('signup-1', 'chk-1', null)
    expect(sendWelcomeMessage).not.toHaveBeenCalled()
    expect(recordCaptainCommission).not.toHaveBeenCalled()
  })

  it('grants TRFC+ without downgrading an existing Elite member', async () => {
    mockPaidSignup({ user_id: 'user-1', tier: 'plus', program: 'fat_loss', amount: 497, quiz_answers: null })

    const count = await activateSignup('signup-1', 'chk-1', 'RCPT1')

    expect(count).toBe(1)
    const userUpdate = String(mockQuery.mock.calls[1][0])
    expect(userUpdate).toContain("WHEN access_tier = 'elite' THEN 'elite' ELSE 'plus'")
    expect(userUpdate).toContain('plus_purchased_at')
    expect(String(mockQuery.mock.calls[2][0])).toContain('program_enrollments')
  })

  it('extends an Elite pass from the later of now and the current expiry', async () => {
    mockPaidSignup({ user_id: 'user-1', tier: 'elite', program: 'fat_loss', amount: 2000, quiz_answers: null })

    await activateSignup('signup-1', 'chk-1', 'RCPT1')

    const [sql, params] = mockQuery.mock.calls[1]
    expect(String(sql)).toContain('GREATEST(COALESCE(elite_expires_at, NOW()), NOW())')
    expect(params).toEqual(['user-1', '30'])
  })

  it('puts the member in the batch they signed up for', async () => {
    mockPaidSignup({
      user_id: 'user-1',
      tier: 'plus',
      program: 'fat_loss',
      amount: 497,
      quiz_answers: null,
      batch_id: 'batch-9',
    })

    await activateSignup('signup-1', 'chk-1', 'RCPT1')

    const [sql, params] = mockQuery.mock.calls[2]
    expect(String(sql)).toContain('batch_id')
    expect(String(sql)).toContain('bonuses_granted')
    expect(String(sql)).toContain('COALESCE(program_enrollments.bonuses_granted, EXCLUDED.bonuses_granted)')
    expect((params as any[])[4]).toBe('batch-9')
    const granted = JSON.parse(String((params as any[])[5]))
    expect(granted.bonusNumbers).toEqual(expect.arrayContaining([1, 2, 3, 4, 5, 6]))
    expect(granted.offerEndsAt).toBe('2027-01-01')
  })

  it('does nothing when the signup is no longer pending', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any)
    const count = await activateSignup('signup-1', 'chk-1', null)
    expect(count).toBe(0)
    expect(mockQuery).toHaveBeenCalledTimes(1)
  })

  it('activates every pending signup for a checkout id', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: 'signup-1' }] } as any)
      .mockResolvedValueOnce({
        rows: [{ user_id: 'user-1', tier: 'plus', program: 'fat_loss', amount: 497, quiz_answers: null }],
        rowCount: 1,
      } as any)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as any)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as any)
      .mockResolvedValueOnce({ rows: [{ email: 'a@b.com' }] } as any)

    const count = await activateSignupsByCheckoutId('chk-1', 'RCPT1')
    expect(count).toBe(1)
    expect(recordCaptainCommission).toHaveBeenCalledWith('program', 'signup-1')
  })
})
