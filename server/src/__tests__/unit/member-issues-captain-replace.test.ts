import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query, getClient } from '../../config/db.js'
import { invalidateCaptainPointsSettingsCache } from '../../utils/captainPoints.js'
import {
  MemberIssueError,
  solveMemberIssue,
  submitMemberIssue,
} from '../../utils/memberIssues.js'
import { CaptainReplaceError, replaceCaptain } from '../../utils/captainReplace.js'

const MEMBER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const CAPTAIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ADMIN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const ISSUE = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const REPLACEMENT = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const OTHER_CAPTAIN = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const REGION = '11111111-1111-4111-8111-111111111111'
const OTHER_REGION = '22222222-2222-4222-8222-222222222222'

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(getClient).mockReset()
  invalidateCaptainPointsSettingsCache()
})

function ledgerInserts() {
  return vi.mocked(query).mock.calls.filter((c) => String(c[0]).includes('INSERT INTO captain_points_ledger'))
}

describe('member issues submit', () => {
  it('stores the current captain and pays nothing', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: CAPTAIN }] }
      if (text.includes('INSERT INTO member_issues')) {
        return {
          rows: [
            {
              id: ISSUE,
              user_id: MEMBER,
              captain_id: CAPTAIN,
              kind: 'issue',
              message: 'The Saturday start time changed.',
              status: 'open',
            },
          ],
        }
      }
      return { rows: [] }
    })

    const row = await submitMemberIssue(MEMBER, {
      kind: 'issue',
      message: 'The Saturday start time changed.',
    })
    expect(row.captain_id).toBe(CAPTAIN)
    expect(ledgerInserts()).toHaveLength(0)
  })

  it('lets a member with no captain submit', async () => {
    vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
      const text = String(sql)
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: null }] }
      if (text.includes('INSERT INTO member_issues')) {
        expect(params?.[1]).toBeNull()
        return {
          rows: [
            {
              id: ISSUE,
              user_id: MEMBER,
              captain_id: null,
              kind: 'feedback',
              message: 'Loved the community run.',
              status: 'open',
            },
          ],
        }
      }
      return { rows: [] }
    })

    const row = await submitMemberIssue(MEMBER, {
      kind: 'feedback',
      message: 'Loved the community run.',
    })
    expect(row.captain_id).toBeNull()
    expect(ledgerInserts()).toHaveLength(0)
  })
})

describe('solve member issues', () => {
  const openIssue = (createdAt: Date, captainId: string | null = CAPTAIN) => ({
    id: ISSUE,
    user_id: MEMBER,
    captain_id: captainId,
    kind: 'issue',
    message: 'The water station was empty.',
    status: 'open',
    created_at: createdAt,
    solved_at: null,
    solved_by: null,
  })

  it('cannot solve feedback and writes no ledger row', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (String(sql).includes('SELECT * FROM member_issues')) {
        return {
          rows: [
            {
              id: ISSUE,
              kind: 'feedback',
              status: 'open',
              captain_id: CAPTAIN,
            },
          ],
        }
      }
      return { rows: [] }
    })

    await expect(solveMemberIssue({ issueId: ISSUE, solvedBy: CAPTAIN, actorCaptainId: CAPTAIN })).rejects.toBeInstanceOf(
      MemberIssueError
    )
    expect(ledgerInserts()).toHaveLength(0)
  })

  it('captain solve within 7 days pays +5 once, and a second solve does not double', async () => {
    const createdAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
    let solved = false
    let paid = false
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT * FROM member_issues')) {
        return { rows: [solved ? { ...openIssue(createdAt), status: 'solved' } : openIssue(createdAt)] }
      }
      if (text.includes('UPDATE member_issues')) {
        if (solved) return { rows: [] }
        solved = true
        return { rows: [{ ...openIssue(createdAt), status: 'solved', solved_at: new Date(), solved_by: CAPTAIN }] }
      }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        if (paid) throw { code: '23505' }
        paid = true
        return { rows: [{ id: ISSUE, points: 5, kind: 'issue_solved', month: '2026-12' }] }
      }
      return { rows: [] }
    })

    const first = await solveMemberIssue({ issueId: ISSUE, solvedBy: CAPTAIN, actorCaptainId: CAPTAIN })
    expect(first.awarded).toBe(true)
    expect(first.points).toBe(5)
    expect(ledgerInserts()).toHaveLength(1)
    expect(ledgerInserts()[0][1]).toEqual(expect.arrayContaining([CAPTAIN, 5, 'issue_solved', 'member_issue', ISSUE]))

    await expect(solveMemberIssue({ issueId: ISSUE, solvedBy: CAPTAIN, actorCaptainId: CAPTAIN })).rejects.toMatchObject({
      status: 409,
    })
    expect(ledgerInserts()).toHaveLength(1)
  })

  it('solve after 7 days records solved and pays nothing', async () => {
    const createdAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000)
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT * FROM member_issues')) return { rows: [openIssue(createdAt)] }
      if (text.includes('UPDATE member_issues')) {
        return { rows: [{ ...openIssue(createdAt), status: 'solved', solved_at: new Date(), solved_by: CAPTAIN }] }
      }
      return { rows: [] }
    })

    const result = await solveMemberIssue({ issueId: ISSUE, solvedBy: CAPTAIN, actorCaptainId: CAPTAIN })
    expect(result.issue.status).toBe('solved')
    expect(result.awarded).toBe(false)
    expect(result.points).toBe(0)
    expect(ledgerInserts()).toHaveLength(0)
  })

  it('admin solve pays the issue captain', async () => {
    const createdAt = new Date(Date.now() - 60 * 60 * 1000)
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT * FROM member_issues')) return { rows: [openIssue(createdAt)] }
      if (text.includes('UPDATE member_issues')) {
        return { rows: [{ ...openIssue(createdAt), status: 'solved', solved_at: new Date(), solved_by: ADMIN }] }
      }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: ISSUE, points: 5, kind: 'issue_solved', month: '2026-12' }] }
      }
      return { rows: [] }
    })

    const result = await solveMemberIssue({ issueId: ISSUE, solvedBy: ADMIN })
    expect(result.awarded).toBe(true)
    expect(ledgerInserts()[0][1]).toEqual(expect.arrayContaining([CAPTAIN, 5, 'issue_solved']))
  })

  it('solve for a member with no captain writes no ledger row', async () => {
    const createdAt = new Date()
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT * FROM member_issues')) return { rows: [openIssue(createdAt, null)] }
      if (text.includes('UPDATE member_issues')) {
        return { rows: [{ ...openIssue(createdAt, null), status: 'solved', solved_at: new Date(), solved_by: ADMIN }] }
      }
      return { rows: [] }
    })

    const result = await solveMemberIssue({ issueId: ISSUE, solvedBy: ADMIN })
    expect(result.awarded).toBe(false)
    expect(ledgerInserts()).toHaveLength(0)
  })
})

describe('replace captain', () => {
  function mockClient(handler: (sql: string, params?: unknown[]) => { rows: Array<Record<string, unknown>> }) {
    const client = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] }
        return handler(sql, params)
      }),
      release: vi.fn(),
    }
    vi.mocked(getClient).mockResolvedValue(client as never)
    return client
  }

  it('moves chosen members and open issues, transfers lead, suspends the old captain, and leaves ledger history', async () => {
    const client = mockClient((sql) => {
      if (sql.includes('FROM captains c')) {
        return {
          rows: [
            {
              user_id: CAPTAIN,
              region_id: REGION,
              status: 'active',
              region_code: 'NRB',
              lead_captain_id: CAPTAIN,
            },
          ],
        }
      }
      if (sql.includes('FROM users WHERE id')) {
        return { rows: [{ id: REPLACEMENT, name: 'Amina New', role: 'captain', phone: '0712345678' }] }
      }
      if (sql.includes('FROM captains WHERE user_id')) {
        return { rows: [{ user_id: REPLACEMENT, region_id: REGION, status: 'active' }] }
      }
      if (sql.includes('UPDATE users') && sql.includes('captain_id')) {
        return { rows: [{ id: MEMBER }] }
      }
      if (sql.includes('UPDATE member_issues')) return { rows: [{ id: ISSUE }] }
      return { rows: [] }
    })

    const result = await replaceCaptain({ outgoingCaptainId: CAPTAIN, replacementUserId: REPLACEMENT })
    expect(result.movedMembers).toBe(1)
    expect(result.movedIssues).toBe(1)
    expect(result.leadMoved).toBe(true)
    expect(result.promoted).toBe(false)

    const sqls = client.query.mock.calls.map((c) => String(c[0]))
    expect(sqls.some((s) => s.includes('UPDATE users') && s.includes('captain_id'))).toBe(true)
    expect(sqls.some((s) => s.includes('UPDATE member_issues'))).toBe(true)
    expect(sqls.some((s) => s.includes('UPDATE regions SET lead_captain_id'))).toBe(true)
    expect(sqls.some((s) => s.includes("UPDATE captains SET status = 'suspended'"))).toBe(true)
    expect(sqls.some((s) => s.includes('captain_points_ledger'))).toBe(false)
    expect(sqls.some((s) => s.includes('referred_by_captain_id'))).toBe(false)
    expect(sqls.some((s) => s.includes('captain_chosen_at'))).toBe(false)
  })

  it('promotes a member into the outgoing zone', async () => {
    const client = mockClient((sql) => {
      if (sql.includes('FROM captains c')) {
        return {
          rows: [
            {
              user_id: CAPTAIN,
              region_id: REGION,
              status: 'active',
              region_code: 'NRB',
              lead_captain_id: null,
            },
          ],
        }
      }
      if (sql.includes('FROM users WHERE id')) {
        return { rows: [{ id: REPLACEMENT, name: 'Brian Member', role: 'member', phone: '0712345678' }] }
      }
      if (sql.includes('FROM captains WHERE user_id')) return { rows: [] }
      if (sql.includes('FROM regions WHERE id')) return { rows: [{ code: 'NRB' }] }
      if (sql.includes('FROM captains WHERE referral_code')) return { rows: [] }
      if (sql.includes('UPDATE users') && sql.includes('captain_id')) return { rows: [{ id: MEMBER }] }
      if (sql.includes('UPDATE member_issues')) return { rows: [] }
      return { rows: [] }
    })

    const result = await replaceCaptain({ outgoingCaptainId: CAPTAIN, replacementUserId: REPLACEMENT })
    expect(result.promoted).toBe(true)
    const sqls = client.query.mock.calls.map((c) => String(c[0]))
    expect(sqls.some((s) => s.includes('INSERT INTO captains'))).toBe(true)
    expect(sqls.some((s) => s.includes("UPDATE users SET role = 'captain'"))).toBe(true)
  })

  it('rejects a captain from another zone', async () => {
    mockClient((sql) => {
      if (sql.includes('FROM captains c')) {
        return {
          rows: [
            {
              user_id: CAPTAIN,
              region_id: REGION,
              status: 'active',
              region_code: 'NRB',
              lead_captain_id: null,
            },
          ],
        }
      }
      if (sql.includes('FROM users WHERE id')) {
        return { rows: [{ id: OTHER_CAPTAIN, name: 'Other Zone', role: 'captain', phone: '0712345678' }] }
      }
      if (sql.includes('FROM captains WHERE user_id')) {
        return { rows: [{ user_id: OTHER_CAPTAIN, region_id: OTHER_REGION, status: 'active' }] }
      }
      return { rows: [] }
    })

    await expect(
      replaceCaptain({ outgoingCaptainId: CAPTAIN, replacementUserId: OTHER_CAPTAIN })
    ).rejects.toBeInstanceOf(CaptainReplaceError)
  })
})
