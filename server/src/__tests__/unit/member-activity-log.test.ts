import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import { loadActivityWeeks, logActivityDay, resetActivityLogCache } from '../../utils/memberActivityLog.js'

const USER = 'u0000000-0000-4000-8000-000000000001'

beforeEach(() => {
  vi.clearAllMocks()
  resetActivityLogCache()
  vi.mocked(query).mockResolvedValue({ rows: [] } as any)
})

describe('logActivityDay', () => {
  it('writes one row per member per Nairobi day', async () => {
    await logActivityDay(USER, new Date('2026-11-10T05:00:00Z'))
    await logActivityDay(USER, new Date('2026-11-10T15:00:00Z'))
    expect(query).toHaveBeenCalledTimes(1)
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([USER, '2026-11-10'])
    expect(String(vi.mocked(query).mock.calls[0][0])).toContain('ON CONFLICT DO NOTHING')
  })

  it('writes again the next day', async () => {
    await logActivityDay(USER, new Date('2026-11-10T05:00:00Z'))
    await logActivityDay(USER, new Date('2026-11-11T05:00:00Z'))
    expect(query).toHaveBeenCalledTimes(2)
  })

  it('counts a late-evening UTC time as the next day in Nairobi', async () => {
    await logActivityDay(USER, new Date('2026-11-10T22:00:00Z'))
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([USER, '2026-11-11'])
  })

  it('never throws, and tries again next time', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(query).mockRejectedValueOnce(new Error('db down'))
    await expect(logActivityDay(USER, new Date('2026-11-10T05:00:00Z'))).resolves.toBeUndefined()
    await logActivityDay(USER, new Date('2026-11-10T05:05:00Z'))
    expect(query).toHaveBeenCalledTimes(2)
    spy.mockRestore()
  })

  it('ignores a missing user id', async () => {
    await logActivityDay(undefined)
    expect(query).not.toHaveBeenCalled()
  })
})

describe('loadActivityWeeks', () => {
  it('returns nothing without members and skips the query', async () => {
    expect(await loadActivityWeeks([], '2026-09-14', '2026-11-08')).toEqual([])
    expect(query).not.toHaveBeenCalled()
  })

  it('maps rows to weeks', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [{ week_start: '2026-11-02', members: 4, active_days: 11 }] } as any)
    expect(await loadActivityWeeks([USER], '2026-09-14', '2026-11-08')).toEqual([
      { weekStart: '2026-11-02', members: 4, activeDays: 11 },
    ])
  })
})
