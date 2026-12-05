import { describe, expect, it } from 'vitest'
import {
  resolveOpenBonusNumbers,
  snapshotDecemberBonuses,
} from '../../utils/decemberOfferSchedule.js'

describe('decemberOfferSchedule', () => {
  it('keeps all 6 open on Sat 5 Dec before the first Friday drop', () => {
    expect(resolveOpenBonusNumbers(new Date('2026-12-05T12:00:00+03:00'))).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('keeps Finish-Line open through Fri 11 Dec 23:59 EAT', () => {
    expect(resolveOpenBonusNumbers(new Date('2026-12-11T23:59:00+03:00'))).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('drops Finish-Line at Sat 12 Dec 00:00 EAT', () => {
    expect(resolveOpenBonusNumbers(new Date('2026-12-12T00:00:00+03:00'))).toEqual([1, 2, 3, 4, 5])
  })

  it('drops Recovery on Sat 19 Dec', () => {
    expect(resolveOpenBonusNumbers(new Date('2026-12-19T00:00:00+03:00'))).toEqual([1, 2, 3, 5])
  })

  it('returns null snapshot after the offer ends', () => {
    expect(snapshotDecemberBonuses(new Date('2027-01-02T00:00:00+03:00'))).toBeNull()
  })

  it('snapshots open numbers at grant time', () => {
    const now = new Date('2026-12-05T20:14:00+03:00')
    const snap = snapshotDecemberBonuses(now)
    expect(snap).toEqual({
      grantedAt: now.toISOString(),
      bonusNumbers: [1, 2, 3, 4, 5, 6],
      offerEndsAt: '2027-01-01',
    })
  })
})
