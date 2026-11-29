import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

import { query } from '../../config/db.js'
import { getPaymentHistory } from '../../controllers/paymentsController.js'

const mockQuery = vi.mocked(query)

function mockRes() {
  return { json: vi.fn(), status: vi.fn().mockReturnThis() } as any
}

describe('getPaymentHistory', () => {
  beforeEach(() => {
    mockQuery.mockReset()
  })

  it('includes program signup payments for the authenticated user', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] } as any) // orders
      .mockResolvedValueOnce({ rows: [] } as any) // tickets
      .mockResolvedValueOnce({ rows: [] } as any) // equipment
      .mockResolvedValueOnce({ rows: [] } as any) // medals
      .mockResolvedValueOnce({ rows: [] } as any) // wallet
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'signup-1',
            type: 'program',
            amount: 3497,
            payment_status: 'paid',
            mpesa_receipt: 'ABC123',
            checkout_request_id: 'chk-1',
            created_at: new Date('2026-03-01T12:00:00Z'),
            program: 'fat_loss',
            program_name: 'Fat Loss',
          },
        ],
      } as any)

    const res = mockRes()
    await getPaymentHistory({ user: { id: 'user-1' } } as any, res)

    const programSql = String(mockQuery.mock.calls[5][0])
    expect(programSql).toContain('FROM signups')
    expect(programSql).toContain("'program' as type")
    expect(mockQuery.mock.calls[5][1]).toEqual(['user-1'])

    expect(res.json).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'signup-1',
        type: 'program',
        amount: 3497,
        payment_status: 'paid',
        program: 'fat_loss',
      }),
    ])
  })

  it('returns 401 when unauthenticated', async () => {
    const res = mockRes()
    await getPaymentHistory({} as any, res)
    expect(res.status).toHaveBeenCalledWith(401)
    expect(mockQuery).not.toHaveBeenCalled()
  })
})
