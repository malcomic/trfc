import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn() }))
vi.mock('../../utils/cloudinary.js', () => ({
  uploadPrivatePhoto: vi.fn(),
  deletePrivatePhoto: vi.fn(async () => undefined),
  signedPhotoUrl: vi.fn(() => 'https://signed.example/photo?expires_at=1'),
}))
vi.mock('../../utils/consents.js', () => ({ recordConsent: vi.fn(async () => undefined), hashIp: vi.fn(() => 'hash') }))
vi.mock('../../utils/policies.js', () => ({ currentPolicyVersion: vi.fn(async () => '1.0') }))

import { query } from '../../config/db.js'
import { deletePrivatePhoto, signedPhotoUrl, uploadPrivatePhoto } from '../../utils/cloudinary.js'
import { recordConsent } from '../../utils/consents.js'
import {
  deleteEntry,
  deletePhoto,
  loadProgressState,
  photoLinkForOwner,
  saveEntry,
  setProgressConsent,
} from '../../utils/memberProgress.js'
import { ProgressError } from '../../utils/progressEntry.js'
import { PROGRESS_EXTRA_ENTRIES_LIMIT, PROGRESS_PHOTO_LINK_SECONDS } from '../../config/coaching.js'

const USER = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'
const PHOTO = '44444444-4444-4444-8444-444444444444'
const ENTRY = '55555555-5555-4555-8555-555555555555'

const rows = (list: unknown[]) => ({ rows: list, rowCount: list.length }) as any
const callsMatching = (fragment: string) => vi.mocked(query).mock.calls.filter(([sql]) => String(sql).includes(fragment))

function routeQueries(routes: [string, unknown[] | (() => unknown[])][]) {
  vi.mocked(query).mockImplementation((async (sql: string) => {
    for (const [fragment, result] of routes) {
      if (String(sql).includes(fragment)) return rows(typeof result === 'function' ? result() : result)
    }
    return rows([])
  }) as any)
}

const CONSENT_GRANTED: [string, unknown[]] = ['FROM consent_records', [{ granted: true }]]
const NO_ENTRIES: [string, unknown[]] = ['ORDER BY taken_on, created_at', []]

const base = {
  userId: USER,
  programId: 'foundations',
  enrollmentId: 'enr-1',
  today: '2026-12-03',
  progress: { totalWeeks: 8, openWeek: 1 },
}
const buffer = Buffer.from('jpg')

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(uploadPrivatePhoto).mockReset()
  vi.mocked(deletePrivatePhoto).mockClear()
  vi.mocked(signedPhotoUrl).mockClear()
  vi.mocked(recordConsent).mockClear()
})

describe('saveEntry', () => {
  it('needs consent before anything is saved or uploaded', async () => {
    routeQueries([['FROM consent_records', [{ granted: false }]]])
    await expect(saveEntry({ ...base, checkpoint: 'start', weightKg: 70, photos: [] })).rejects.toMatchObject({ status: 403 })
    expect(uploadPrivatePhoto).not.toHaveBeenCalled()
    expect(callsMatching('INSERT INTO member_progress_entries')).toHaveLength(0)
  })

  it('treats a member who never answered as not consenting', async () => {
    routeQueries([])
    await expect(saveEntry({ ...base, checkpoint: 'start', weightKg: 70, photos: [] })).rejects.toMatchObject({ status: 403 })
  })

  it('refuses a checkpoint that is not open yet', async () => {
    routeQueries([CONSENT_GRANTED, NO_ENTRIES])
    await expect(
      saveEntry({ ...base, checkpoint: 'finish', weightKg: 70, photos: [] })
    ).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/not open/) })
  })

  it('refuses a checkpoint that is already done', async () => {
    routeQueries([
      CONSENT_GRANTED,
      ['ORDER BY taken_on, created_at', [{ id: ENTRY, checkpoint: 'start', weight_kg: '70', taken_on: '2026-12-01', created_at: '2026-12-01' }]],
    ])
    await expect(saveEntry({ ...base, checkpoint: 'start', weightKg: 71, photos: [] })).rejects.toMatchObject({ status: 409 })
  })

  it('rejects an empty entry and more than one photo per angle', async () => {
    routeQueries([CONSENT_GRANTED, NO_ENTRIES])
    await expect(saveEntry({ ...base, checkpoint: 'start', weightKg: null, photos: [] })).rejects.toBeInstanceOf(ProgressError)
    await expect(
      saveEntry({
        ...base,
        checkpoint: 'start',
        weightKg: null,
        photos: [
          { angle: 'front', buffer },
          { angle: 'front', buffer },
        ],
      })
    ).rejects.toBeInstanceOf(ProgressError)
  })

  it('stops extra entries at the limit', async () => {
    const extras = Array.from({ length: PROGRESS_EXTRA_ENTRIES_LIMIT }, (_, i) => ({
      id: `e${i}`,
      checkpoint: 'extra',
      weight_kg: '70',
      taken_on: '2026-12-01',
      created_at: '2026-12-01',
    }))
    routeQueries([CONSENT_GRANTED, ['ORDER BY taken_on, created_at', extras]])
    await expect(saveEntry({ ...base, checkpoint: 'extra', weightKg: 70, photos: [] })).rejects.toMatchObject({ status: 400 })
  })

  it('uploads each photo privately and saves the entry', async () => {
    vi.mocked(uploadPrivatePhoto).mockResolvedValueOnce({ publicId: 'trfc_progress/f' } as any).mockResolvedValueOnce({ publicId: 'trfc_progress/s' } as any)
    routeQueries([
      CONSENT_GRANTED,
      NO_ENTRIES,
      ['INSERT INTO member_progress_entries', [{ id: ENTRY, checkpoint: 'start', weight_kg: '72.5', taken_on: '2026-12-03', created_at: '2026-12-03' }]],
      ['INSERT INTO member_progress_photos', [{ id: PHOTO }]],
    ])
    const entry = await saveEntry({
      ...base,
      checkpoint: 'start',
      weightKg: 72.5,
      photos: [
        { angle: 'front', buffer },
        { angle: 'side', buffer },
      ],
    })
    expect(uploadPrivatePhoto).toHaveBeenCalledTimes(2)
    expect(entry.weightKg).toBe(72.5)
    expect(entry.photos.map((p) => p.angle)).toEqual(['front', 'side'])
    expect(callsMatching('INSERT INTO member_progress_photos').map(([, p]) => (p as unknown[])[2])).toEqual([
      'trfc_progress/f',
      'trfc_progress/s',
    ])
  })

  it('deletes files it already uploaded when saving fails, so none are orphaned', async () => {
    vi.mocked(uploadPrivatePhoto).mockResolvedValueOnce({ publicId: 'trfc_progress/f' } as any)
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('FROM consent_records')) return rows([{ granted: true }])
      if (sql.includes('ORDER BY taken_on, created_at')) return rows([])
      if (sql.includes('INSERT INTO member_progress_entries')) throw new Error('db down')
      return rows([])
    }) as any)
    await expect(
      saveEntry({ ...base, checkpoint: 'start', weightKg: 70, photos: [{ angle: 'front', buffer }] })
    ).rejects.toThrow('db down')
    expect(deletePrivatePhoto).toHaveBeenCalledWith('trfc_progress/f')
  })

  it('turns a double submit into a friendly 409', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('FROM consent_records')) return rows([{ granted: true }])
      if (sql.includes('ORDER BY taken_on, created_at')) return rows([])
      if (sql.includes('INSERT INTO member_progress_entries')) throw Object.assign(new Error('dup'), { code: '23505' })
      return rows([])
    }) as any)
    await expect(saveEntry({ ...base, checkpoint: 'start', weightKg: 70, photos: [] })).rejects.toMatchObject({ status: 409 })
  })
})

describe('progress state', () => {
  it('opens start with week 1 and marks done checkpoints', async () => {
    routeQueries([
      CONSENT_GRANTED,
      ['ORDER BY taken_on, created_at', [{ id: ENTRY, checkpoint: 'start', weight_kg: '70', taken_on: '2026-12-01', created_at: '2026-12-01' }]],
    ])
    const state = await loadProgressState(USER, 'foundations', { totalWeeks: 8, openWeek: 4 })
    expect(state.consent).toBe(true)
    expect(state.checkpoints).toEqual([
      { checkpoint: 'start', state: 'done', opensAtWeek: 1 },
      { checkpoint: 'halfway', state: 'due', opensAtWeek: 4 },
      { checkpoint: 'finish', state: 'not_open', opensAtWeek: 8 },
    ])
  })
})

describe('consent', () => {
  it('records agreeing without touching photos', async () => {
    routeQueries([])
    expect(await setProgressConsent(USER, true, '1.2.3.4')).toEqual({ photosDeleted: 0 })
    expect(recordConsent).toHaveBeenCalledWith(expect.objectContaining({ type: 'progress_data', granted: true, source: 'progress' }))
    expect(deletePrivatePhoto).not.toHaveBeenCalled()
  })

  it('deletes every photo file when the member stops sharing', async () => {
    routeQueries([['SELECT p.public_id FROM member_progress_photos', [{ public_id: 'trfc_progress/a' }, { public_id: 'trfc_progress/b' }]]])
    expect(await setProgressConsent(USER, false, '1.2.3.4')).toEqual({ photosDeleted: 2 })
    expect(recordConsent).toHaveBeenCalledWith(expect.objectContaining({ type: 'progress_data', granted: false }))
    expect(deletePrivatePhoto).toHaveBeenCalledTimes(2)
    expect(callsMatching('DELETE FROM member_progress_photos')).toHaveLength(1)
  })
})

describe('deleting', () => {
  it('deletes only the member\'s own entry, files first', async () => {
    routeQueries([
      ['SELECT id FROM member_progress_entries WHERE id', [{ id: ENTRY }]],
      ['SELECT public_id FROM member_progress_photos WHERE entry_id', [{ public_id: 'trfc_progress/a' }]],
    ])
    await deleteEntry(USER, ENTRY)
    expect(deletePrivatePhoto).toHaveBeenCalledWith('trfc_progress/a')
    expect(callsMatching('DELETE FROM member_progress_entries WHERE id')[0][1]).toEqual([ENTRY, USER])
  })

  it('does not find another member\'s entry', async () => {
    routeQueries([])
    await expect(deleteEntry(OTHER, ENTRY)).rejects.toMatchObject({ status: 404 })
    expect(deletePrivatePhoto).not.toHaveBeenCalled()
  })

  it('rejects ids that are not UUIDs before touching the database', async () => {
    await expect(deleteEntry(USER, 'abc')).rejects.toMatchObject({ status: 404 })
    await expect(deletePhoto(USER, 'abc')).rejects.toMatchObject({ status: 404 })
    expect(query).not.toHaveBeenCalled()
  })

  it('drops an entry that held only photos once its last photo is deleted', async () => {
    routeQueries([['SELECT p.id, p.entry_id', [{ id: PHOTO, entry_id: ENTRY, public_id: 'trfc_progress/a', weight_kg: null }]]])
    await deletePhoto(USER, PHOTO)
    expect(deletePrivatePhoto).toHaveBeenCalledWith('trfc_progress/a')
    expect(callsMatching('DELETE FROM member_progress_entries WHERE id')).toHaveLength(1)
  })

  it('keeps an entry that still has a weight', async () => {
    routeQueries([['SELECT p.id, p.entry_id', [{ id: PHOTO, entry_id: ENTRY, public_id: 'trfc_progress/a', weight_kg: '70.0' }]]])
    await deletePhoto(USER, PHOTO)
    expect(callsMatching('DELETE FROM member_progress_entries WHERE id')).toHaveLength(0)
  })
})

describe('signed photo links', () => {
  it('gives a short-lived link for the owner', async () => {
    routeQueries([['SELECT p.public_id FROM member_progress_photos p', [{ public_id: 'trfc_progress/a' }]]])
    expect(await photoLinkForOwner(USER, PHOTO)).toContain('expires_at')
    expect(signedPhotoUrl).toHaveBeenCalledWith('trfc_progress/a', PROGRESS_PHOTO_LINK_SECONDS)
    expect(PROGRESS_PHOTO_LINK_SECONDS).toBeLessThanOrEqual(600)
    expect(callsMatching('SELECT p.public_id FROM member_progress_photos p')[0][1]).toEqual([PHOTO, USER])
  })

  it('refuses everyone else', async () => {
    routeQueries([])
    await expect(photoLinkForOwner(OTHER, PHOTO)).rejects.toMatchObject({ status: 404 })
    expect(signedPhotoUrl).not.toHaveBeenCalled()
  })
})
