import { describe, it, expect } from 'vitest'
import { computeTags, hasNotResponded, MEMBER_TAG_LABELS } from '../../utils/memberTags.js'
import { isPhaseEndingInput, phaseWarning } from '../../utils/phaseWarning.js'

const NOW = new Date('2026-11-20T09:00:00Z')
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000)

const base = {
  stage: 'active' as const,
  flags: [],
  hasOtherActiveProgram: false,
  lastCoachMessageAt: null,
  lastMemberMessageAt: null,
  now: NOW,
}

describe('hasNotResponded', () => {
  it('is true when the coach wrote last and the member has been silent for 5 days', () => {
    expect(hasNotResponded({ ...base, lastCoachMessageAt: daysAgo(6), lastMemberMessageAt: null })).toBe(true)
    expect(hasNotResponded({ ...base, lastCoachMessageAt: daysAgo(6), lastMemberMessageAt: daysAgo(10) })).toBe(true)
  })

  it('is false when the member answered after the coach, or it is too soon', () => {
    expect(hasNotResponded({ ...base, lastCoachMessageAt: daysAgo(6), lastMemberMessageAt: daysAgo(2) })).toBe(false)
    expect(hasNotResponded({ ...base, lastCoachMessageAt: daysAgo(2) })).toBe(false)
  })

  it('is false when the coach never wrote, or the member is not active', () => {
    expect(hasNotResponded({ ...base })).toBe(false)
    expect(hasNotResponded({ ...base, stage: 'dropped', lastCoachMessageAt: daysAgo(9) })).toBe(false)
  })
})

describe('computeTags', () => {
  it('reuses the quiet and not messaged flags', () => {
    const tags = computeTags({
      ...base,
      flags: [
        { level: 'orange', code: 'quiet' },
        { level: 'orange', code: 'not_messaged' },
      ],
    })
    expect(tags).toEqual(['not_signed_in', 'not_messaged'])
  })

  it('tags a finished member with no other program as expired', () => {
    expect(computeTags({ ...base, stage: 'finished' })).toEqual(['program_expired'])
    expect(computeTags({ ...base, stage: 'finished', hasOtherActiveProgram: true })).toEqual([])
  })

  it('adds not responded', () => {
    expect(computeTags({ ...base, lastCoachMessageAt: daysAgo(7) })).toEqual(['not_responded'])
  })

  it('has a label for every tag', () => {
    expect(Object.keys(MEMBER_TAG_LABELS).sort()).toEqual(['not_messaged', 'not_responded', 'not_signed_in', 'program_expired'])
  })
})

describe('phase warning', () => {
  const input = {
    stage: 'active' as const,
    graduated: false,
    totalWeeks: 8,
    expectedWeek: 3,
    graduationDate: null,
    today: '2026-11-20',
    hasOtherActiveProgram: false,
  }

  it('says ending in the last two weeks', () => {
    expect(phaseWarning({ ...input, expectedWeek: 7 })).toBe('ending')
    expect(phaseWarning({ ...input, expectedWeek: 6 })).toBeNull()
  })

  it('says ending within 14 days of graduation', () => {
    expect(phaseWarning({ ...input, graduationDate: '2026-11-30' })).toBe('ending')
    expect(phaseWarning({ ...input, graduationDate: '2026-12-30' })).toBeNull()
    expect(isPhaseEndingInput({ ...input, graduationDate: '2026-11-01' })).toBe(false)
  })

  it('says expired when finished with nothing else active', () => {
    expect(phaseWarning({ ...input, stage: 'finished', graduated: true })).toBe('expired')
    expect(phaseWarning({ ...input, stage: 'finished', graduated: true, hasOtherActiveProgram: true })).toBeNull()
  })

  it('does not warn for members who are not active', () => {
    expect(phaseWarning({ ...input, stage: 'frozen', expectedWeek: 8 })).toBeNull()
    expect(phaseWarning({ ...input, totalWeeks: 0 })).toBeNull()
  })
})
