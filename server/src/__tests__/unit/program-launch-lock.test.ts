import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/coachWelcome.js', () => ({ sendWelcomeMessage: vi.fn().mockResolvedValue(true) }))

import { query } from '../../config/db.js'
import { paidProgramLock, paidProgramsOpenOn, lockedBody } from '../../config/programLaunch.js'
import {
  getProgramPlan,
  getProgramProgress,
  getProgramWeek,
  setSessionProgress,
  submitCheckin,
} from '../../controllers/programsController.js'
import { getFreeze, startFreeze } from '../../controllers/programFreezeController.js'

const USER_ID = '22222222-2222-4222-8222-222222222222'
const OPEN_ON = '2027-01-04'

const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
const makeReq = (program: string, extra: Record<string, unknown> = {}) =>
  ({
    params: { program, week: '1', day: '1' },
    body: {},
    user: { id: USER_ID, email: 'a@b.c', role: 'member' },
    ...extra,
  }) as any

const PROGRAMS: Record<string, { id: string; slug: string; price: number }> = {
  foundations: { id: 'foundations', slug: 'couch-to-5k', price: 0 },
  fat_loss: { id: 'fat_loss', slug: 'fat-loss', price: 3497 },
}

const CONTENT = (price: number) => ({
  page: { price },
  card: {},
  plan: { howYourWeekWorks: ['a'], howWeeksOpen: ['b'], graduation: { heading: 'g' }, checkinQuestions: [] },
  weeks: [
    {
      week: 1,
      title: 'Secret week title',
      summary: 'Secret summary',
      purpose: 'p',
      coachNote: '',
      voiceNoteUrl: null,
      tip: '',
      days: [{ day: 1, kind: 'run', title: 'Secret workout', steps: { warmUp: [], coolDown: [] } }],
    },
  ],
})

function routeQueries() {
  vi.mocked(query).mockImplementation((async (sql: string, params: any[] = []) => {
    if (sql.includes('FROM programs WHERE id = $1 OR slug = $1')) {
      const p = Object.values(PROGRAMS).find((x) => x.id === params[0] || x.slug === params[0])
      return { rows: p ? [{ ...p, name: p.id, status: 'published', is_core: true, sort_order: 1 }] : [] }
    }
    if (sql.includes("state = 'published'")) {
      const p = PROGRAMS[params[0]]
      return { rows: p ? [{ content: CONTENT(p.price) }] : [] }
    }
    // The member is enrolled in everything.
    if (sql.includes("status = 'active'") && sql.includes('SELECT 1 FROM program_enrollments')) return { rows: [{}] }
    return { rows: [] }
  }) as any)
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  routeQueries()
  vi.stubEnv('PAID_PROGRAMS_OPEN_ON', OPEN_ON)
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-10T09:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('paidProgramLock', () => {
  it('locks a paid program before the launch day', () => {
    expect(paidProgramLock(3497, '2027-01-03', OPEN_ON)).toEqual({ opensOn: OPEN_ON })
  })

  it('opens on the launch day and after', () => {
    expect(paidProgramLock(3497, '2027-01-04', OPEN_ON)).toBeNull()
    expect(paidProgramLock(3497, '2027-02-01', OPEN_ON)).toBeNull()
  })

  it('never locks a free program', () => {
    expect(paidProgramLock(0, '2026-12-10', OPEN_ON)).toBeNull()
    expect(paidProgramLock(undefined, '2026-12-10', OPEN_ON)).toBeNull()
  })

  it('locks nothing when no launch day is set', () => {
    expect(paidProgramLock(3497, '2026-12-10', '')).toBeNull()
  })

  it('reads the launch day from the environment and ignores invalid values', () => {
    expect(paidProgramsOpenOn()).toBe(OPEN_ON)
    vi.stubEnv('PAID_PROGRAMS_OPEN_ON', 'January')
    expect(paidProgramsOpenOn()).toBe('')
    vi.stubEnv('PAID_PROGRAMS_OPEN_ON', '')
    expect(paidProgramsOpenOn()).toBe('')
  })

  it('words the locked answer with the opening day', () => {
    expect(lockedBody({ opensOn: OPEN_ON })).toEqual({
      error: 'Your program opens on Monday 4 January',
      locked: true,
      opensOn: OPEN_ON,
    })
  })
})

describe('paid program before the launch day', () => {
  it('sends only the name and the opening day from /plan', async () => {
    const res = makeRes()
    await getProgramPlan(makeReq('fat_loss'), res)
    expect(res.status).not.toHaveBeenCalled()
    expect(res.json).toHaveBeenCalledWith({
      program: 'fat_loss',
      slug: 'fat-loss',
      name: 'fat_loss',
      locked: true,
      opensOn: OPEN_ON,
    })
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('Secret')
  })

  it.each([
    ['week', getProgramWeek],
    ['progress', getProgramProgress],
    ['session progress', setSessionProgress],
    ['check-in', submitCheckin],
  ])('answers 423 for %s without any program content', async (_name, handler) => {
    const res = makeRes()
    await (handler as any)(makeReq('fat_loss', { body: { done: true, answers: {} } }), res)
    expect(res.status).toHaveBeenCalledWith(423)
    const body = res.json.mock.calls[0][0]
    expect(body).toMatchObject({ locked: true, opensOn: OPEN_ON })
    expect(JSON.stringify(body)).not.toContain('Secret')
  })

  it('answers 423 for the freeze endpoints', async () => {
    for (const handler of [getFreeze, startFreeze]) {
      const res = makeRes()
      await handler(makeReq('fat_loss'), res)
      expect(res.status).toHaveBeenCalledWith(423)
      expect(res.json.mock.calls[0][0]).toMatchObject({ locked: true, opensOn: OPEN_ON })
    }
  })

  it('does not write progress while locked', async () => {
    await setSessionProgress(makeReq('fat_loss', { body: { done: true } }), makeRes())
    const writes = vi.mocked(query).mock.calls.filter(([sql]) => /INSERT INTO program_(session_progress|checkins)/.test(String(sql)))
    expect(writes).toHaveLength(0)
  })
})

describe('free program and launch day', () => {
  it('keeps the free program open before the launch day', async () => {
    const res = makeRes()
    await getProgramPlan(makeReq('foundations'), res)
    const body = res.json.mock.calls[0][0]
    expect(body.locked).toBeUndefined()
    expect(body.weeks).toHaveLength(1)
    expect(res.status).not.toHaveBeenCalled()
  })

  it('opens the paid program on the launch day', async () => {
    vi.setSystemTime(new Date('2027-01-04T05:00:00Z'))
    const res = makeRes()
    await getProgramPlan(makeReq('fat_loss'), res)
    const body = res.json.mock.calls[0][0]
    expect(body.locked).toBeUndefined()
    expect(body.weeks).toHaveLength(1)
  })

  it('opens the paid program when no launch day is configured', async () => {
    vi.stubEnv('PAID_PROGRAMS_OPEN_ON', '')
    const res = makeRes()
    await getProgramPlan(makeReq('fat_loss'), res)
    expect(res.json.mock.calls[0][0].locked).toBeUndefined()
  })
})
