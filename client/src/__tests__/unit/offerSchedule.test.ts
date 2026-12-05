import { describe, expect, it } from 'vitest'
import { FIND_COPY } from '../../content/quiz'
import { resolveOfferSchedule } from '../../content/finder/offerSchedule'

const config = FIND_COPY.offer.schedule

describe('resolveOfferSchedule', () => {
  it('highlights the first week window before 4 December', () => {
    const schedule = resolveOfferSchedule(config, new Date('2026-12-01T12:00:00+03:00'))
    expect(schedule.openCount).toBe(6)
    expect(schedule.activeWeekIndex).toBe(0)
    expect(schedule.statusTitle).toBe('Today: all 6 bonuses are open')
  })

  it('shows all 6 open on Sat 5 Dec before the first Friday drop', () => {
    const schedule = resolveOfferSchedule(config, new Date('2026-12-05T12:00:00+03:00'))
    expect(schedule.ended).toBe(false)
    expect(schedule.openCount).toBe(6)
    expect(schedule.activeWeekIndex).toBe(0)
    expect(schedule.statusTitle).toBe('Today: all 6 bonuses are open')
    expect(schedule.statusSubline).toContain('Friday')
    expect(schedule.statusSubline).toContain('11 December')
    expect(schedule.statusSubline).toContain('Finish-Line')
  })

  it('keeps Finish-Line open through Fri 11 Dec 23:59 EAT', () => {
    const schedule = resolveOfferSchedule(config, new Date('2026-12-11T23:59:00+03:00'))
    expect(schedule.openCount).toBe(6)
    expect(schedule.bonuses.find((b) => b.number === 6)?.open).toBe(true)
  })

  it('drops Finish-Line at Sat 12 Dec 00:00 EAT', () => {
    const schedule = resolveOfferSchedule(config, new Date('2026-12-12T00:00:00+03:00'))
    expect(schedule.openCount).toBe(5)
    expect(schedule.activeWeekIndex).toBe(1)
    expect(schedule.bonuses.find((b) => b.number === 6)?.open).toBe(false)
    expect(schedule.statusTitle).toBe('Today: 5 bonuses are open')
    expect(schedule.statusSubline).toContain('18 December')
  })

  it('activates the last week window through offer end', () => {
    const schedule = resolveOfferSchedule(config, new Date('2026-12-30T12:00:00+03:00'))
    expect(schedule.openCount).toBe(3)
    expect(schedule.activeWeekIndex).toBe(3)
    expect(schedule.bonuses.filter((b) => b.open).map((b) => b.number)).toEqual([1, 2, 5])
  })

  it('marks the offer ended after 1 January 2027 in Nairobi', () => {
    const schedule = resolveOfferSchedule(config, new Date('2027-01-02T00:00:00+03:00'))
    expect(schedule.ended).toBe(true)
    expect(schedule.openCount).toBe(0)
    expect(schedule.statusTitle).toBe('This early-join offer has ended')
  })
})
