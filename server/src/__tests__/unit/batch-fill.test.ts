import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))
vi.mock('../../utils/programCatalog.js', () => ({
  findProgramById: vi.fn(),
}))
vi.mock('../../utils/coachAccess.js', () => ({
  getAssignedCoach: vi.fn().mockResolvedValue(null),
}))
vi.mock('../../utils/coachRoster.js', () => ({
  countCoachPlaces: vi.fn(),
}))
vi.mock('../../utils/gender.js', () => ({
  GenderRequiredError: class GenderRequiredError extends Error {
    code = 'GENDER_REQUIRED'
    status = 400
  },
  resolveMemberGender: vi.fn().mockResolvedValue('woman'),
}))

import { query } from '../../config/db.js'
import { findProgramById } from '../../utils/programCatalog.js'
import { getFinderBatchFill } from '../../controllers/finderController.js'
import { JoinError, planJoin } from '../../utils/programJoin.js'

const BATCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const PROGRAM = { id: 'fat_loss', slug: 'fat-loss', name: 'Fat Loss', status: 'published' }

function mockOpenBatch(taken: number, placesLimit = 100) {
  vi.mocked(query).mockImplementation(async (sql: string) => {
    if (sql.includes('FROM program_enrollments e WHERE e.user_id')) {
      return { rows: [] }
    }
    if (sql.includes('FROM program_batches b WHERE b.program_id')) {
      return {
        rows: [
          {
            id: BATCH_ID,
            program_id: 'fat_loss',
            name: 'Batch 1',
            status: 'scheduled',
            places_limit: placesLimit,
            start_date: '2027-01-11',
            enrol_closes_on: '2027-01-11',
            graduation_date: null,
          },
        ],
      }
    }
    if (sql.includes('FROM program_batches b WHERE b.id')) {
      return {
        rows: [
          {
            id: BATCH_ID,
            program_id: 'fat_loss',
            name: 'Batch 1',
            status: 'scheduled',
            places_limit: placesLimit,
            start_date: '2027-01-11',
            enrol_closes_on: '2027-01-11',
            graduation_date: null,
          },
        ],
      }
    }
    if (sql.includes('FROM program_batch_weeks')) return { rows: [] }
    if (sql.includes('COUNT(*)') && sql.includes('program_enrollments')) {
      return { rows: [{ cnt: taken }] }
    }
    return { rows: [] }
  })
}

const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any

describe('planJoin BATCH_FULL', () => {
  beforeEach(() => {
    vi.mocked(query).mockReset()
  })

  it('throws BATCH_FULL when the open batch has no places left', async () => {
    mockOpenBatch(100)
    await expect(planJoin({ userId: 'u1', programId: 'fat_loss', today: '2026-12-20' })).rejects.toMatchObject({
      code: 'BATCH_FULL',
      status: 409,
    })
    try {
      await planJoin({ userId: 'u1', programId: 'fat_loss', today: '2026-12-20' })
    } catch (err) {
      expect(err).toBeInstanceOf(JoinError)
      expect((err as JoinError).extra).toMatchObject({ fill: { full: true, taken: 100, limit: 100 } })
    }
  })

  it('allows join when places remain', async () => {
    mockOpenBatch(55)
    const plan = await planJoin({ userId: 'u1', programId: 'fat_loss', today: '2026-12-20' })
    expect(plan.batch?.id).toBe(BATCH_ID)
    expect(plan.alreadyEnrolled).toBe(false)
  })
})

describe('getFinderBatchFill', () => {
  beforeEach(() => {
    vi.mocked(query).mockReset()
    vi.mocked(findProgramById).mockResolvedValue(PROGRAM as any)
  })

  it('returns available fill for an open batch', async () => {
    mockOpenBatch(55)
    const res = makeRes()
    await getFinderBatchFill({ query: { programId: 'fat_loss' } } as any, res)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        available: true,
        name: 'Batch 1',
        taken: 55,
        limit: 100,
        left: 45,
        percent: 55,
        full: false,
      })
    )
  })

  it('returns available false for rolling programs', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (sql.includes('FROM program_batches')) return { rows: [] }
      return { rows: [] }
    })
    const res = makeRes()
    await getFinderBatchFill({ query: { programId: 'fat_loss' } } as any, res)
    expect(res.json).toHaveBeenCalledWith({ available: false })
  })
})
