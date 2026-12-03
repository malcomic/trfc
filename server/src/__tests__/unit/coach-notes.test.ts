import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn() }))
vi.mock('../../utils/coachAccess.js', async () => {
  const actual = await vi.importActual<typeof import('../../utils/coachAccess.js')>('../../utils/coachAccess.js')
  return { ...actual, assertParticipantInProgram: vi.fn() }
})

import { query } from '../../config/db.js'
import { assertParticipantInProgram, CoachAccessError } from '../../utils/coachAccess.js'
import { createNote, deleteNote, listNotes, updateNote } from '../../utils/coachNotes.js'
import { getNotes, postNote, putNote, removeNote } from '../../controllers/coachMemberController.js'
import { COACH_NOTE_MAX_LENGTH, COACH_NOTES_LIMIT } from '../../config/coaching.js'

const COACH = '11111111-1111-4111-8111-111111111111'
const OTHER_COACH = '99999999-9999-4999-8999-999999999999'
const MEMBER = '22222222-2222-4222-8222-222222222222'
const NOTE = '66666666-6666-4666-8666-666666666666'

const rows = (list: unknown[]) => ({ rows: list, rowCount: list.length }) as any
const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
const noteRow = { id: NOTE, body: 'Knee care', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(assertParticipantInProgram).mockReset()
})

describe('coach notes data rules', () => {
  it('lists only the signed in coach\'s notes for this member and program', async () => {
    vi.mocked(query).mockResolvedValue(rows([noteRow]))
    const notes = await listNotes(COACH, MEMBER, 'foundations')
    expect(notes).toHaveLength(1)
    const [sql, params] = vi.mocked(query).mock.calls[0]
    expect(String(sql)).toContain('coach_id = $1')
    expect(params).toEqual([COACH, MEMBER, 'foundations'])
  })

  it('rejects empty and over-long notes', async () => {
    await expect(createNote(COACH, MEMBER, 'foundations', '   ')).rejects.toMatchObject({ status: 400 })
    await expect(createNote(COACH, MEMBER, 'foundations', 'a'.repeat(COACH_NOTE_MAX_LENGTH + 1))).rejects.toMatchObject({ status: 400 })
    expect(query).not.toHaveBeenCalled()
  })

  it('stops at the note limit per member', async () => {
    vi.mocked(query).mockResolvedValue(rows([{ cnt: COACH_NOTES_LIMIT }]))
    await expect(createNote(COACH, MEMBER, 'foundations', 'one more')).rejects.toMatchObject({ status: 400 })
  })

  it('saves a trimmed note against the coach', async () => {
    vi.mocked(query).mockResolvedValueOnce(rows([{ cnt: 0 }])).mockResolvedValueOnce(rows([noteRow]))
    const note = await createNote(COACH, MEMBER, 'foundations', '  Knee care  ')
    expect(note.id).toBe(NOTE)
    expect(vi.mocked(query).mock.calls[1][1]).toEqual([COACH, MEMBER, 'foundations', 'Knee care'])
  })

  it('cannot edit or delete a note another coach wrote', async () => {
    vi.mocked(query).mockResolvedValue(rows([]))
    await expect(updateNote(OTHER_COACH, MEMBER, 'foundations', NOTE, 'changed')).rejects.toMatchObject({ status: 404 })
    await expect(deleteNote(OTHER_COACH, MEMBER, 'foundations', NOTE)).rejects.toMatchObject({ status: 404 })
    for (const [sql, params] of vi.mocked(query).mock.calls) {
      expect(String(sql)).toContain('coach_id')
      expect(params).toContain(OTHER_COACH)
    }
  })

  it('rejects ids that are not UUIDs without querying', async () => {
    await expect(updateNote(COACH, MEMBER, 'foundations', 'x', 'body')).rejects.toMatchObject({ status: 404 })
    await expect(deleteNote(COACH, MEMBER, 'foundations', 'x')).rejects.toMatchObject({ status: 404 })
    expect(query).not.toHaveBeenCalled()
  })
})

describe('coach notes routes', () => {
  const req = (extra: Record<string, unknown> = {}) =>
    ({ user: { id: COACH }, params: { program: 'foundations', userId: MEMBER, noteId: NOTE }, body: {}, ...extra }) as any

  it('refuses a coach who is not assigned to the member\'s program', async () => {
    vi.mocked(assertParticipantInProgram).mockRejectedValue(new CoachAccessError('You are not assigned to this program', 403))
    for (const handler of [getNotes, postNote, putNote, removeNote]) {
      const res = makeRes()
      await handler(req({ body: { body: 'x' } }), res)
      expect(res.status).toHaveBeenCalledWith(403)
    }
    expect(query).not.toHaveBeenCalled()
  })

  it('returns notes and creates them with 201', async () => {
    vi.mocked(assertParticipantInProgram).mockResolvedValue({ program: { id: 'foundations' }, enrollment: {} } as any)
    vi.mocked(query).mockResolvedValue(rows([noteRow]))
    const list = makeRes()
    await getNotes(req(), list)
    expect(list.json.mock.calls[0][0].notes).toHaveLength(1)

    vi.mocked(query).mockReset()
    vi.mocked(query).mockResolvedValueOnce(rows([{ cnt: 0 }])).mockResolvedValueOnce(rows([noteRow]))
    const created = makeRes()
    await postNote(req({ body: { body: 'Knee care' } }), created)
    expect(created.status).toHaveBeenCalledWith(201)
  })

  it('answers an empty note with 400 and a missing note with 404', async () => {
    vi.mocked(assertParticipantInProgram).mockResolvedValue({ program: { id: 'foundations' }, enrollment: {} } as any)
    const empty = makeRes()
    await postNote(req({ body: { body: '' } }), empty)
    expect(empty.status).toHaveBeenCalledWith(400)

    vi.mocked(query).mockResolvedValue(rows([]))
    const missing = makeRes()
    await removeNote(req(), missing)
    expect(missing.status).toHaveBeenCalledWith(404)
  })

  it('never puts notes in the member page payload or the member routes', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const member = fs.readFileSync(path.resolve(__dirname, '../../routes/programs.ts'), 'utf8')
    expect(member).not.toMatch(/notes/i)
  })
})
