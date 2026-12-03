import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/emailService.js', () => ({ sendEmail: vi.fn() }))

import { query } from '../../config/db.js'
import { sendEmail } from '../../utils/emailService.js'
import {
  PAIN_FLAG_MEMBER_MESSAGE,
  PainFlagError,
  createPainFlag,
  handlePainFlag,
  normalizePainNote,
  notifyAdminsOfPainFlag,
} from '../../utils/painFlags.js'

const COACH = 'c0000000-0000-4000-8000-000000000001'
const USER = 'u0000000-0000-4000-8000-000000000001'

const flagRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'flag-1',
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
  vi.clearAllMocks()
})

describe('normalizePainNote', () => {
  it('trims, and treats empty as no note', () => {
    expect(normalizePainNote('  knee  ')).toBe('knee')
    expect(normalizePainNote('   ')).toBeNull()
    expect(normalizePainNote(undefined)).toBeNull()
  })

  it('rejects notes that are too long or not text', () => {
    expect(() => normalizePainNote('x'.repeat(1001))).toThrow(PainFlagError)
    expect(() => normalizePainNote(3)).toThrow(PainFlagError)
  })
})

describe('createPainFlag', () => {
  it('records the flag and tells the member in their thread', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes("f.status = 'open'")) return { rows: [] }
      if (sql.includes('FROM coach_conversations')) return { rows: [{ id: 'conv-1' }] }
      if (sql.includes('INSERT INTO coach_messages')) {
        return { rows: [{ id: 'msg-1', sender_id: COACH, body: PAIN_FLAG_MEMBER_MESSAGE, created_at: new Date(), read_at: null, kind: 'pain_flag' }] }
      }
      if (sql.includes('INSERT INTO coach_pain_flags')) return { rows: [{ id: 'flag-1' }] }
      if (sql.includes('WHERE f.id = $1')) return { rows: [flagRow()] }
      return { rows: [] }
    }) as any)

    const result = await createPainFlag({ coachId: COACH, programId: 'foundations', participantId: USER, note: 'Knee pain' })
    expect(result.created).toBe(true)
    expect(result.flag).toMatchObject({ id: 'flag-1', status: 'open', coachNote: 'Knee pain' })

    const message = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO coach_messages'))!
    expect(message[1]).toEqual(['conv-1', COACH, PAIN_FLAG_MEMBER_MESSAGE, 'pain_flag'])
    const insert = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO coach_pain_flags'))!
    expect(insert[1]).toEqual(['foundations', USER, COACH, 'msg-1', 'Knee pain'])
  })

  it('does not make a second open flag for the same member and program', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes("f.status = 'open'")) return { rows: [flagRow()] }
      return { rows: [] }
    }) as any)
    const result = await createPainFlag({ coachId: COACH, programId: 'foundations', participantId: USER })
    expect(result.created).toBe(false)
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('INSERT'))).toBe(false)
  })
})

describe('handlePainFlag', () => {
  it('marks an open flag handled', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('UPDATE coach_pain_flags')) return { rows: [{ id: 'flag-1' }] }
      if (sql.includes('WHERE f.id = $1')) return { rows: [flagRow({ status: 'handled' })] }
      return { rows: [] }
    }) as any)
    expect((await handlePainFlag('flag-1', 'admin-1')).status).toBe('handled')
  })

  it('returns 404 for a flag that does not exist', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    await expect(handlePainFlag('nope', 'admin-1')).rejects.toMatchObject({ status: 404 })
  })

  it('leaves an already handled flag alone', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('UPDATE coach_pain_flags')) return { rows: [] }
      if (sql.includes('WHERE f.id = $1')) return { rows: [flagRow({ status: 'handled' })] }
      return { rows: [] }
    }) as any)
    expect((await handlePainFlag('flag-1', 'admin-2')).status).toBe('handled')
  })
})

describe('notifyAdminsOfPainFlag', () => {
  it('emails every admin with the member and program only', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes("role = 'admin'")) return { rows: [{ email: 'a@trfc.co' }, { email: 'b@trfc.co' }] }
      return { rows: [] }
    }) as any)
    vi.mocked(sendEmail).mockResolvedValue({ success: true } as any)

    const sent = await notifyAdminsOfPainFlag({ id: 'flag-1', participantName: 'Amina', programName: 'Foundations' })
    expect(sent).toBe(2)
    const mail = vi.mocked(sendEmail).mock.calls[0][0]
    expect(mail.text).toContain('Amina')
    expect(mail.text).toContain('Foundations')
    expect(mail.text).not.toContain('Knee pain')
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('SET email_sent_at'))).toBe(true)
  })

  it('never throws when email fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(query).mockRejectedValue(new Error('db down'))
    await expect(notifyAdminsOfPainFlag({ id: 'flag-1', participantName: 'A', programName: 'B' })).resolves.toBe(0)
    spy.mockRestore()
  })

  it('does not mark the email as sent when no email went out', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes("role = 'admin'")) return { rows: [{ email: 'a@trfc.co' }] }
      return { rows: [] }
    }) as any)
    vi.mocked(sendEmail).mockResolvedValue({ success: false } as any)
    expect(await notifyAdminsOfPainFlag({ id: 'flag-1', participantName: 'A', programName: 'B' })).toBe(0)
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('SET email_sent_at'))).toBe(false)
    spy.mockRestore()
  })
})
