import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

import { query } from '../../config/db.js'
import {
  CaptainMessagingError,
  getOrCreateConversation,
  mapMessage,
  normalizeMessageBody,
  postMessage,
  unreadCountForCaptain,
  unreadCountForMember,
} from '../../utils/captainMessaging.js'
import {
  getMyCaptainMessages,
  postMyCaptainMessage,
} from '../../controllers/memberCaptainMessagingController.js'
import { postTeamMessage } from '../../controllers/captainsController.js'

const CAPTAIN_ID = '33333333-3333-4333-8333-333333333333'
const MEMBER_ID = '44444444-4444-4444-8444-444444444444'
const CONV_ID = '66666666-6666-4666-8666-666666666666'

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

beforeEach(() => vi.clearAllMocks())

describe('normalizeMessageBody', () => {
  it('rejects empty bodies', () => {
    expect(() => normalizeMessageBody('   ')).toThrow(CaptainMessagingError)
  })

  it('trims valid bodies', () => {
    expect(normalizeMessageBody('  hello  ')).toBe('hello')
  })
})

describe('mapMessage', () => {
  it('marks mine when sender matches viewer', () => {
    const mapped = mapMessage(
      {
        id: '1',
        sender_id: CAPTAIN_ID,
        body: 'Hi',
        created_at: '2026-01-01',
        read_at: null,
        kind: 'welcome',
      },
      CAPTAIN_ID
    )
    expect(mapped.mine).toBe(true)
    expect(mapped.kind).toBe('welcome')
  })
})

describe('getOrCreateConversation', () => {
  it('returns existing conversation', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM captain_conversations') && sql.includes('SELECT id')) {
        return {
          rows: [
            {
              id: CONV_ID,
              captain_id: CAPTAIN_ID,
              member_id: MEMBER_ID,
              created_at: '2026-01-01',
              last_message_at: '2026-01-02',
            },
          ],
        }
      }
      return undefined
    })
    const row = await getOrCreateConversation(CAPTAIN_ID, MEMBER_ID)
    expect(row.id).toBe(CONV_ID)
  })
})

describe('postMessage', () => {
  it('inserts and updates last_message_at', async () => {
    routeQueries((sql) => {
      if (sql.includes('INSERT INTO captain_messages')) {
        return {
          rows: [
            {
              id: 'm1',
              sender_id: CAPTAIN_ID,
              body: 'Hello',
              created_at: '2026-01-01',
              read_at: null,
              kind: 'message',
            },
          ],
        }
      }
      if (sql.includes('UPDATE captain_conversations')) return { rows: [] }
      return undefined
    })
    const msg = await postMessage({ conversationId: CONV_ID, senderId: CAPTAIN_ID, body: 'Hello' })
    expect(msg.body).toBe('Hello')
    expect(msg.mine).toBe(true)
  })
})

describe('unread counts', () => {
  it('counts unread for captain and member', async () => {
    routeQueries((sql) => {
      if (sql.includes('c.captain_id = $1')) return { rows: [{ cnt: 2 }] }
      if (sql.includes('c.member_id = $1')) return { rows: [{ cnt: 1 }] }
      return undefined
    })
    expect(await unreadCountForCaptain(CAPTAIN_ID)).toBe(2)
    expect(await unreadCountForMember(MEMBER_ID)).toBe(1)
  })
})

describe('member captain messaging endpoints', () => {
  it('returns empty when the member has no captain', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM users m') && sql.includes('JOIN captains')) return { rows: [] }
      return undefined
    })
    const res = makeRes()
    await getMyCaptainMessages({ user: { id: MEMBER_ID } } as any, res)
    expect(res.json).toHaveBeenCalledWith({
      conversation: null,
      messages: [],
      captain: null,
      unreadCount: 0,
    })
  })

  it('rejects post when no captain assigned', async () => {
    routeQueries((sql) => {
      if (sql.includes('FROM users m') && sql.includes('JOIN captains')) return { rows: [] }
      return undefined
    })
    const res = makeRes()
    await postMyCaptainMessage({ user: { id: MEMBER_ID }, body: { body: 'Hi' } } as any, res)
    expect(res.status).toHaveBeenCalledWith(400)
  })
})

describe('captain postTeamMessage', () => {
  it('rejects non-registered members', async () => {
    routeQueries((sql) => {
      if (sql.includes('SELECT status FROM captains')) return { rows: [{ status: 'active' }] }
      if (sql.includes('SELECT name FROM users') && sql.includes('captain_id = $2')) return { rows: [] }
      return undefined
    })
    const res = makeRes()
    await postTeamMessage(
      { user: { id: CAPTAIN_ID }, params: { memberId: MEMBER_ID }, body: { body: 'Hi' } } as any,
      res
    )
    expect(res.status).toHaveBeenCalledWith(403)
  })
})
