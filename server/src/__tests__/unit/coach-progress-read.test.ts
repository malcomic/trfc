import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn() }))
vi.mock('../../utils/cloudinary.js', () => ({
  uploadPrivatePhoto: vi.fn(),
  deletePrivatePhoto: vi.fn(),
  signedPhotoUrl: vi.fn((id: string) => `https://signed.example/${id}?expires_at=1`),
}))
vi.mock('../../utils/coachAccess.js', async () => {
  const actual = await vi.importActual<typeof import('../../utils/coachAccess.js')>('../../utils/coachAccess.js')
  return { ...actual, assertParticipantInProgram: vi.fn() }
})
vi.mock('../../utils/programCatalog.js', () => ({
  getPublishedContent: vi.fn(async () => ({ weeks: Array.from({ length: 8 }, (_, i) => ({ week: i + 1, days: [] })) })),
}))
vi.mock('../../utils/programProgress.js', () => ({
  loadProgress: vi.fn(async () => ({ totalWeeks: 8, openWeek: 4, currentWeek: 4 })),
}))

import { query } from '../../config/db.js'
import { signedPhotoUrl } from '../../utils/cloudinary.js'
import { assertParticipantInProgram, CoachAccessError } from '../../utils/coachAccess.js'
import { getMemberProgress } from '../../controllers/coachMemberController.js'
import { PROGRESS_PHOTO_LINK_SECONDS } from '../../config/coaching.js'

const COACH = '11111111-1111-4111-8111-111111111111'
const MEMBER = '22222222-2222-4222-8222-222222222222'

const rows = (list: unknown[]) => ({ rows: list, rowCount: list.length }) as any
const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
const req = () => ({ user: { id: COACH }, params: { program: 'foundations', userId: MEMBER } }) as any
const views = () => vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO member_progress_views'))

function routeQueries({ photos, consent }: { photos: unknown[]; consent: boolean | null }) {
  vi.mocked(query).mockImplementation((async (sql: string) => {
    const text = String(sql)
    if (text.includes('FROM consent_records')) return rows(consent === null ? [] : [{ granted: consent }])
    if (text.includes('ORDER BY taken_on, created_at')) {
      return rows([{ id: 'e1', checkpoint: 'start', weight_kg: '72.5', taken_on: '2026-12-01', created_at: '2026-12-01T08:00:00Z' }])
    }
    if (text.includes('FROM member_progress_photos p')) return rows(photos)
    return rows([])
  }) as any)
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(signedPhotoUrl).mockClear()
  vi.mocked(assertParticipantInProgram).mockReset()
})

describe('coach reads a member\'s progress', () => {
  it('refuses a coach who is not assigned, with no data read and no view logged', async () => {
    vi.mocked(assertParticipantInProgram).mockRejectedValue(new CoachAccessError('You are not assigned to this program', 403))
    const res = makeRes()
    await getMemberProgress(req(), res)
    expect(res.status).toHaveBeenCalledWith(403)
    expect(signedPhotoUrl).not.toHaveBeenCalled()
    expect(query).not.toHaveBeenCalled()
  })

  it('returns weights, checkpoints and short-lived photo links, and logs the view', async () => {
    vi.mocked(assertParticipantInProgram).mockResolvedValue({ program: { id: 'foundations' }, enrollment: {} } as any)
    routeQueries({ photos: [{ id: 'p1', entry_id: 'e1', angle: 'front', public_id: 'trfc_progress/a' }], consent: true })
    const res = makeRes()
    await getMemberProgress(req(), res)

    const body = res.json.mock.calls[0][0]
    expect(body.consent).toBe(true)
    expect(body.entries[0]).toMatchObject({ checkpoint: 'start', weightKg: 72.5 })
    expect(body.entries[0].photos[0].url).toContain('expires_at')
    expect(signedPhotoUrl).toHaveBeenCalledWith('trfc_progress/a', PROGRESS_PHOTO_LINK_SECONDS)
    expect(body.checkpoints.map((c: any) => `${c.checkpoint}:${c.state}`)).toEqual(['start:done', 'halfway:due', 'finish:not_open'])
    expect(views()).toHaveLength(1)
    expect(views()[0][1]).toEqual([COACH, MEMBER, 'foundations'])
  })

  it('does not log a view when there are no photos to see', async () => {
    vi.mocked(assertParticipantInProgram).mockResolvedValue({ program: { id: 'foundations' }, enrollment: {} } as any)
    routeQueries({ photos: [], consent: false })
    const res = makeRes()
    await getMemberProgress(req(), res)
    expect(res.json.mock.calls[0][0].consent).toBe(false)
    expect(views()).toHaveLength(0)
  })

  it('still returns progress when the view log cannot be written', async () => {
    vi.mocked(assertParticipantInProgram).mockResolvedValue({ program: { id: 'foundations' }, enrollment: {} } as any)
    vi.mocked(query).mockImplementation((async (sql: string) => {
      const text = String(sql)
      if (text.includes('INSERT INTO member_progress_views')) throw new Error('log down')
      if (text.includes('FROM consent_records')) return rows([{ granted: true }])
      if (text.includes('ORDER BY taken_on, created_at')) return rows([{ id: 'e1', checkpoint: 'start', weight_kg: '70', taken_on: '2026-12-01', created_at: '2026-12-01' }])
      if (text.includes('FROM member_progress_photos p')) return rows([{ id: 'p1', entry_id: 'e1', angle: 'front', public_id: 'trfc_progress/a' }])
      return rows([])
    }) as any)
    const res = makeRes()
    await getMemberProgress(req(), res)
    expect(res.status).not.toHaveBeenCalled()
    expect(res.json.mock.calls[0][0].entries).toHaveLength(1)
  })
})
