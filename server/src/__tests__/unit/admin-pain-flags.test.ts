import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/emailService.js', () => ({ sendEmail: vi.fn() }))

import { query } from '../../config/db.js'
import { handleFlag, listPainFlags } from '../../controllers/adminPainFlagsController.js'
import { flagPain } from '../../controllers/coachMessagingController.js'
import { sendEmail } from '../../utils/emailService.js'

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const COACH = '11111111-1111-4111-8111-111111111111'
const USER = '33333333-3333-4333-8333-333333333333'
const FLAG = '44444444-4444-4444-8444-444444444444'

const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any

const flagRow = (overrides: Record<string, unknown> = {}) => ({
  id: FLAG,
  program_id: 'foundations',
  program_name: 'Foundations',
  participant_id: USER,
  participant_name: 'Amina',
  coach_id: COACH,
  coach_name: 'Maurice',
  coach_note: 'Knee pain',
  status: 'open',
  created_at: new Date('2026-11-10T09:00:00Z'),
  handled_at: null,
  handled_by_name: null,
  ...overrides,
})

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(sendEmail).mockReset()
})

describe('admin pain flags', () => {
  it('lists open flags by default', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [flagRow()] } as any)
    const res = makeRes()
    await listPainFlags({ query: {} } as any, res)
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([200, 'open'])
    expect(res.json.mock.calls[0][0].flags[0]).toMatchObject({ participantName: 'Amina', coachNote: 'Knee pain' })
  })

  it('lists handled flags on request', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    await listPainFlags({ query: { status: 'handled' } } as any, makeRes())
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([200, 'handled'])
  })

  it('marks a flag handled by the admin', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('UPDATE coach_pain_flags')) return { rows: [{ id: FLAG }] }
      return { rows: [flagRow({ status: 'handled' })] }
    }) as any)
    const res = makeRes()
    await handleFlag({ params: { id: FLAG }, user: { id: ADMIN } } as any, res)
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([FLAG, ADMIN])
    expect(res.json.mock.calls[0][0].flag.status).toBe('handled')
  })

  it('returns 404 for an unknown or malformed id', async () => {
    const bad = makeRes()
    await handleFlag({ params: { id: 'nope' }, user: { id: ADMIN } } as any, bad)
    expect(bad.status).toHaveBeenCalledWith(404)

    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    const missing = makeRes()
    await handleFlag({ params: { id: FLAG }, user: { id: ADMIN } } as any, missing)
    expect(missing.status).toHaveBeenCalledWith(404)
  })
})

describe('coach flags pain', () => {
  it('creates the flag, tells the member and emails the admins without the note', async () => {
    vi.mocked(sendEmail).mockResolvedValue({ success: true } as any)
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('FROM coach_program_assignments') && sql.includes('SELECT 1')) return { rows: [{ ok: 1 }] }
      if (sql.includes('FROM programs WHERE id = $1 OR slug = $1')) return { rows: [{ id: 'foundations', slug: 'foundations' }] }
      if (sql.includes('FROM program_enrollments')) return { rows: [{ user_id: USER, program: 'foundations', status: 'active', enrolled_at: new Date() }] }
      if (sql.includes("f.status = 'open'")) return { rows: [] }
      if (sql.includes('FROM coach_conversations')) return { rows: [{ id: 'conv-1' }] }
      if (sql.includes('INSERT INTO coach_messages')) {
        return { rows: [{ id: 'msg-1', sender_id: COACH, body: 'x', created_at: new Date(), read_at: null, kind: 'pain_flag' }] }
      }
      if (sql.includes('INSERT INTO coach_pain_flags')) return { rows: [{ id: FLAG }] }
      if (sql.includes('WHERE f.id = $1')) return { rows: [flagRow()] }
      if (sql.includes("role = 'admin'")) return { rows: [{ email: 'admin@trfc.co' }] }
      return { rows: [] }
    }) as any)

    const res = makeRes()
    await flagPain(
      { user: { id: COACH }, params: { program: 'foundations', userId: USER }, body: { note: 'Knee pain' } } as any,
      res
    )
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json.mock.calls[0][0]).toMatchObject({ created: true })

    // The email goes out without being awaited, so give it a moment.
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(1))
    const mail = vi.mocked(sendEmail).mock.calls[0][0]
    expect(mail.to).toBe('admin@trfc.co')
    expect(mail.text).not.toContain('Knee pain')
  })

  it('returns the open flag without a second email when one is already open', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('FROM coach_program_assignments') && sql.includes('SELECT 1')) return { rows: [{ ok: 1 }] }
      if (sql.includes('FROM programs WHERE id = $1 OR slug = $1')) return { rows: [{ id: 'foundations', slug: 'foundations' }] }
      if (sql.includes('FROM program_enrollments')) return { rows: [{ user_id: USER, program: 'foundations', status: 'active', enrolled_at: new Date() }] }
      if (sql.includes("f.status = 'open'")) return { rows: [flagRow()] }
      return { rows: [] }
    }) as any)
    const res = makeRes()
    await flagPain({ user: { id: COACH }, params: { program: 'foundations', userId: USER }, body: {} } as any, res)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json.mock.calls[0][0]).toMatchObject({ created: false })
    expect(sendEmail).not.toHaveBeenCalled()
  })
})
