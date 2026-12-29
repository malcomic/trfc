import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

import { query } from '../../config/db.js'
import {
  CaptainMemberActionError,
  assertMyMember,
  logFollowUp,
  logWelcome,
} from '../../utils/captainMemberActions.js'
import { postTeamFollowUp, postTeamWelcome } from '../../controllers/captainsController.js'

const CAPTAIN_ID = '33333333-3333-4333-8333-333333333333'
const OTHER_CAPTAIN = '55555555-5555-4555-8555-555555555555'
const MEMBER_ID = '44444444-4444-4444-8444-444444444444'
const CONV_ID = '66666666-6666-4666-8666-666666666666'
const BODY = 'Welcome to TRFC!'

type Handler = (sql: string, params: any[]) => { rows: any[]; rowCount?: number } | undefined

function routeQueries(handler: Handler) {
  vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
    return handler(sql, params) ?? { rows: [], rowCount: 0 }
  }) as any)
}

const makeRes = () => {
  const res: any = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  }
  return res
}

const callMatching = (fragment: string) =>
  vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes(fragment))

beforeEach(() => vi.clearAllMocks())

function stubMessagingAndMember(opts?: {
  whatsapp?: string | null
  alreadyWelcomed?: boolean
  status?: string
  followUps?: number
}) {
  const whatsapp = opts?.whatsapp ?? null
  const status = opts?.status ?? 'new'
  let followUps = opts?.followUps ?? 0
  routeQueries((sql, params) => {
    if (sql.includes('SELECT status FROM captains')) {
      return { rows: [{ status: 'active' }] }
    }
    if (sql.includes('SELECT name FROM users') && sql.includes('captain_id = $2')) {
      if (params[1] !== CAPTAIN_ID) return { rows: [] }
      return { rows: [{ name: 'Jane' }] }
    }
    if (sql.includes("kind = 'welcome'") && sql.includes('SELECT created_at FROM captain_member_actions')) {
      return { rows: opts?.alreadyWelcomed ? [{ created_at: '2026-01-01' }] : [] }
    }
    if (sql.includes('FROM captain_conversations') && sql.includes('SELECT id')) {
      return {
        rows: [
          {
            id: CONV_ID,
            captain_id: CAPTAIN_ID,
            member_id: MEMBER_ID,
            created_at: '2026-01-01',
            last_message_at: '2026-01-01',
          },
        ],
      }
    }
    if (sql.includes('INSERT INTO captain_conversations')) {
      return {
        rows: [
          {
            id: CONV_ID,
            captain_id: CAPTAIN_ID,
            member_id: MEMBER_ID,
            created_at: '2026-01-01',
            last_message_at: '2026-01-01',
          },
        ],
      }
    }
    if (sql.includes('INSERT INTO captain_messages')) {
      return {
        rows: [
          {
            id: 'msg-1',
            sender_id: CAPTAIN_ID,
            body: params[2],
            created_at: '2026-12-18T10:00:00.000Z',
            read_at: null,
            kind: params[3],
          },
        ],
      }
    }
    if (sql.includes('UPDATE captain_conversations')) return { rows: [] }
    if (sql.includes('captain_whatsapp_shares')) {
      return { rows: [{ whatsapp }] }
    }
    if (sql.includes('INSERT INTO captain_member_actions') && sql.includes('welcome')) {
      return { rows: [{ id: 'action-welcome-1', created_at: '2026-12-18T10:00:00.000Z' }] }
    }
    if (sql.includes('INSERT INTO captain_member_actions') && sql.includes('follow_up')) {
      followUps += 1
      return { rows: [{ id: `action-follow-up-${followUps}` }], rowCount: 1 }
    }
    if (
      (sql.includes('FROM captain_points_settings') && !sql.includes('member_status')) ||
      sql.includes('INSERT INTO captain_points_ledger')
    ) {
      return { rows: [] }
    }
    if (sql.includes('SUM(points)') && sql.includes('captain_points_ledger')) {
      return { rows: [{ total: 0 }] }
    }
    if (sql.includes('FROM member_status m') && sql.includes('m.id = $2')) {
      return {
        rows: [
          {
            status: followUps >= 2 && status !== 'new' && status !== 'active' ? 'flagged' : status === 'flagged' ? 'flagged' : status,
            follow_up_count: followUps,
            welcomed_at: opts?.alreadyWelcomed ? '2026-01-01' : null,
          },
        ],
      }
    }
    return undefined
  })
}

describe('assertMyMember', () => {
  it('allows any active captain for members registered under them (lead and non-lead same path)', async () => {
    stubMessagingAndMember()
    await expect(assertMyMember(CAPTAIN_ID, MEMBER_ID)).resolves.toEqual({ name: 'Jane' })
    await expect(assertMyMember(OTHER_CAPTAIN, MEMBER_ID)).rejects.toBeInstanceOf(CaptainMemberActionError)
  })
})

describe('logWelcome', () => {
  it('rejects empty body', async () => {
    stubMessagingAndMember()
    await expect(logWelcome(CAPTAIN_ID, MEMBER_ID, '  ')).rejects.toMatchObject({ status: 400 })
  })

  it('posts an in-app welcome and logs channel app', async () => {
    stubMessagingAndMember({ whatsapp: '254712345678' })
    const result = await logWelcome(CAPTAIN_ID, MEMBER_ID, BODY)
    expect(result.welcomed_at).toBe('2026-12-18T10:00:00.000Z')
    expect(result.whatsapp).toBe('254712345678')
    expect(result.message.kind).toBe('welcome')
    expect(result.message.body).toBe(BODY)
    const actionInsert = callMatching('INSERT INTO captain_member_actions')
    expect(String(actionInsert?.[0])).toContain("'app'")
    expect(actionInsert?.[1]).toEqual([CAPTAIN_ID, MEMBER_ID])
    const msgInsert = callMatching('INSERT INTO captain_messages')
    expect(msgInsert?.[1]?.[3]).toBe('welcome')
  })

  it('allows welcome after the new window when never welcomed', async () => {
    stubMessagingAndMember({ status: 'active', whatsapp: null })
    const result = await logWelcome(CAPTAIN_ID, MEMBER_ID, BODY)
    expect(result.welcomed_at).toBeTruthy()
    expect(result.whatsapp).toBeNull()
    expect(String(callMatching('INSERT INTO captain_member_actions')?.[0])).toContain("'app'")
  })

  it('rejects a second welcome', async () => {
    stubMessagingAndMember({ alreadyWelcomed: true })
    await expect(logWelcome(CAPTAIN_ID, MEMBER_ID, BODY)).rejects.toMatchObject({
      status: 409,
      message: 'You already welcomed this member',
    })
  })
})

describe('logFollowUp', () => {
  it('blocks follow-up when the member is active or new', async () => {
    stubMessagingAndMember({ status: 'active' })
    await expect(logFollowUp(CAPTAIN_ID, MEMBER_ID, BODY)).rejects.toMatchObject({ status: 400 })

    stubMessagingAndMember({ status: 'new' })
    await expect(logFollowUp(CAPTAIN_ID, MEMBER_ID, BODY)).rejects.toMatchObject({ status: 400 })
  })

  it('allows follow-up when at risk, posts follow_up message, increments count', async () => {
    stubMessagingAndMember({ status: 'at_risk', followUps: 1, whatsapp: null })
    const first = await logFollowUp(CAPTAIN_ID, MEMBER_ID, 'We missed you')
    expect(first.follow_up_count).toBe(2)
    expect(first.status).toBe('flagged')
    expect(first.message.kind).toBe('follow_up')
    expect(String(callMatching('INSERT INTO captain_member_actions')?.[0])).toContain("'app'")
    expect(callMatching('INSERT INTO captain_member_actions')?.[1]).toEqual([CAPTAIN_ID, MEMBER_ID])
  })

  it('allows follow-up when already flagged', async () => {
    stubMessagingAndMember({ status: 'flagged', followUps: 2, whatsapp: '254700000000' })
    const result = await logFollowUp(CAPTAIN_ID, MEMBER_ID, 'Checking in again')
    expect(result.follow_up_count).toBe(3)
    expect(result.status).toBe('flagged')
    expect(result.whatsapp).toBe('254700000000')
  })
})

describe('team action endpoints', () => {
  it('postTeamWelcome requires body and returns message', async () => {
    stubMessagingAndMember({ whatsapp: null })
    const res = makeRes()
    await postTeamWelcome(
      { user: { id: CAPTAIN_ID }, params: { memberId: MEMBER_ID }, body: { body: BODY } } as any,
      res
    )
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        welcomed_at: expect.any(String),
        whatsapp: null,
        message: expect.objectContaining({ kind: 'welcome', body: BODY }),
      })
    )
  })

  it('postTeamFollowUp returns 400 when not at risk', async () => {
    stubMessagingAndMember({ status: 'active' })
    const res = makeRes()
    await postTeamFollowUp(
      { user: { id: CAPTAIN_ID }, params: { memberId: MEMBER_ID }, body: { body: BODY } } as any,
      res
    )
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      error: 'Follow-up is only for members who are at risk or flagged',
    })
  })
})
