import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

vi.mock('../../utils/coachWelcome.js', () => ({ sendWelcomeMessage: vi.fn().mockResolvedValue(true) }))

import { query } from '../../config/db.js'
import { sendWelcomeMessage } from '../../utils/coachWelcome.js'
import { enrollProgram, getMyPrograms, isEnrollable, sanitizeQuizAnswers } from '../../controllers/programsController.js'

const USER_ID = '22222222-2222-4222-8222-222222222222'
const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
const makeReq = (body: any = {}) => ({ body, user: { id: USER_ID, email: 'a@b.c', role: 'member' } }) as any

const PROGRAMS: Record<string, { id: string; slug: string; status: string; price: number }> = {
  foundations: { id: 'foundations', slug: 'couch-to-5k', status: 'published', price: 0 },
  fat_loss: { id: 'fat_loss', slug: 'fat-loss', status: 'published', price: 3497 },
  free_draft: { id: 'free_draft', slug: 'free-draft', status: 'draft', price: 0 },
}

const insertCalls = () =>
  vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO program_enrollments')) as any[]

interface Scenario {
  inserted?: Record<string, unknown>
  /** Gender saved on the member. Null means they have not picked one. */
  gender?: 'woman' | 'man' | null
  /** The member already holds an active place in this program. */
  alreadyEnrolled?: boolean
  batches?: { id: string; start: string; closes: string }[]
}

function routeQueries(inserted: Record<string, unknown> = {}, scenario: Scenario = {}) {
  const gender = scenario.gender === undefined ? 'woman' : scenario.gender
  vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
    if (sql.includes('SELECT gender FROM users')) return { rows: [{ gender }] }
    if (sql.includes('SELECT e.status, e.batch_id FROM program_enrollments')) {
      return { rows: scenario.alreadyEnrolled ? [{ status: 'active', batch_id: null }] : [] }
    }
    if (sql.includes('FROM program_batches b') && !sql.includes('program_batch_weeks')) {
      return {
        rows: (scenario.batches ?? [])
          .filter((b) => !Array.isArray(params[0]) || params[0].includes(b.id))
          .map((b) => ({
          id: b.id,
          program_id: 'foundations',
          name: `Batch ${b.id}`,
          status: 'scheduled',
          start_date: b.start,
          enrol_closes_on: b.closes,
          graduation_date: null,
        })),
      }
    }
    if (sql.includes('FROM program_batch_weeks')) return { rows: [] }

    if (sql.includes('FROM programs WHERE id = $1 OR slug = $1')) {
      const p = Object.values(PROGRAMS).find((x) => x.id === params[0] || x.slug === params[0])
      return { rows: p ? [{ ...p, name: p.id, is_core: true, sort_order: 1 }] : [] }
    }
    if (sql.includes("state = 'published'")) {
      const p = PROGRAMS[params[0]]
      return { rows: p ? [{ content: { page: { price: p.price }, card: {}, plan: {}, weeks: [] } }] : [] }
    }
    if (sql.includes('INSERT INTO program_enrollments')) return { rows: [inserted] }
    return { rows: [] }
  }) as any)
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(sendWelcomeMessage).mockClear()
})

describe('enrollProgram', () => {
  it('joins the free program and returns 201', async () => {
    const row = { program: 'foundations', status: 'active', amount: 0, enrolled_at: '2026-10-27T10:00:00Z' }
    routeQueries(row)
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'foundations' }), res)
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json).toHaveBeenCalledWith({ ...row, batch: null })
    const [sql, params] = insertCalls()[0]
    expect(sql).toContain('ON CONFLICT (user_id, program)')
    expect(params).toEqual([USER_ID, 'foundations', null, null])
  })

  it('accepts the slug and stores the program id', async () => {
    routeQueries()
    await enrollProgram(makeReq({ program: 'couch-to-5k' }), makeRes())
    expect(insertCalls()[0][1][1]).toBe('foundations')
  })

  it('refuses paid programs with 409 until paid joining opens', async () => {
    routeQueries()
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'fat_loss' }), res)
    expect(res.status).toHaveBeenCalledWith(409)
    expect(res.json).toHaveBeenCalledWith({ error: 'Coming soon' })
    expect(insertCalls()).toHaveLength(0)
  })

  it('refuses programs that are not published', async () => {
    routeQueries()
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'free_draft' }), res)
    expect(res.status).toHaveBeenCalledWith(409)
    expect(insertCalls()).toHaveLength(0)
  })

  it('rejects unknown programs with 400', async () => {
    routeQueries()
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'nope' }), res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(insertCalls()).toHaveLength(0)
  })

  it('stores only the known quiz answers', async () => {
    routeQueries()
    await enrollProgram(
      makeReq({ program: 'foundations', quizAnswers: { goal: 'move', experience: 'none', days: 'few', admin: true } }),
      makeRes()
    )
    const [, params] = insertCalls()[0]
    expect(JSON.parse(params[2])).toEqual({ goal: 'move', experience: 'none', days: 'few' })
  })

  it('asks for Women or Men when the member has not chosen one', async () => {
    routeQueries({}, { gender: null })
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'foundations' }), res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'GENDER_REQUIRED' }))
    expect(insertCalls()).toHaveLength(0)
  })

  it('takes the gender from the finder answer when none is saved', async () => {
    routeQueries({}, { gender: null })
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'foundations', quizAnswers: { version: 2, answers: { sex: 'men' } } }), res)
    expect(res.status).toHaveBeenCalledWith(201)
    const saved = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('UPDATE users SET gender'))
    expect((saved as any[])[1]).toEqual(['man', USER_ID])
  })

  it('puts the member in the batch whose enrolment is open', async () => {
    const day = new Date(Date.now() + 3 * 3600_000 + 5 * 86_400_000).toISOString().slice(0, 10)
    routeQueries({ program: 'foundations' }, { batches: [{ id: 'b1', start: day, closes: day }] })
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'foundations' }), res)
    expect(res.status).toHaveBeenCalledWith(201)
    expect(insertCalls()[0][1][3]).toBe('b1')
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ batch: expect.objectContaining({ id: 'b1' }) }))
  })

  it('sends the coach welcome message once, when the member first joins', async () => {
    routeQueries({ program: 'foundations', status: 'active', amount: 0, enrolled_at: '2026-10-27T10:00:00Z' })
    await enrollProgram(makeReq({ program: 'foundations' }), makeRes())
    expect(sendWelcomeMessage).toHaveBeenCalledTimes(1)
    expect(sendWelcomeMessage).toHaveBeenCalledWith({ userId: USER_ID, programId: 'foundations' })
  })

  it('does not send a second welcome when the member was already enrolled', async () => {
    routeQueries({ program: 'foundations' }, { alreadyEnrolled: true })
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'foundations' }), res)
    expect(res.status).toHaveBeenCalledWith(201)
    expect(sendWelcomeMessage).not.toHaveBeenCalled()
  })

  it('does not send a welcome when joining is refused', async () => {
    routeQueries({}, { gender: null })
    await enrollProgram(makeReq({ program: 'foundations' }), makeRes())
    expect(sendWelcomeMessage).not.toHaveBeenCalled()
  })

  it('blocks joining when every batch has closed enrolment', async () => {
    routeQueries({}, { batches: [{ id: 'old', start: '2020-01-10', closes: '2020-01-05' }] })
    const res = makeRes()
    await enrollProgram(makeReq({ program: 'foundations' }), res)
    expect(res.status).toHaveBeenCalledWith(409)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'ENROLMENT_CLOSED' }))
    expect(insertCalls()).toHaveLength(0)
  })
})

describe('isEnrollable', () => {
  const row = { id: 'x', slug: 'x', name: 'X', status: 'published', is_core: false, sort_order: 1 } as const
  const content = (price: number) => ({ page: { price } }) as any

  it('allows only published free programs with content', () => {
    expect(isEnrollable(row, content(0))).toBe(true)
    expect(isEnrollable(row, content(100))).toBe(false)
    expect(isEnrollable({ ...row, status: 'archived' }, content(0))).toBe(false)
    expect(isEnrollable(row, null)).toBe(false)
  })
})

describe('sanitizeQuizAnswers', () => {
  it('returns null for missing or invalid input', () => {
    expect(sanitizeQuizAnswers(undefined)).toBeNull()
    expect(sanitizeQuizAnswers('x')).toBeNull()
    expect(sanitizeQuizAnswers([])).toBeNull()
    expect(sanitizeQuizAnswers({ goal: 5 })).toBeNull()
  })

  it('drops overly long values', () => {
    expect(sanitizeQuizAnswers({ goal: 'x'.repeat(50), days: 'most' })).toEqual({ days: 'most' })
  })

  it('keeps a versioned finder payload and strips medical answers', () => {
    expect(
      sanitizeQuizAnswers({
        version: 2,
        answers: { goal: 'lose_fat', h5: 'yes', name: 'Amina' },
        heartLung: 'yes',
      })
    ).toEqual({
      version: 2,
      answers: { goal: 'lose_fat', name: 'Amina' },
    })
  })
})

describe('getMyPrograms', () => {
  it('lists the user enrolments', async () => {
    vi.mocked(query).mockResolvedValueOnce({ rows: [{ program: 'foundations' }] } as any)
    const res = makeRes()
    await getMyPrograms(makeReq(), res)
    expect(res.json).toHaveBeenCalledWith([{ program: 'foundations' }])
    expect((vi.mocked(query).mock.calls[0] as any[])[1]).toEqual([USER_ID])
  })
})
