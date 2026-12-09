import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response } from 'express'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

import { query } from '../../config/db.js'
import { getAdminFinderFunnel, ingestFinderFunnel } from '../../controllers/finderController.js'
import {
  FINDER_FUNNEL_MILESTONES,
  parseFinderFunnelBatch,
  parseFinderFunnelEvent,
} from '../../utils/finderFunnel.js'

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
    send() {
      return this
    },
  }
  return res as unknown as Response & { statusCode: number; body: any }
}

const sessionId = '11111111-1111-4111-8111-111111111111'

describe('parseFinderFunnelEvent', () => {
  it('accepts a lean event and strips unknown fields', () => {
    const parsed = parseFinderFunnelEvent({
      sessionId,
      stepId: 'Offer',
      event: 'view',
      phase: 'your_plan',
      goal: 'lose_fat',
      sex: 'women',
      programId: 'fat-loss',
      isReturning: false,
      answers: { secret: true },
    })
    expect(parsed).toMatchObject({
      sessionId,
      stepId: 'Offer',
      event: 'view',
      phase: 'your_plan',
      goal: 'lose_fat',
      sex: 'women',
      programId: 'fat-loss',
      isReturning: false,
    })
    expect(parsed && 'answers' in parsed).toBe(false)
  })

  it('rejects bad step or event', () => {
    expect(parseFinderFunnelEvent({ sessionId, stepId: 'Nope', event: 'view' })).toBeNull()
    expect(parseFinderFunnelEvent({ sessionId, stepId: 'Main', event: 'click' })).toBeNull()
  })

  it('parses a batch of up to 20', () => {
    const events = parseFinderFunnelBatch({
      events: Array.from({ length: 25 }, () => ({
        sessionId,
        stepId: 'Main',
        event: 'view',
      })),
    })
    expect(events).toHaveLength(20)
  })
})

describe('ingestFinderFunnel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockQuery.mockResolvedValue({ rows: [] } as any)
  })

  it('rejects empty/invalid payloads', async () => {
    const res = mockRes()
    await ingestFinderFunnel({ body: { answers: {} } } as Request, res)
    expect(res.statusCode).toBe(400)
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('inserts a valid batch', async () => {
    const res = mockRes()
    await ingestFinderFunnel(
      {
        body: {
          events: [
            { sessionId, stepId: 'Main', event: 'view', phase: 'getting_started' },
            { sessionId, stepId: 'Main', event: 'complete' },
          ],
        },
      } as Request,
      res
    )
    expect(res.statusCode).toBe(204)
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO finder_funnel_events'),
      expect.arrayContaining([sessionId, 'Main', 'view'])
    )
  })
})

describe('getAdminFinderFunnel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns milestone order and steps sorted by abandons', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          { step_id: 'Main', sessions: 10 },
          { step_id: 'Offer', sessions: 3 },
        ],
      } as any)
      .mockResolvedValueOnce({
        rows: [
          { step_id: 'Email', views: 5, abandons: 1, phase: 'your_goal' },
          { step_id: 'Checkout', views: 2, abandons: 4, phase: 'your_plan' },
        ],
      } as any)

    const res = mockRes()
    await getAdminFinderFunnel({ query: { from: '2026-01-01', sex: 'women' } } as unknown as Request, res)

    expect(res.body.milestones).toHaveLength(FINDER_FUNNEL_MILESTONES.length)
    expect(res.body.milestones[0]).toEqual({ stepId: 'Main', sessions: 10 })
    expect(res.body.milestones.find((m: { stepId: string }) => m.stepId === 'Offer')).toEqual({
      stepId: 'Offer',
      sessions: 3,
    })
    expect(res.body.steps[0].stepId).toBe('Checkout')
    expect(String(mockQuery.mock.calls[0][0])).toContain('step_id = ANY')
  })
})
