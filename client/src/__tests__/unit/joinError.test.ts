import { describe, it, expect } from 'vitest'
import { formatProgramDay, formatShortDay, joinErrorCode, joinErrorMessage } from '../../utils/joinError'

const failure = (data: Record<string, unknown>) => ({ response: { data } })

describe('formatProgramDay', () => {
  it('writes a day for people', () => {
    expect(formatProgramDay('2026-12-12')).toBe('Saturday 12 December')
    expect(formatProgramDay('2026-12-12', true)).toBe('Saturday 12 December 2026')
  })

  it('returns the input when it is not a day', () => {
    expect(formatProgramDay('soon')).toBe('soon')
    expect(formatProgramDay(null)).toBe('')
  })
})

describe('formatShortDay', () => {
  it('writes day and month', () => {
    expect(formatShortDay('2026-12-02')).toBe('2 Dec')
  })
})

describe('joinErrorCode', () => {
  it('reads the known join codes only', () => {
    expect(joinErrorCode(failure({ code: 'COACH_FULL' }))).toBe('COACH_FULL')
    expect(joinErrorCode(failure({ code: 'GENDER_REQUIRED' }))).toBe('GENDER_REQUIRED')
    expect(joinErrorCode(failure({ code: 'OTHER' }))).toBeNull()
    expect(joinErrorCode(new Error('boom'))).toBeNull()
  })
})

describe('joinErrorMessage', () => {
  it('adds the next batch date when enrolment is closed', () => {
    const message = joinErrorMessage(
      failure({ code: 'ENROLMENT_CLOSED', error: 'Enrolment is closed.', nextBatch: { startDate: '2027-01-09' } }),
      'Could not enroll'
    )
    expect(message).toBe('Enrolment is closed. The next batch starts on Saturday 9 January.')
  })

  it('points to Settings when gender is missing', () => {
    expect(joinErrorMessage(failure({ code: 'GENDER_REQUIRED', error: 'Choose one.' }), 'x')).toContain('Settings')
  })

  it('falls back when the server sent nothing', () => {
    expect(joinErrorMessage(new Error('network'), 'Could not enroll')).toBe('Could not enroll')
  })
})
