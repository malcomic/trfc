import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response } from 'express'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

import { query } from '../../config/db.js'
import { listAdminProgramMembers } from '../../controllers/adminProgramsController.js'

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
  return res as unknown as Response & { statusCode: number; body: any }
}

describe('listAdminProgramMembers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('404 when program is missing', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] } as any)
    const res = mockRes()
    await listAdminProgramMembers(
      { params: { id: 'missing' }, query: {} } as unknown as Request,
      res
    )
    expect(res.statusCode).toBe(404)
  })

  it('returns active members with finder summary and supports batch filter', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: 'fat-loss', name: 'Fat Loss' }] } as any)
      .mockResolvedValueOnce({
        rows: [
          {
            user_id: 'u1',
            name: 'Ada',
            email: 'a@x.com',
            phone: '254700000001',
            whatsapp: null,
            enrolled_at: '2026-01-01T00:00:00Z',
            amount: 4999,
            batch_id: 'b1',
            batch_name: 'January',
            quiz_answers: { version: 2, answers: { goal: 'lose_fat', sex: 'women', age: '30_39' } },
          },
        ],
      } as any)

    const res = mockRes()
    await listAdminProgramMembers(
      { params: { id: 'fat-loss' }, query: { batch: 'b1' } } as unknown as Request,
      res
    )

    expect(String(mockQuery.mock.calls[1][0])).toContain('pe.batch_id')
    expect(mockQuery.mock.calls[1][1]).toEqual(['fat-loss', 'b1'])
    expect(res.body.program).toEqual({ id: 'fat-loss', name: 'Fat Loss' })
    expect(res.body.members).toHaveLength(1)
    expect(res.body.members[0]).toMatchObject({
      userId: 'u1',
      name: 'Ada',
      email: 'a@x.com',
      amount: 4999,
      batchName: 'January',
    })
    expect(res.body.members[0].finder).toEqual(
      expect.arrayContaining([
        { label: 'Goal', value: 'Lose fat' },
        { label: 'Group', value: 'Women' },
      ])
    )
  })
})
