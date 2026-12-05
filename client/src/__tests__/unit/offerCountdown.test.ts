import { describe, expect, it } from 'vitest'
import { calcOfferCountdown, offerEndMs } from '../../hooks/useOfferCountdown'

describe('calcOfferCountdown', () => {
  it('returns ended when past the offer end day in Nairobi', () => {
    const result = calcOfferCountdown('2027-01-01', new Date('2027-01-02T00:00:01+03:00'))
    expect(result.ended).toBe(true)
    expect(result).toMatchObject({ dd: '00', hh: '00', mm: '00', ss: '00' })
  })

  it('counts remaining time before end of endsAt day in Nairobi', () => {
    const end = offerEndMs('2027-01-01')
    const now = new Date(end - (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000)
    const result = calcOfferCountdown('2027-01-01', now)
    expect(result.ended).toBe(false)
    expect(result.dd).toBe('02')
    expect(result.hh).toBe('03')
    expect(result.mm).toBe('04')
    expect(result.ss).toBe('05')
  })

  it('stays open through Fri 1 Jan 23:59 EAT', () => {
    const result = calcOfferCountdown('2027-01-01', new Date('2027-01-01T23:59:00+03:00'))
    expect(result.ended).toBe(false)
  })
})
