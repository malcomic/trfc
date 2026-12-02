import { describe, it, expect, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { computeStage, takesAPlace, type StageInput } from '../../utils/memberStage.js'

const base: StageInput = {
  enrollmentStatus: 'active',
  enrolledAt: new Date('2026-12-20T09:00:00Z'),
  batchStartDate: '2027-01-04',
  graduationDate: '2027-03-13',
  freeze: null,
  graduated: false,
  lastActivityAt: null,
  today: '2027-01-20',
}

const at = (iso: string) => new Date(iso)

describe('computeStage', () => {
  it('is registered before the batch starts', () => {
    expect(computeStage({ ...base, today: '2027-01-03' })).toMatchObject({ stage: 'registered', quiet: false })
  })

  it('is active with recent activity and not quiet', () => {
    const r = computeStage({ ...base, lastActivityAt: at('2027-01-18T10:00:00Z') })
    expect(r).toMatchObject({ stage: 'active', quiet: false, daysSinceActivity: 2 })
  })

  it('is quiet after 7 days without a sheet or check-in', () => {
    expect(computeStage({ ...base, lastActivityAt: at('2027-01-13T10:00:00Z') })).toMatchObject({
      stage: 'active',
      quiet: true,
    })
    expect(computeStage({ ...base, lastActivityAt: at('2027-01-14T10:00:00Z') })).toMatchObject({
      stage: 'active',
      quiet: false,
    })
  })

  it('drops out after 14 days of silence and returns when they come back', () => {
    expect(computeStage({ ...base, lastActivityAt: at('2027-01-05T10:00:00Z') })).toMatchObject({ stage: 'dropped' })
    expect(computeStage({ ...base, lastActivityAt: at('2027-01-19T10:00:00Z') })).toMatchObject({ stage: 'active' })
  })

  it('counts silence from the batch start when there is no activity yet', () => {
    expect(computeStage({ ...base, today: '2027-01-12' })).toMatchObject({ stage: 'active', quiet: true })
    expect(computeStage({ ...base, today: '2027-01-20' })).toMatchObject({ stage: 'dropped' })
  })

  it('is frozen inside the freeze week and leaves the active count', () => {
    const freeze = { startsOn: '2027-01-18', endsOn: '2027-01-25' }
    const r = computeStage({ ...base, freeze, lastActivityAt: at('2027-01-17T10:00:00Z') })
    expect(r.stage).toBe('frozen')
    expect(takesAPlace(r.stage)).toBe(false)
  })

  it('does not count a finished freeze week as silence', () => {
    const freeze = { startsOn: '2027-01-12', endsOn: '2027-01-19' }
    const r = computeStage({ ...base, freeze, today: '2027-01-26', lastActivityAt: at('2027-01-11T10:00:00Z') })
    expect(r.daysSinceActivity).toBe(8)
    expect(r.stage).toBe('active')
  })

  it('is finished when graduated, completed or past graduation', () => {
    expect(computeStage({ ...base, graduated: true }).stage).toBe('finished')
    expect(computeStage({ ...base, enrollmentStatus: 'completed' }).stage).toBe('finished')
    expect(computeStage({ ...base, today: '2027-03-14' }).stage).toBe('finished')
  })

  it('handles rolling members with no batch', () => {
    const rolling = { ...base, batchStartDate: null, graduationDate: null, enrolledAt: at('2027-01-18T09:00:00Z') }
    expect(computeStage(rolling).stage).toBe('registered')
    expect(computeStage({ ...rolling, lastActivityAt: at('2027-01-19T09:00:00Z') }).stage).toBe('active')
    expect(computeStage({ ...rolling, enrolledAt: at('2026-12-01T09:00:00Z') }).stage).toBe('dropped')
  })

  it('takes a place only when registered or active', () => {
    expect(takesAPlace('registered')).toBe(true)
    expect(takesAPlace('active')).toBe(true)
    expect(takesAPlace('dropped')).toBe(false)
    expect(takesAPlace('finished')).toBe(false)
  })
})
