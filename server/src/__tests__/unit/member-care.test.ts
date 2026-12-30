import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

import { query } from '../../config/db.js'
import { ZONE_ACTIVITY_CTES } from '../../utils/captainZone.js'
import {
  MemberCareError,
  approveRemoval,
  isCommunityRemoved,
  logExcuse,
  rejectRemoval,
  restoreAfterMembership,
} from '../../utils/memberCare.js'
import { invalidateCaptainPointsSettingsCache } from '../../utils/captainPoints.js'
import captainsRouter from '../../routes/captains.js'

const CAPTAIN_ID = '33333333-3333-4333-8333-333333333333'
const MEMBER_ID = '44444444-4444-4444-8444-444444444444'
const ADMIN_ID = '55555555-5555-4555-8555-555555555555'
const REQUEST_ID = '66666666-6666-4666-8666-666666666666'
const MEMBERSHIP_ID = '77777777-7777-4777-8777-777777777777'
type Handler = (sql: string, params: any[]) => { rows: any[]; rowCount?: number } | undefined

function routeQueries(handler: Handler) {
  vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
    return handler(sql, params) ?? { rows: [], rowCount: 0 }
  }) as any)
}

const sqlCalls = () => vi.mocked(query).mock.calls.map(([sql]) => String(sql))

beforeEach(() => {
  vi.clearAllMocks()
  invalidateCaptainPointsSettingsCache()
})

describe('flag rules in ZONE_ACTIVITY_CTES', () => {
  it('never flags a current paid member', () => {
    expect(ZONE_ACTIVITY_CTES).toContain("mb.status = 'paid' AND mb.ends_at > NOW()")
    expect(ZONE_ACTIVITY_CTES).toContain("WHEN ma.is_paid THEN 'active'")
  })

  it('uses any started event for last seen, while misses stay Saturday-based', () => {
    expect(ZONE_ACTIVITY_CTES).toContain('FROM any_attendance GROUP BY user_id')
    expect(ZONE_ACTIVITY_CTES).toContain('EXTRACT(DOW FROM day) = 6')
    expect(ZONE_ACTIVITY_CTES).toContain('JOIN started_events se ON se.id = a.event_id')
  })

  it('pauses Saturday misses during an excuse window', () => {
    expect(ZONE_ACTIVITY_CTES).toContain('captain_member_excuses')
    expect(ZONE_ACTIVITY_CTES).toContain('s.day BETWEEN ex.starts_on AND ex.ends_on')
  })

  it('requires 6 missed Saturdays and 2 follow-ups to flag, then 2 more for pending removal', () => {
    expect(ZONE_ACTIVITY_CTES).toContain("THEN 'flagged'")
    expect(ZONE_ACTIVITY_CTES).toContain("THEN 'pending_removal'")
    expect(ZONE_ACTIVITY_CTES).toContain('flag_min_follow_ups')
    expect(ZONE_ACTIVITY_CTES).toContain('removal_saturdays')
  })
})

describe('logExcuse', () => {
  it('rejects an excuse longer than 28 days', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM users WHERE id')) return { rows: [{ captain_id: CAPTAIN_ID }] }
      if (sql.includes('FROM member_care_state')) return { rows: [] }
      if (sql.includes('FROM captain_member_excuses')) return { rows: [] }
      if (sql.includes('FROM captain_points_settings')) return { rows: [] }
      return undefined
    })
    await expect(
      logExcuse({
        captainId: CAPTAIN_ID,
        memberId: MEMBER_ID,
        reason: 'Travel',
        startsOn: '2026-12-01',
        endsOn: '2027-01-05',
      })
    ).rejects.toBeInstanceOf(MemberCareError)
  })

  it('saves an excuse of up to 28 days', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM users WHERE id')) return { rows: [{ captain_id: CAPTAIN_ID }] }
      if (sql.includes('FROM member_care_state')) return { rows: [] }
      if (sql.includes('FROM captain_member_excuses') && sql.includes('SELECT id')) return { rows: [] }
      if (sql.includes('FROM captain_points_settings')) return { rows: [] }
      if (sql.includes('INSERT INTO captain_member_excuses')) {
        return { rows: [{ id: 'ex-1', starts_on: '2026-12-01', ends_on: '2026-12-28', reason: 'Travel' }] }
      }
      return undefined
    })
    const row = await logExcuse({
      captainId: CAPTAIN_ID,
      memberId: MEMBER_ID,
      reason: 'Travel',
      startsOn: '2026-12-01',
      endsOn: '2026-12-28',
    })
    expect(row.ends_on).toBe('2026-12-28')
  })
})

describe('removal', () => {
  it('has no captain route that can approve a removal', () => {
    const src = readFileSync(fileURLToPath(new URL('../../routes/captains.ts', import.meta.url)), 'utf8')
    expect(src).not.toMatch(/removals\/:id\/approve/)
    expect(src).toContain('/me/team/:memberId/excuse')
    expect(captainsRouter).toBeTruthy()
  })

  it('approve marks the member removed and keeps the request', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM member_removal_requests WHERE id')) {
        return { rows: [{ id: REQUEST_ID, member_id: MEMBER_ID, status: 'pending' }] }
      }
      if (sql.includes('INSERT INTO member_care_state')) return { rows: [] }
      if (sql.includes("SET status = 'approved'")) {
        return { rows: [{ id: REQUEST_ID, status: 'approved', member_id: MEMBER_ID }] }
      }
      return undefined
    })
    const row = await approveRemoval(REQUEST_ID, ADMIN_ID)
    expect(row.status).toBe('approved')
    expect(sqlCalls().some((sql) => sql.includes('removed_at = NOW()'))).toBe(true)
  })

  it('reject keeps the member flagged', async () => {
    routeQueries((sql) => {
      if (sql.includes("SET status = 'rejected'")) {
        return { rows: [{ id: REQUEST_ID, status: 'rejected', member_id: MEMBER_ID }] }
      }
      return undefined
    })
    const row = await rejectRemoval(REQUEST_ID, ADMIN_ID, 'Keep following up')
    expect(row.status).toBe('rejected')
    expect(sqlCalls().some((sql) => sql.includes('flagged_at = NOW()'))).toBe(true)
  })

})

describe('restoreAfterMembership', () => {
  it('restores access and awards 20 once', async () => {
    let awarded = false
    routeQueries((sql, params) => {
      if (sql.includes('FROM member_care_state WHERE member_id')) {
        return { rows: [{ removed_at: '2026-12-01T00:00:00Z', restored_at: null, flagged_at: null, pending_removal_at: null }] }
      }
      if (sql.includes('UPDATE member_care_state')) return { rows: [] }
      if (sql.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: CAPTAIN_ID }] }
      if (sql.includes('FROM captain_points_settings')) return { rows: [] }
      if (sql.includes('INSERT INTO captain_points_ledger')) {
        if (awarded) {
          const err: any = new Error('duplicate')
          err.code = '23505'
          throw err
        }
        awarded = true
        return { rows: [{ id: 'led-1', points: 20, kind: 'flagged_return', month: '2026-12' }] }
      }
      return undefined
    })
    const first = await restoreAfterMembership(MEMBER_ID, MEMBERSHIP_ID)
    expect(first).toEqual({ restored: true, awarded: true })
    const insert = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO captain_points_ledger'))
    expect(insert?.[1]).toEqual(expect.arrayContaining([CAPTAIN_ID, 20, 'flagged_return', 'membership', MEMBERSHIP_ID]))

    routeQueries((sql) => {
      if (sql.includes('FROM member_care_state WHERE member_id')) {
        return { rows: [{ removed_at: '2026-12-01T00:00:00Z', restored_at: '2026-12-10T00:00:00Z', flagged_at: null, pending_removal_at: null }] }
      }
      return undefined
    })
    const second = await restoreAfterMembership(MEMBER_ID, MEMBERSHIP_ID)
    expect(second).toBeNull()
  })

  it('treats a current removed row as blocked until restore', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM member_care_state')) return { rows: [{ '?column?': 1 }] }
      return { rows: [] }
    })
    expect(await isCommunityRemoved(MEMBER_ID)).toBe(true)
  })
})
