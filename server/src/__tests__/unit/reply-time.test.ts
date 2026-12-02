import { describe, it, expect, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { summarizeReplies, threadReplyStats, type ThreadMessage } from '../../utils/replyTime.js'

const m = (fromMember: boolean, iso: string): ThreadMessage => ({ fromMember, createdAt: new Date(iso) })

describe('threadReplyStats', () => {
  it('times the coach from the first unanswered member message', () => {
    const stats = threadReplyStats([
      m(true, '2026-12-01T08:00:00Z'),
      m(true, '2026-12-01T09:00:00Z'),
      m(false, '2026-12-01T12:00:00Z'),
    ])
    expect(stats.replyHours).toEqual([4])
    expect(stats.waitingSince).toBeNull()
  })

  it('keeps an unanswered message as waiting', () => {
    const stats = threadReplyStats([m(false, '2026-12-01T08:00:00Z'), m(true, '2026-12-01T09:00:00Z')])
    expect(stats.replyHours).toEqual([])
    expect(stats.waitingSince).toEqual(new Date('2026-12-01T09:00:00Z'))
  })

  it('handles several rounds and unsorted input', () => {
    const stats = threadReplyStats([
      m(false, '2026-12-01T13:00:00Z'),
      m(true, '2026-12-01T10:00:00Z'),
      m(false, '2026-12-01T11:00:00Z'),
      m(true, '2026-12-01T12:00:00Z'),
    ])
    expect(stats.replyHours).toEqual([1, 1])
  })
})

describe('summarizeReplies', () => {
  const now = new Date('2026-12-02T12:00:00Z')

  it('averages replies and counts those within the 6 hour target', () => {
    const s = summarizeReplies([{ replyHours: [2, 10], waitingSince: null }, { replyHours: [6], waitingSince: null }], now)
    expect(s.averageHours).toBe(6)
    expect(s.repliedCount).toBe(3)
    expect(s.withinTargetCount).toBe(2)
    expect(s.targetHours).toBe(6)
  })

  it('counts members waiting and overdue', () => {
    const s = summarizeReplies(
      [
        { replyHours: [], waitingSince: new Date('2026-12-02T10:00:00Z') },
        { replyHours: [], waitingSince: new Date('2026-12-02T03:00:00Z') },
      ],
      now
    )
    expect(s.waitingCount).toBe(2)
    expect(s.overdueCount).toBe(1)
    expect(s.averageHours).toBeNull()
  })
})
