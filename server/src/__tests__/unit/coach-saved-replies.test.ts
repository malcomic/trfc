import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import {
  getWelcomeTemplateSetting,
  getSavedReplies,
  postSavedReply,
  putSavedReply,
  putWelcomeTemplateSetting,
  removeSavedReply,
} from '../../controllers/coachSettingsController.js'
import { DEFAULT_WELCOME_TEMPLATE } from '../../utils/coachWelcome.js'
import { STARTER_REPLIES } from '../../utils/coachSavedReplies.js'

const COACH = '11111111-1111-4111-8111-111111111111'
const REPLY_ID = '22222222-2222-4222-8222-222222222222'

const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
const req = (extra: Record<string, unknown> = {}) => ({ user: { id: COACH }, params: {}, body: {}, ...extra }) as any

const row = (n: number) => ({ id: `id-${n}`, title: `Title ${n}`, body: `Body ${n}`, sort_order: n })

beforeEach(() => {
  vi.mocked(query).mockReset()
})

describe('saved replies', () => {
  it('adds five starter replies the first time a coach opens them', async () => {
    let inserted = 0
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('INSERT INTO coach_saved_replies')) {
        inserted += 1
        return { rows: [] }
      }
      if (sql.includes('LIMIT 1')) return { rows: [] }
      if (sql.includes('FROM coach_saved_replies')) {
        return { rows: inserted === 0 ? [] : STARTER_REPLIES.map((_, i) => row(i)) }
      }
      return { rows: [] }
    }) as any)

    const res = makeRes()
    await getSavedReplies(req(), res)
    expect(inserted).toBe(5)
    expect(res.json.mock.calls[0][0].replies).toHaveLength(5)
  })

  it('does not add starters again when the coach deleted them all', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('LIMIT 1')) return { rows: [{ '?column?': 1 }] }
      return { rows: [] }
    }) as any)
    const res = makeRes()
    await getSavedReplies(req(), res)
    expect(res.json.mock.calls[0][0].replies).toEqual([])
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('INSERT'))).toBe(false)
  })

  it('creates a reply at the end of the list', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('COUNT(*)')) return { rows: [{ cnt: 3, top: 2 }] }
      if (sql.includes('INSERT INTO coach_saved_replies')) return { rows: [row(3)] }
      return { rows: [] }
    }) as any)
    const res = makeRes()
    await postSavedReply(req({ body: { title: ' Hello ', body: ' Hi {first_name} ' } }), res)
    expect(res.status).toHaveBeenCalledWith(201)
    const insert = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO coach_saved_replies'))!
    expect(insert[1]).toEqual([COACH, 'Hello', 'Hi {first_name}', 3])
  })

  it('stops at 30 replies', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [{ cnt: 30, top: 29 }] } as any)
    const res = makeRes()
    await postSavedReply(req({ body: { title: 'One more', body: 'Text' } }), res)
    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('rejects empty and too long replies', async () => {
    for (const body of [
      { title: '', body: 'Text' },
      { title: 'Title', body: '   ' },
      { title: 'x'.repeat(61), body: 'Text' },
      { title: 'Title', body: 'x'.repeat(1001) },
    ]) {
      const res = makeRes()
      await postSavedReply(req({ body }), res)
      expect(res.status).toHaveBeenCalledWith(400)
    }
  })

  it('only changes a reply the coach owns', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    const res = makeRes()
    await putSavedReply(req({ params: { id: REPLY_ID }, body: { title: 'T', body: 'B' } }), res)
    expect(res.status).toHaveBeenCalledWith(404)
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([REPLY_ID, COACH, 'T', 'B'])
  })

  it('returns 404 for an id that is not an id', async () => {
    const res = makeRes()
    await removeSavedReply(req({ params: { id: 'nope' } }), res)
    expect(res.status).toHaveBeenCalledWith(404)
    expect(query).not.toHaveBeenCalled()
  })

  it('deletes a reply the coach owns', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [{ id: REPLY_ID }] } as any)
    const res = makeRes()
    await removeSavedReply(req({ params: { id: REPLY_ID } }), res)
    expect(res.json).toHaveBeenCalledWith({ ok: true })
  })
})

describe('welcome template setting', () => {
  it('returns the default with a preview when the coach has not written one', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [{ welcome_template: null }] } as any)
    const res = makeRes()
    await getWelcomeTemplateSetting(req(), res)
    const payload = res.json.mock.calls[0][0]
    expect(payload.template).toBe(DEFAULT_WELCOME_TEMPLATE)
    expect(payload.isDefault).toBe(true)
    expect(payload.preview).toContain('Hi Amina')
  })

  it('saves a template', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    const res = makeRes()
    await putWelcomeTemplateSetting(req({ body: { template: 'Hello {first_name}' } }), res)
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([COACH, 'Hello {first_name}'])
    expect(res.json.mock.calls[0][0]).toMatchObject({ template: 'Hello {first_name}', isDefault: false, preview: 'Hello Amina' })
  })

  it('resets to the default when the text is empty', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    const res = makeRes()
    await putWelcomeTemplateSetting(req({ body: { template: '   ' } }), res)
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([COACH, null])
    expect(res.json.mock.calls[0][0].isDefault).toBe(true)
  })

  it('previews without saving', async () => {
    const res = makeRes()
    await putWelcomeTemplateSetting(req({ body: { template: 'Hey {first_name}, {mistake}', preview: true } }), res)
    expect(query).not.toHaveBeenCalled()
    expect(res.json.mock.calls[0][0].preview).toBe('Hey Amina,')
  })

  it('rejects a template that is too long', async () => {
    const res = makeRes()
    await putWelcomeTemplateSetting(req({ body: { template: 'x'.repeat(1001) } }), res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(query).not.toHaveBeenCalled()
  })
})
