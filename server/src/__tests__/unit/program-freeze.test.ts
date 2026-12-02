import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import { createFreeze, freezeEligibility, freezeWindow, isFrozenNow, FreezeError } from '../../utils/programFreeze.js'
import type { BatchInfo } from '../../utils/programBatches.js'

const batch = { startDate: '2027-01-04' } as BatchInfo
const enrolled = { status: 'active', batch, freeze: null }

describe('freezeEligibility', () => {
  it('lets an enrolled member in a started batch freeze', () => {
    expect(freezeEligibility(enrolled, false, '2027-01-12')).toEqual({ ok: true })
  })

  it('lets a rolling member freeze', () => {
    expect(freezeEligibility({ status: 'active', batch: null, freeze: null }, false, '2027-01-12')).toEqual({ ok: true })
  })

  it('refuses people who are not enrolled, finished, already frozen once or not started', () => {
    expect(freezeEligibility(null, false, '2027-01-12')).toMatchObject({ ok: false, reason: 'not_enrolled' })
    expect(freezeEligibility(enrolled, true, '2027-01-12')).toMatchObject({ ok: false, reason: 'finished' })
    expect(
      freezeEligibility({ ...enrolled, freeze: { startsOn: '2027-01-05', endsOn: '2027-01-12' } }, false, '2027-02-01')
    ).toMatchObject({ ok: false, reason: 'already_used' })
    expect(freezeEligibility(enrolled, false, '2027-01-03')).toMatchObject({ ok: false, reason: 'not_started' })
  })
})

describe('freeze window', () => {
  it('lasts one whole week from today', () => {
    expect(freezeWindow('2027-01-12')).toEqual({ startsOn: '2027-01-12', endsOn: '2027-01-19' })
  })

  it('is frozen from the start day up to the day before it ends', () => {
    const freeze = { startsOn: '2027-01-12', endsOn: '2027-01-19' }
    expect(isFrozenNow(freeze, '2027-01-11')).toBe(false)
    expect(isFrozenNow(freeze, '2027-01-12')).toBe(true)
    expect(isFrozenNow(freeze, '2027-01-18')).toBe(true)
    expect(isFrozenNow(freeze, '2027-01-19')).toBe(false)
    expect(isFrozenNow(null, '2027-01-12')).toBe(false)
  })
})

describe('createFreeze', () => {
  beforeEach(() => {
    vi.mocked(query).mockReset()
  })

  function mockEnrollment(freezeInserted: boolean, freeze: { s: string; e: string } | null = null) {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('FROM program_enrollments e')) {
        return {
          rows: [
            {
              id: 'enr-1',
              status: 'active',
              enrolled_at: '2026-12-20T00:00:00Z',
              batch_id: null,
              freeze_starts_on: freeze?.s ?? null,
              freeze_ends_on: freeze?.e ?? null,
            },
          ],
        }
      }
      if (sql.includes('INSERT INTO program_freezes')) return { rows: freezeInserted ? [{ id: 'f1' }] : [] }
      return { rows: [] }
    }) as any)
  }

  it('saves the freeze for the enrolment', async () => {
    mockEnrollment(true)
    const window = await createFreeze('u1', 'endurance', false, '2027-01-12')
    expect(window).toEqual({ startsOn: '2027-01-12', endsOn: '2027-01-19' })
    const insert = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO program_freezes'))!
    expect(insert[1]).toEqual(['enr-1', 'u1', 'endurance', '2027-01-12', '2027-01-19'])
  })

  it('refuses a second freeze', async () => {
    mockEnrollment(false, { s: '2027-01-05', e: '2027-01-12' })
    await expect(createFreeze('u1', 'endurance', false, '2027-02-01')).rejects.toBeInstanceOf(FreezeError)
  })

  it('refuses when a race beats the insert', async () => {
    mockEnrollment(false)
    await expect(createFreeze('u1', 'endurance', false, '2027-01-12')).rejects.toMatchObject({ status: 409 })
  })
})
