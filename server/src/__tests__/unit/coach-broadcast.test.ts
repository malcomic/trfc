import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/programCatalog.js', () => ({ findProgram: vi.fn(), getPublishedContent: vi.fn() }))

import { query } from '../../config/db.js'
import { postBroadcast } from '../../controllers/coachMessagingController.js'
import { expandFirstName, normalizeRecipients } from '../../utils/coachBroadcast.js'

const COACH = '11111111-1111-4111-8111-111111111111'
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
const req = (body: unknown) => ({ user: { id: COACH }, params: {}, body }) as any

/** The coach has one program and A, B are in it; C is not. */
function routeQueries(options: { failFor?: string } = {}) {
  const sent: { conversation: string; body: string }[] = []
  vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
    if (sql.includes('FROM coach_program_assignments WHERE coach_id')) return { rows: [{ program_id: 'foundations' }] }
    if (sql.includes('FROM program_enrollments pe')) {
      return {
        rows: [
          { user_id: A, program: 'foundations', name: 'Amina Wanjiru' },
          { user_id: B, program: 'foundations', name: 'Brian Otieno' },
        ].filter((r) => params[1].includes(r.user_id)),
      }
    }
    if (sql.includes('FROM coach_conversations') && sql.includes('WHERE program_id')) {
      return { rows: [{ id: `conv-${params[1]}` }] }
    }
    if (sql.includes('INSERT INTO coach_messages')) {
      if (options.failFor && params[0] === `conv-${options.failFor}`) throw new Error('db down')
      sent.push({ conversation: params[0], body: params[2] })
      return { rows: [{ id: 'm', sender_id: COACH, body: params[2], created_at: new Date(), read_at: null, kind: 'message' }] }
    }
    return { rows: [] }
  }) as any)
  return sent
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('expandFirstName', () => {
  it('uses the first name, or "there" when there is none', () => {
    expect(expandFirstName('Hi {first_name}, hi {first_name}', 'Amina Wanjiru')).toBe('Hi Amina, hi Amina')
    expect(expandFirstName('Hi {first_name}', '')).toBe('Hi there')
    expect(expandFirstName('Hi {first_name}', null)).toBe('Hi there')
  })
})

describe('normalizeRecipients', () => {
  it('removes duplicates', () => {
    const list = normalizeRecipients([
      { programId: 'foundations', userId: A },
      { programId: 'foundations', userId: A },
      { programId: 'other', userId: A },
    ])
    expect(list).toHaveLength(2)
  })

  it('rejects an empty or malformed list', () => {
    expect(() => normalizeRecipients([])).toThrow()
    expect(() => normalizeRecipients('x')).toThrow()
    expect(() => normalizeRecipients([{ programId: 'foundations' }])).toThrow()
  })

  it('rejects more than 70 members', () => {
    const many = Array.from({ length: 71 }, (_, i) => ({ programId: 'foundations', userId: `user-${i}` }))
    expect(() => normalizeRecipients(many)).toThrow(/70/)
    expect(normalizeRecipients(many.slice(0, 70))).toHaveLength(70)
  })
})

describe('postBroadcast', () => {
  it('sends each member their own message with their first name', async () => {
    const sent = routeQueries()
    const res = makeRes()
    await postBroadcast(
      req({
        recipients: [
          { programId: 'foundations', userId: A },
          { programId: 'foundations', userId: B },
        ],
        body: 'Hi {first_name}, well done this week',
      }),
      res
    )
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json).toHaveBeenCalledWith({ sent: 2, failed: [] })
    expect(sent).toEqual([
      { conversation: `conv-${A}`, body: 'Hi Amina, well done this week' },
      { conversation: `conv-${B}`, body: 'Hi Brian, well done this week' },
    ])
  })

  it('sends one message to a member listed twice', async () => {
    const sent = routeQueries()
    const res = makeRes()
    await postBroadcast(
      req({
        recipients: [
          { programId: 'foundations', userId: A },
          { programId: 'foundations', userId: A },
        ],
        body: 'Hello',
      }),
      res
    )
    expect(sent).toHaveLength(1)
    expect(res.json).toHaveBeenCalledWith({ sent: 1, failed: [] })
  })

  it('reports a member who is not in the coach programs and still sends the rest', async () => {
    const sent = routeQueries()
    const res = makeRes()
    await postBroadcast(
      req({
        recipients: [
          { programId: 'foundations', userId: A },
          { programId: 'foundations', userId: C },
          { programId: 'secret_program', userId: B },
          { programId: 'foundations', userId: 'not-an-id' },
        ],
        body: 'Hello',
      }),
      res
    )
    const result = res.json.mock.calls[0][0]
    expect(result.sent).toBe(1)
    expect(result.failed.map((f: any) => f.userId)).toEqual([C, B, 'not-an-id'])
    expect(sent).toHaveLength(1)
  })

  it('keeps going when one message fails', async () => {
    const sent = routeQueries({ failFor: A })
    const res = makeRes()
    await postBroadcast(
      req({
        recipients: [
          { programId: 'foundations', userId: A },
          { programId: 'foundations', userId: B },
        ],
        body: 'Hello',
      }),
      res
    )
    const result = res.json.mock.calls[0][0]
    expect(result.sent).toBe(1)
    expect(result.failed).toEqual([{ programId: 'foundations', userId: A, reason: 'Could not send' }])
    expect(sent).toHaveLength(1)
  })

  it('rejects an empty message and sends nothing', async () => {
    routeQueries()
    const res = makeRes()
    await postBroadcast(req({ recipients: [{ programId: 'foundations', userId: A }], body: '   ' }), res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('INSERT INTO coach_messages'))).toBe(false)
  })

  it('rejects a list over the limit', async () => {
    routeQueries()
    const res = makeRes()
    const recipients = Array.from({ length: 71 }, (_, i) => ({ programId: 'foundations', userId: `user-${i}` }))
    await postBroadcast(req({ recipients, body: 'Hello' }), res)
    expect(res.status).toHaveBeenCalledWith(400)
  })
})
