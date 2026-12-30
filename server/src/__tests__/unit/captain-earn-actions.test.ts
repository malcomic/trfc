import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/programCatalog.js', () => ({
  getPublishedContent: vi.fn(),
}))

import { query } from '../../config/db.js'
import { getPublishedContent } from '../../utils/programCatalog.js'
import { invalidateCaptainPointsSettingsCache } from '../../utils/captainPoints.js'
import {
  awardApprovedTestimonial,
  awardProgramFinish,
  awardSaturdayAttendanceBonuses,
  maybeAwardFriendReferral,
} from '../../utils/captainPoints.js'
import { restoreAfterMembership } from '../../utils/memberCare.js'
import { closeMonth } from '../../utils/captainLadder.js'

const CAPTAIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const MEMBER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const REFERRAL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const ENROLLMENT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const TESTIMONIAL = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const MEMBERSHIP = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const ADMIN = '99999999-9999-4999-8999-999999999999'
const SOURCE = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(getPublishedContent).mockReset()
  invalidateCaptainPointsSettingsCache()
})

function ledgerInserts() {
  return vi.mocked(query).mock.calls.filter((c) => String(c[0]).includes('INSERT INTO captain_points_ledger'))
}

describe('friend referral', () => {
  it('pays the new member’s captain on first attendance, once', async () => {
    let paid = false
    vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
      const text = String(sql)
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('FROM member_referrals')) return { rows: [{ id: REFERRAL }] }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: CAPTAIN }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        if (paid) {
          const err: { code?: string } = { code: '23505' }
          throw err
        }
        paid = true
        return { rows: [{ id: SOURCE, points: 5, kind: 'friend_referral', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const first = await maybeAwardFriendReferral(MEMBER)
    const second = await maybeAwardFriendReferral(MEMBER)
    expect(first?.kind).toBe('friend_referral')
    expect(second).toBeNull()
    expect(ledgerInserts()[0][1]).toEqual(
      expect.arrayContaining([CAPTAIN, 5, 'friend_referral', 'member_referral', REFERRAL])
    )
  })

  it('pays nothing when the friend has no captain', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM member_referrals')) return { rows: [{ id: REFERRAL }] }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: null }] }
      return { rows: [] }
    })
    await expect(maybeAwardFriendReferral(MEMBER)).resolves.toBeNull()
    expect(ledgerInserts()).toHaveLength(0)
  })
})

describe('program finish', () => {
  it('pays the member’s captain 20 once per enrollment', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('FROM program_enrollments')) return { rows: [{ id: ENROLLMENT }] }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: CAPTAIN }] }
      if (text.includes('FROM captains WHERE user_id')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: SOURCE, points: 20, kind: 'program_finish', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const result = await awardProgramFinish(MEMBER, 'foundations')
    expect(result.memberAward?.points).toBe(20)
    expect(ledgerInserts()[0][1]).toEqual(
      expect.arrayContaining([CAPTAIN, 20, 'program_finish', 'program_enrollment', ENROLLMENT])
    )
  })

  it('pays a captain 30 once for a free program finish', async () => {
    let paid = false
    vi.mocked(getPublishedContent).mockResolvedValue({ page: { price: 0 } } as any)
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('FROM program_enrollments')) return { rows: [{ id: ENROLLMENT }] }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: null }] }
      if (text.includes('FROM captains WHERE user_id')) return { rows: [{ user_id: CAPTAIN }] }
      if (text.includes('md5(')) return { rows: [{ id: SOURCE }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        if (paid) {
          const err: { code?: string } = { code: '23505' }
          throw err
        }
        paid = true
        return { rows: [{ id: SOURCE, points: 30, kind: 'captain_program_finish', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const first = await awardProgramFinish(CAPTAIN, 'foundations')
    const second = await awardProgramFinish(CAPTAIN, 'other-free')
    expect(first.captainAward?.points).toBe(30)
    expect(second.captainAward).toBeNull()
  })

  it('does not pay 30 when a captain finishes a paid program', async () => {
    vi.mocked(getPublishedContent).mockResolvedValue({ page: { price: 3497 } } as any)
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('FROM program_enrollments')) return { rows: [{ id: ENROLLMENT }] }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: null }] }
      if (text.includes('FROM captains WHERE user_id')) return { rows: [{ user_id: CAPTAIN }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: SOURCE, points: 20, kind: 'program_finish', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const result = await awardProgramFinish(CAPTAIN, 'paid-program')
    expect(result.captainAward).toBeNull()
    expect(ledgerInserts().some((c) => (c[1] as unknown[])?.includes('captain_program_finish'))).toBe(false)
  })
})

describe('testimonials', () => {
  it('pays 10 for an approved linked testimonial', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: CAPTAIN }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: SOURCE, points: 10, kind: 'testimonial', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const row = await awardApprovedTestimonial(TESTIMONIAL, MEMBER)
    expect(row?.points).toBe(10)
  })

  it('pays nothing for an anonymous story', async () => {
    await expect(awardApprovedTestimonial(TESTIMONIAL, null)).resolves.toBeNull()
    expect(query).not.toHaveBeenCalled()
  })
})

describe('flagged return', () => {
  it('pays 20 when a flagged member buys membership before removal', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM member_care_state WHERE member_id')) {
        return { rows: [{ removed_at: null, restored_at: null, flagged_at: '2026-12-01', pending_removal_at: null }] }
      }
      if (text.includes('UPDATE member_care_state') || text.includes('UPDATE member_removal_requests')) {
        return { rows: [] }
      }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: CAPTAIN }] }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: SOURCE, points: 20, kind: 'flagged_return', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const result = await restoreAfterMembership(MEMBER, MEMBERSHIP)
    expect(result).toEqual({ restored: false, awarded: true })
  })

  it('does not pay 20 for a scan-only return', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (String(sql).includes('FROM member_care_state WHERE member_id')) {
        return { rows: [{ removed_at: null, restored_at: null, flagged_at: null, pending_removal_at: null }] }
      }
      return { rows: [] }
    })
    await expect(restoreAfterMembership(MEMBER, MEMBERSHIP)).resolves.toBeNull()
    expect(ledgerInserts()).toHaveLength(0)
  })
})

function stubSaturday(opts: { members: number; qualified: number; already?: boolean }) {
  const inserts: unknown[][] = []
  vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
    const text = String(sql)
    if (text.includes('FROM captain_points_settings')) return { rows: [] }
    if (text.includes("FROM captains WHERE status = 'active'")) return { rows: [{ user_id: CAPTAIN }] }
    if (text.includes('COUNT(*)::int AS n FROM users')) return { rows: [{ n: opts.members }] }
    if (text.includes('HAVING COUNT(*) >= 3')) return { rows: [{ n: opts.qualified }] }
    if (text.includes("kind = 'saturday_attendance_bonus'")) {
      return { rows: opts.already ? [{ '?column?': 1 }] : [] }
    }
    if (text.includes('md5(')) return { rows: [{ id: SOURCE }] }
    if (text.includes('INSERT INTO captain_points_ledger')) {
      if (opts.already) {
        const err: { code?: string } = { code: '23505' }
        throw err
      }
      inserts.push(params ?? [])
      return { rows: [{ id: SOURCE, points: 15, kind: 'saturday_attendance_bonus', month: params?.[3] }] }
    }
    return { rows: [] }
  })
  return inserts
}

describe('saturday attendance bonus', () => {
  it('pays at 30% with 3 Saturdays and skips below that', async () => {
    const paid = stubSaturday({ members: 10, qualified: 3 })
    await expect(awardSaturdayAttendanceBonuses('2026-12', ADMIN)).resolves.toHaveLength(1)
    expect(paid[0]).toEqual(expect.arrayContaining([CAPTAIN, 15, 'saturday_attendance_bonus', '2026-12']))

    stubSaturday({ members: 10, qualified: 2 })
    await expect(awardSaturdayAttendanceBonuses('2026-12', ADMIN)).resolves.toHaveLength(0)
  })

  it('does not double the ledger on retry', async () => {
    stubSaturday({ members: 10, qualified: 3, already: true })
    await expect(awardSaturdayAttendanceBonuses('2026-12', ADMIN)).resolves.toHaveLength(0)
  })
})

describe('month close order', () => {
  it('writes the Saturday bonus before the month snapshot', async () => {
    const order: string[] = []
    vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
      const text = String(sql)
      if (text.includes('INSERT INTO captain_points_ledger') && (params ?? []).includes('saturday_attendance_bonus')) {
        order.push('saturday')
      }
      if (text.includes('INSERT INTO captain_month_results')) order.push('snapshot')
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('FROM captain_month_closes WHERE month') && !text.includes('JOIN')) return { rows: [] }
      if (text.includes("FROM captains WHERE status = 'active'")) {
        return { rows: [{ user_id: CAPTAIN, commission_rate: 0.1 }] }
      }
      if (text.includes('COUNT(*)::int AS n FROM users')) return { rows: [{ n: 10 }] }
      if (text.includes('HAVING COUNT(*) >= 3')) return { rows: [{ n: 3 }] }
      if (text.includes("kind = 'saturday_attendance_bonus' AND month")) return { rows: [] }
      if (text.includes('md5(')) return { rows: [{ id: SOURCE }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: SOURCE, points: 15, kind: 'saturday_attendance_bonus', month: '2026-12' }] }
      }
      if (text.includes('FROM captain_points_ledger') && text.includes('SUM(points)')) return { rows: [{ total: 25 }] }
      if (text.includes('FROM captain_ladder_offsets')) return { rows: [{ total: 0 }] }
      if (text.includes('FROM captains c') && text.includes('JOIN users')) {
        return { rows: [{ user_id: CAPTAIN, name: 'Ada', share: 0.1, zone: 'West' }] }
      }
      if (text.includes('FROM captain_month_results WHERE month')) {
        return { rows: [{ captain_id: CAPTAIN, month_score: 25 }] }
      }
      if (text.includes('FROM captain_cotm_awards')) return { rows: [] }
      if (text.includes('FROM captain_month_results r') && text.includes('JOIN users')) return { rows: [] }
      return { rows: [] }
    })
    await closeMonth('2026-12', ADMIN)
    expect(order.indexOf('saturday')).toBeGreaterThanOrEqual(0)
    expect(order.indexOf('saturday')).toBeLessThan(order.indexOf('snapshot'))
  })
})
