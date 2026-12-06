import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response } from 'express'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

vi.mock('../../utils/emailService.js', () => ({
  sendEmail: vi.fn(),
}))

vi.mock('../../utils/emailTemplates.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/emailTemplates.js')>()
  return {
    ...actual,
    siteUrl: (path: string) => `https://example.com${path}`,
  }
})

import { query } from '../../config/db.js'
import { sendEmail } from '../../utils/emailService.js'
import {
  getAdminFinderLeads,
  lookupFinderIdentity,
  unsubscribeFinderLead,
  upsertFinderLead,
} from '../../controllers/finderController.js'
import {
  dueFinderLeadReminderStage,
  runFinderLeadReminderTick,
} from '../../jobs/finderLeadReminders.js'
import {
  markFinderLeadConverted,
  signFinderLeadUnsubscribeToken,
  verifyFinderLeadUnsubscribeToken,
} from '../../utils/finderLeads.js'

const mockQuery = vi.mocked(query)

function mockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: unknown) {
      this.body = payload
      return this
    },
  }
  return res as unknown as Response & { statusCode: number; body: unknown }
}

function mockReq(body: unknown = {}, queryParams: Record<string, unknown> = {}): Request {
  return { body, query: queryParams } as unknown as Request
}

describe('finder lead tokens', () => {
  it('signs and verifies a lead unsubscribe token', () => {
    process.env.JWT_SECRET = 'test-secret'
    const token = signFinderLeadUnsubscribeToken('lead-1')
    expect(verifyFinderLeadUnsubscribeToken(token)).toBe('lead-1')
    expect(verifyFinderLeadUnsubscribeToken('nope')).toBeNull()
  })
})

describe('markFinderLeadConverted', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockQuery.mockResolvedValue({ rows: [] } as any)
  })

  it('updates by lowercased email and ignores invalid values', async () => {
    await markFinderLeadConverted('Person@Example.com')
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE finder_leads'),
      ['person@example.com']
    )

    mockQuery.mockClear()
    await markFinderLeadConverted('not-an-email')
    expect(mockQuery).not.toHaveBeenCalled()
  })
})

describe('lookupFinderIdentity', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns isReturning without inserting when a user exists', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 'u1' }] } as any)
    const res = mockRes()
    await lookupFinderIdentity(mockReq({ email: 'a@x.com' }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toMatchObject({ isReturning: true, email: 'a@x.com' })
    expect(mockQuery.mock.calls.every((c) => !String(c[0]).includes('INSERT'))).toBe(true)
  })

  it('returns isReturning false when nobody matches', async () => {
    mockQuery.mockResolvedValue({ rows: [] } as any)
    const res = mockRes()
    await lookupFinderIdentity(mockReq({ email: 'new@x.com' }), res)
    expect(res.body).toMatchObject({ isReturning: false })
  })
})

describe('upsertFinderLead', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects invalid email', async () => {
    const res = mockRes()
    await upsertFinderLead(mockReq({ email: 'nope' }), res)
    expect(res.statusCode).toBe(400)
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('upserts a lean lead by email', async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          id: 'l1',
          email: 'a@x.com',
          name: 'Ada',
          program: 'foundations',
          created_at: '2026-01-01',
          last_seen_at: '2026-01-02',
          reminder_count: 0,
          converted_at: null,
          unsubscribed_at: null,
        },
      ],
    } as any)
    const res = mockRes()
    await upsertFinderLead(mockReq({ email: 'A@X.com', name: 'Ada', program: 'foundations' }), res)
    expect(res.statusCode).toBe(201)
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (email)'),
      ['a@x.com', 'Ada', 'foundations']
    )
    expect(res.body).toMatchObject({ id: 'l1', email: 'a@x.com', program: 'foundations' })
  })
})

describe('unsubscribeFinderLead', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.JWT_SECRET = 'test-secret'
  })

  it('sets unsubscribed_at for a valid token', async () => {
    mockQuery.mockResolvedValue({ rows: [{ id: 'l1' }] } as any)
    const res = mockRes()
    await unsubscribeFinderLead(mockReq({ token: signFinderLeadUnsubscribeToken('l1') }), res)
    expect(res.body).toEqual({ ok: true })
    expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('unsubscribed_at'), ['l1'])
  })
})

describe('getAdminFinderLeads', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockQuery.mockResolvedValue({ rows: [{ id: 'l1', email: 'a@x.com' }] } as any)
  })

  it('filters open leads', async () => {
    const res = mockRes()
    await getAdminFinderLeads(mockReq({}, { status: 'open' }), res)
    const sql = String(mockQuery.mock.calls[0][0])
    expect(sql).toContain('converted_at IS NULL AND unsubscribed_at IS NULL')
    expect(res.body).toEqual([{ id: 'l1', email: 'a@x.com' }])
  })

  it('filters converted leads', async () => {
    const res = mockRes()
    await getAdminFinderLeads(mockReq({}, { status: 'converted' }), res)
    expect(String(mockQuery.mock.calls[0][0])).toContain('converted_at IS NOT NULL')
  })
})

describe('dueFinderLeadReminderStage', () => {
  const NOW = new Date('2026-12-06T12:00:00Z')
  const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000)

  it('returns stage 1 at 24h and stage 2 at 72h', () => {
    expect(dueFinderLeadReminderStage(hoursAgo(23), 0, NOW)).toBeNull()
    expect(dueFinderLeadReminderStage(hoursAgo(24), 0, NOW)).toBe(1)
    expect(dueFinderLeadReminderStage(hoursAgo(71), 1, NOW)).toBeNull()
    expect(dueFinderLeadReminderStage(hoursAgo(72), 1, NOW)).toBe(2)
    expect(dueFinderLeadReminderStage(hoursAgo(100), 2, NOW)).toBeNull()
  })
})

describe('runFinderLeadReminderTick', () => {
  const NOW = new Date('2026-12-06T12:00:00Z')

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.JWT_SECRET = 'test-secret'
    vi.mocked(sendEmail).mockResolvedValue({ success: true, messageId: 'm1' } as any)
  })

  it('claims and sends stage 1, skips when claim loses', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'l1',
            email: 'a@x.com',
            name: 'Ada',
            program: 'foundations',
            created_at: new Date(NOW.getTime() - 25 * 3_600_000).toISOString(),
            reminder_count: 0,
          },
        ],
      } as any)
      .mockResolvedValueOnce({ rows: [{ id: 'l1' }] } as any)

    expect(await runFinderLeadReminderTick(NOW)).toEqual({ sent: 1, failed: 0 })
    expect(sendEmail).toHaveBeenCalledTimes(1)
    expect(vi.mocked(sendEmail).mock.calls[0][0].subject).toMatch(/still ready/i)
  })

  it('rolls back the claim when send fails', async () => {
    vi.mocked(sendEmail).mockResolvedValue({ success: false, error: 'boom' } as any)
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'l2',
            email: 'b@x.com',
            name: null,
            program: null,
            created_at: new Date(NOW.getTime() - 80 * 3_600_000).toISOString(),
            reminder_count: 1,
          },
        ],
      } as any)
      .mockResolvedValueOnce({ rows: [{ id: 'l2' }] } as any)
      .mockResolvedValueOnce({ rows: [] } as any)

    expect(await runFinderLeadReminderTick(NOW)).toEqual({ sent: 0, failed: 1 })
    expect(String(mockQuery.mock.calls[2][0])).toContain('reminder_count = $2')
  })
})
