import { describe, expect, it } from 'vitest'
import { SESSION_REPEAT_MAX_INSTANCES } from '../../config/coaching.js'
import { expandSessionStarts } from '../../utils/coachSessions.js'
import { normalizeSlots } from '../../utils/coachAvailability.js'
import {
  dueSundayReminderStage,
  isSundayLinkVisible,
  nairobiDateTime,
  normalizeAgenda,
  shouldSundayQuietBoost,
  upcomingSundayDate,
} from '../../utils/sundayCheckin.js'

describe('sunday check-in helpers', () => {
  it('finds the upcoming Sunday from a weekday', () => {
    // 2026-12-14 is a Monday → next Sunday is 2026-12-20
    expect(upcomingSundayDate('2026-12-14')).toBe('2026-12-20')
    // Already Sunday stays on that day
    expect(upcomingSundayDate('2026-12-20')).toBe('2026-12-20')
  })

  it('due reminder stages respect Nairobi Saturday evening and Sunday hour-before', () => {
    const callDate = '2026-12-20'
    // Saturday 17:59 EAT = 14:59 UTC — too early
    expect(dueSundayReminderStage(callDate, new Date('2026-12-19T14:59:00Z'))).toBeNull()
    // Saturday 18:00 EAT = 15:00 UTC
    expect(dueSundayReminderStage(callDate, new Date('2026-12-19T15:00:00Z'))).toBe('saturday_eve')
    // Sunday 18:59 EAT — before hour-before window
    expect(dueSundayReminderStage(callDate, new Date('2026-12-20T15:59:00Z'))).toBeNull()
    // Sunday 19:00 EAT
    expect(dueSundayReminderStage(callDate, new Date('2026-12-20T16:00:00Z'))).toBe('hour_before')
    // Sunday 20:00 EAT — call started
    expect(dueSundayReminderStage(callDate, new Date('2026-12-20T17:00:00Z'))).toBeNull()
  })

  it('shows Zoom link from Saturday noon EAT', () => {
    const callDate = '2026-12-20'
    expect(isSundayLinkVisible(callDate, new Date('2026-12-19T08:59:00Z'))).toBe(false)
    expect(isSundayLinkVisible(callDate, new Date('2026-12-19T09:00:00Z'))).toBe(true)
    expect(isSundayLinkVisible(callDate, new Date('2026-12-20T10:00:00Z'))).toBe(true)
    expect(isSundayLinkVisible(callDate, new Date('2026-12-21T10:00:00Z'))).toBe(false)
  })

  it('builds Sunday 20:00 EAT as the correct UTC instant', () => {
    const starts = nairobiDateTime('2026-12-20', 20)
    expect(starts.toISOString()).toBe('2026-12-20T17:00:00.000Z')
  })

  it('normalizes agenda with defaults', () => {
    const agenda = normalizeAgenda({ wins: 'Big PR' })
    expect(agenda.wins).toBe('Big PR')
    expect(agenda.week_went.length).toBeGreaterThan(0)
  })

  it('quiet-boosts after two missed Sundays without a check-in', () => {
    expect(
      shouldSundayQuietBoost({
        stage: 'active',
        lastTwoHeld: [
          { callDate: '2026-12-13', status: 'missed' },
          { callDate: '2026-12-06', status: null },
        ],
        lastCheckinAt: null,
      })
    ).toBe(true)

    expect(
      shouldSundayQuietBoost({
        stage: 'active',
        lastTwoHeld: [
          { callDate: '2026-12-13', status: 'missed' },
          { callDate: '2026-12-06', status: 'missed' },
        ],
        lastCheckinAt: new Date('2026-12-07T12:00:00Z'),
      })
    ).toBe(false)

    expect(
      shouldSundayQuietBoost({
        stage: 'active',
        lastTwoHeld: [
          { callDate: '2026-12-13', status: 'joined_live' },
          { callDate: '2026-12-06', status: 'missed' },
        ],
        lastCheckinAt: null,
      })
    ).toBe(false)
  })
})

describe('session repeat expansion', () => {
  it('caps weekly repeats at SESSION_REPEAT_MAX_INSTANCES', () => {
    const starts = expandSessionStarts(new Date('2026-12-14T17:00:00Z'), 'weekly')
    expect(starts).toHaveLength(SESSION_REPEAT_MAX_INSTANCES)
    expect(starts[1].getTime() - starts[0].getTime()).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it('returns a single date when repeat is none', () => {
    expect(expandSessionStarts(new Date('2026-12-14T17:00:00Z'), 'none')).toHaveLength(1)
  })
})

describe('availability slots', () => {
  it('rejects invalid end times', () => {
    expect(() => normalizeSlots([{ weekday: 1, startMinute: 600, endMinute: 500 }])).toThrow()
  })

  it('accepts weekday windows', () => {
    const slots = normalizeSlots([
      { weekday: 1, startMinute: 540, endMinute: 1020 },
      { weekday: 2, startMinute: 540, endMinute: 1020 },
    ])
    expect(slots).toHaveLength(2)
    expect(slots[0].weekday).toBe(1)
  })
})
