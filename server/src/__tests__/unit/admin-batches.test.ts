import { describe, it, expect, vi, beforeEach } from 'vitest'

const client = { query: vi.fn(), release: vi.fn() }

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(async () => client),
}))
vi.mock('../../utils/programCatalog.js', () => ({
  findProgramById: vi.fn(),
  getPublishedContent: vi.fn(),
}))

import { query } from '../../config/db.js'
import { findProgramById, getPublishedContent } from '../../utils/programCatalog.js'
import { cancelBatch, createBatch, updateBatch } from '../../controllers/adminBatchesController.js'

const PROGRAM = { id: 'foundations', slug: 'couch-to-5k', name: 'Couch to 5K', status: 'published' }
const BATCH_ID = '44444444-4444-4444-8444-444444444444'
const makeRes = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() }) as any
const makeReq = (body: any = {}, params: any = { id: 'foundations', batchId: BATCH_ID }) =>
  ({ body, params, user: { id: 'admin-1' } }) as any

const weeks = (n: number) => ({ weeks: Array.from({ length: n }, (_, i) => ({ week: i + 1 })) }) as any
const future = (days: number) => new Date(Date.now() + 3 * 3600_000 + days * 86_400_000).toISOString().slice(0, 10)

/** Answers the batch lookups. `enrolled` is how many members are in the batch. */
function routeBatch(enrolled: number, startDate = future(30)) {
  vi.mocked(query).mockImplementation((async (sql: string) => {
    if (sql.includes('GROUP BY batch_id')) return { rows: enrolled ? [{ batch_id: BATCH_ID, cnt: enrolled }] : [] }
    if (sql.includes('FROM program_batch_weeks')) return { rows: [] }
    if (sql.includes('FROM program_batches b')) {
      return {
        rows: [
          {
            id: BATCH_ID,
            program_id: 'foundations',
            name: 'January',
            status: 'scheduled',
            start_date: startDate,
            enrol_closes_on: startDate,
            graduation_date: null,
            places_limit: 100,
          },
        ],
      }
    }
    return { rows: [] }
  }) as any)
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  client.query.mockReset()
  client.release.mockReset()
  vi.mocked(findProgramById).mockResolvedValue(PROGRAM as any)
  vi.mocked(getPublishedContent).mockResolvedValue(weeks(8))
})

describe('createBatch', () => {
  it('rejects bad dates without touching the database', async () => {
    const res = makeRes()
    await createBatch(makeReq({ name: 'Jan', startDate: '2020-01-10', enrolClosesOn: '2020-01-05' }), res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(client.query).not.toHaveBeenCalled()
    expect(client.release).toHaveBeenCalled()
  })

  it('needs published weeks to build the dates', async () => {
    vi.mocked(getPublishedContent).mockResolvedValue(null)
    const res = makeRes()
    await createBatch(makeReq({ name: 'Jan', startDate: future(20), enrolClosesOn: future(15) }), res)
    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('creates the batch and one open date per week in a transaction', async () => {
    client.query.mockImplementation(async (sql: string) =>
      sql.includes('INSERT INTO program_batches') ? { rows: [{ id: BATCH_ID }] } : { rows: [] }
    )
    routeBatch(0)
    const res = makeRes()
    await createBatch(makeReq({ name: 'January', startDate: future(30), enrolClosesOn: future(25) }), res)
    expect(res.status).toHaveBeenCalledWith(201)
    const sqls = client.query.mock.calls.map(([sql]) => String(sql))
    expect(sqls[0]).toBe('BEGIN')
    expect(sqls.filter((s) => s.includes('INSERT INTO program_batch_weeks'))).toHaveLength(8)
    expect(sqls[sqls.length - 1]).toBe('COMMIT')
  })
})

describe('updateBatch', () => {
  it('only lets the name and an earlier close date change once members have joined', async () => {
    routeBatch(3)
    const res = makeRes()
    await updateBatch(makeReq({ name: 'January group', startDate: future(60) }), res)
    expect(res.status).not.toHaveBeenCalled()
    const update = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('UPDATE program_batches'))!
    expect(String(update[0])).not.toContain('start_date')
    expect(client.query).not.toHaveBeenCalled()
  })

  it('refuses a close date after the start date', async () => {
    routeBatch(3)
    const res = makeRes()
    await updateBatch(makeReq({ enrolClosesOn: future(90) }), res)
    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('returns 404 for a batch of another program', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    const res = makeRes()
    await updateBatch(makeReq({ name: 'x' }), res)
    expect(res.status).toHaveBeenCalledWith(404)
  })
})

describe('cancelBatch', () => {
  it('refuses to cancel a batch with members', async () => {
    routeBatch(2)
    const res = makeRes()
    await cancelBatch(makeReq(), res)
    expect(res.status).toHaveBeenCalledWith(409)
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes("SET status = 'cancelled'"))).toBe(false)
  })

  it('cancels an empty batch', async () => {
    routeBatch(0)
    const res = makeRes()
    await cancelBatch(makeReq(), res)
    expect(res.status).not.toHaveBeenCalled()
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes("SET status = 'cancelled'"))).toBe(true)
  })
})
