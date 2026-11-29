import { describe, expect, it } from 'vitest'
import { calcOfferCountdown, offerEndMs } from '../../hooks/useOfferCountdown'

describe('calcOfferCountdown', () => {
  it('returns ended when past the offer end day', () => {
    const result = calcOfferCountdown('2027-01-01', new Date(2027, 0, 2, 0, 0, 1))
    expect(result.ended).toBe(true)
    expect(result).toMatchObject({ dd: '00', hh: '00', mm: '00', ss: '00' })
  })

  it('counts remaining time before end of endsAt day', () => {
    const end = offerEndMs('2027-01-01')
    const now = new Date(end - (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000)
    const result = calcOfferCountdown('2027-01-01', now)
    expect(result.ended).toBe(false)
    expect(result.dd).toBe('02')
    expect(result.hh).toBe('03')
    expect(result.mm).toBe('04')
    expect(result.ss).toBe('05')
  })
})
