import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
}))

import { query } from '../../config/db.js'
import { LAST_ACTIVE_THROTTLE_MS, resetLastActiveCache, touchLastActive } from '../../utils/lastActive.js'

const USER_ID = '11111111-1111-4111-8111-111111111111'

describe('touchLastActive', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetLastActiveCache()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
  })

  it('writes at most once per throttle window', async () => {
    const start = 1_000_000
    await touchLastActive(USER_ID, start)
    await touchLastActive(USER_ID, start + 60_000)
    const updates = () => vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('UPDATE users')).length
    expect(updates()).toBe(1)
    expect(String(vi.mocked(query).mock.calls[0][0])).toContain("last_active_at < NOW() - INTERVAL '15 minutes'")

    await touchLastActive(USER_ID, start + LAST_ACTIVE_THROTTLE_MS + 1)
    expect(updates()).toBe(2)
  })

  it('logs the sign-in day once per day', async () => {
    const start = Date.parse('2026-11-10T05:00:00Z')
    await touchLastActive(USER_ID, start)
    await touchLastActive(USER_ID, start + LAST_ACTIVE_THROTTLE_MS + 1)
    const logs = () =>
      vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('member_activity_days')).length
    expect(logs()).toBe(1)

    await touchLastActive(USER_ID, start + 24 * 60 * 60 * 1000)
    expect(logs()).toBe(2)
  })

  it('never throws when the update fails, and retries next time', async () => {
    vi.mocked(query).mockRejectedValueOnce(new Error('db down'))
    await expect(touchLastActive(USER_ID, 5)).resolves.toBeUndefined()
    await touchLastActive(USER_ID, 6)
    const updates = vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('UPDATE users'))
    expect(updates).toHaveLength(2)
  })

  it('ignores missing user ids', async () => {
    await touchLastActive(undefined)
    expect(query).not.toHaveBeenCalled()
  })
})
