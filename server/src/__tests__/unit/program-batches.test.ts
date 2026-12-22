import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import {
  computeBatchFill,
  dateOpenWeek,
  defaultGraduationDate,
  defaultWeekDates,
  effectiveGraduationDate,
  effectiveOpenDate,
  effectiveWeekOpens,
  nextWeekOpensOn,
  openWeekFor,
  resolveJoinBatch,
  validateBatchInput,
  type BatchInfo,
} from '../../utils/programBatches.js'
import { addDays, daysBetween, nairobiToday, secondSaturdayOnOrAfter } from '../../utils/nairobiDate.js'

const batch: BatchInfo = {
  id: 'b1',
  programId: 'endurance',
  name: 'January',
  startDate: '2027-01-04',
  enrolClosesOn: '2026-12-28',
  graduationDate: '2027-03-13',
  status: 'scheduled',
  placesLimit: 100,
  weekOpens: ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'],
}

describe('nairobi dates', () => {
  it('rolls over at 21:00 UTC', () => {
    expect(nairobiToday(new Date('2026-10-23T20:59:00Z'))).toBe('2026-10-23')
    expect(nairobiToday(new Date('2026-10-23T21:00:00Z'))).toBe('2026-10-24')
  })

  it('adds days and measures gaps', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
    expect(daysBetween('2027-01-02', '2026-12-30')).toBe(-3)
  })

  it('finds the second Saturday of a month on or after a day', () => {
    expect(secondSaturdayOnOrAfter('2027-03-01')).toBe('2027-03-13')
    expect(secondSaturdayOnOrAfter('2027-03-13')).toBe('2027-03-13')
    expect(secondSaturdayOnOrAfter('2027-03-14')).toBe('2027-04-10')
  })
})

describe('week dates', () => {
  it('counts the weeks whose date has arrived', () => {
    expect(dateOpenWeek(batch.weekOpens, '2027-01-03')).toBe(0)
    expect(dateOpenWeek(batch.weekOpens, '2027-01-04')).toBe(1)
    expect(dateOpenWeek(batch.weekOpens, '2027-01-17')).toBe(2)
    expect(dateOpenWeek(batch.weekOpens, '2027-06-01')).toBe(4)
  })

  it('needs both the date and the previous check-in', () => {
    expect(openWeekFor(3, null)).toBe(3)
    expect(openWeekFor(3, 2)).toBe(2)
    expect(openWeekFor(1, 4)).toBe(1)
    expect(openWeekFor(1, 0)).toBe(0)
  })

  it('finds the next opening date', () => {
    expect(nextWeekOpensOn(batch.weekOpens, '2027-01-04')).toBe('2027-01-11')
    expect(nextWeekOpensOn(batch.weekOpens, '2027-02-01')).toBeNull()
  })

  it('moves weeks that open on or after a freeze by the freeze length', () => {
    const freeze = { startsOn: '2027-01-12', endsOn: '2027-01-19' }
    expect(effectiveOpenDate('2027-01-11', freeze)).toBe('2027-01-11')
    expect(effectiveOpenDate('2027-01-18', freeze)).toBe('2027-01-25')
    expect(effectiveWeekOpens(batch, freeze)).toEqual(['2027-01-04', '2027-01-11', '2027-01-25', '2027-02-01'])
    expect(effectiveGraduationDate(batch, freeze)).toBe('2027-03-20')
    expect(effectiveWeekOpens(batch, null)).toEqual(batch.weekOpens)
  })

  it('builds default dates a week apart and a second-Saturday graduation', () => {
    expect(defaultWeekDates('2027-01-04', 3)).toEqual(['2027-01-04', '2027-01-11', '2027-01-18'])
    expect(defaultGraduationDate('2027-01-04', 8)).toBe('2027-03-13')
  })
})

describe('validateBatchInput', () => {
  const good = { name: 'February', startDate: '2027-02-01', enrolClosesOn: '2027-01-25' }

  it('fills in default week dates and graduation', () => {
    const result = validateBatchInput(good, 4, '2026-12-02')
    expect(result).toMatchObject({ ok: true })
    if (result.ok) {
      expect(result.value.weekOpens).toEqual(['2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22'])
      expect(result.value.graduationDate).toBe('2027-03-13')
    }
  })

  it('rejects a start date in the past', () => {
    expect(validateBatchInput({ ...good, startDate: '2026-11-01' }, 4, '2026-12-02')).toMatchObject({ ok: false })
  })

  it('rejects enrolment closing after the start', () => {
    expect(validateBatchInput({ ...good, enrolClosesOn: '2027-02-02' }, 4, '2026-12-02')).toMatchObject({ ok: false })
  })

  it('rejects the wrong number of week dates and unordered dates', () => {
    expect(validateBatchInput({ ...good, weekOpens: ['2027-02-01'] }, 4, '2026-12-02')).toMatchObject({ ok: false })
    expect(
      validateBatchInput(
        { ...good, weekOpens: ['2027-02-01', '2027-02-08', '2027-02-08', '2027-02-22'] },
        4,
        '2026-12-02'
      )
    ).toMatchObject({ ok: false })
  })

  it('rejects graduation before the last week opens', () => {
    expect(validateBatchInput({ ...good, graduationDate: '2027-02-10' }, 4, '2026-12-02')).toMatchObject({ ok: false })
  })

  it('needs a name and published weeks', () => {
    expect(validateBatchInput({ ...good, name: ' ' }, 4, '2026-12-02')).toMatchObject({ ok: false })
    expect(validateBatchInput(good, 0, '2026-12-02')).toMatchObject({ ok: false })
  })

  it('defaults places limit to 100 and rejects invalid limits', () => {
    const ok = validateBatchInput(good, 4, '2026-12-02')
    expect(ok).toMatchObject({ ok: true })
    if (ok.ok) expect(ok.value.placesLimit).toBe(100)
    expect(validateBatchInput({ ...good, placesLimit: 0 }, 4, '2026-12-02')).toMatchObject({ ok: false })
    const custom = validateBatchInput({ ...good, placesLimit: 55 }, 4, '2026-12-02')
    expect(custom).toMatchObject({ ok: true })
    if (custom.ok) expect(custom.value.placesLimit).toBe(55)
  })
})

describe('computeBatchFill', () => {
  it('computes percent, places left, and full flag', () => {
    expect(computeBatchFill(batch, 55)).toEqual({
      batchId: 'b1',
      name: 'January',
      startDate: '2027-01-04',
      limit: 100,
      taken: 55,
      left: 45,
      percent: 55,
      full: false,
    })
    expect(computeBatchFill(batch, 100).full).toBe(true)
    expect(computeBatchFill(batch, 100).left).toBe(0)
    expect(computeBatchFill(batch, 100).percent).toBe(100)
  })
})

describe('resolveJoinBatch', () => {
  const row = (id: string, start: string, close: string, status = 'scheduled') => ({
    id,
    program_id: 'endurance',
    name: id,
    status,
    start_date: start,
    enrol_closes_on: close,
    graduation_date: null,
  })

  function mockBatches(rows: ReturnType<typeof row>[]) {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      if (sql.includes('FROM program_batches b WHERE b.program_id')) return { rows }
      if (sql.includes('FROM program_batches b WHERE b.id')) return { rows }
      return { rows: [] }
    }) as any)
  }

  beforeEach(() => {
    vi.mocked(query).mockReset()
  })

  it('keeps rolling enrolment when a program has no batches', async () => {
    mockBatches([])
    expect(await resolveJoinBatch('endurance', '2026-12-02')).toEqual({ mode: 'rolling' })
  })

  it('picks the earliest batch still taking enrolments', async () => {
    mockBatches([row('old', '2026-11-02', '2026-10-26'), row('jan', '2027-01-04', '2026-12-28'), row('feb', '2027-02-01', '2027-01-25')])
    const result = await resolveJoinBatch('endurance', '2026-12-02')
    expect(result).toMatchObject({ mode: 'batch', batch: { id: 'jan' } })
  })

  it('is closed once the close date has passed and offers the next batch', async () => {
    mockBatches([row('jan', '2027-01-04', '2026-12-28'), row('feb', '2027-02-01', '2027-01-25')])
    const result = await resolveJoinBatch('endurance', '2026-12-30')
    expect(result).toMatchObject({ mode: 'batch', batch: { id: 'feb' } })
    const later = await resolveJoinBatch('endurance', '2027-01-26')
    expect(later).toMatchObject({ mode: 'closed', next: { id: 'feb' } })
    const after = await resolveJoinBatch('endurance', '2027-02-05')
    expect(after).toMatchObject({ mode: 'closed', next: null })
  })

  it('ignores cancelled batches', async () => {
    mockBatches([row('jan', '2027-01-04', '2026-12-28', 'cancelled')])
    expect(await resolveJoinBatch('endurance', '2026-12-02')).toEqual({ mode: 'rolling' })
  })
})
