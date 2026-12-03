import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { describeFinder } from '../../utils/memberFinder.js'
import { deriveBadges, fullWeekCount, longestCheckinRun } from '../../utils/memberBadges.js'
import { STREAK_WEEKS } from '../../config/coaching.js'

const content = {
  weeks: [
    { week: 1, days: [{ day: 1, kind: 'workout' }, { day: 2, kind: 'rest' }, { day: 3, kind: 'workout' }] },
    { week: 2, days: [{ day: 1, kind: 'workout' }] },
  ],
} as any

describe('describeFinder', () => {
  it('shows goal, group, age band, level, days and where they train in plain words', () => {
    const lines = describeFinder({
      version: 2,
      answers: { goal: 'lose_fat', sex: 'women', age: '30_39', gymExperience: 'beginner', trainDays: '3', trainWhere: 'home' },
    })
    expect(Object.fromEntries(lines.map((l) => [l.label, l.value]))).toEqual({
      Goal: 'Lose fat',
      Group: 'Women',
      Age: '30 to 39',
      Level: 'Beginner',
      'Days a week': '3',
      Trains: 'At home',
    })
  })

  it('leaves body measurements, health answers and contact details out', () => {
    const lines = describeFinder({
      answers: {
        goal: 'hike',
        weightKg: 82,
        goalWeightKg: 74,
        heightCm: 170,
        painAreas: ['knee'],
        email: 'a@b.co',
        phone: '0700000000',
        name: 'Amina',
      },
    })
    const text = JSON.stringify(lines)
    for (const secret of ['82', '74', '170', 'knee', 'a@b.co', '0700000000', 'Amina']) expect(text).not.toContain(secret)
    expect(lines).toEqual([{ label: 'Goal', value: 'Hike' }])
  })

  it('reads older answer shapes and survives missing or odd data', () => {
    expect(describeFinder({ goal: 'move', experience: 'new', days: '2' })).toEqual([
      { label: 'Goal', value: 'Move' },
      { label: 'Level', value: 'New' },
      { label: 'Days a week', value: '2' },
    ])
    expect(describeFinder(null)).toEqual([])
    expect(describeFinder('text')).toEqual([])
    expect(describeFinder([1, 2])).toEqual([])
  })
})

describe('badges', () => {
  it('finds the longest run of consecutive check-in weeks', () => {
    expect(longestCheckinRun([])).toBe(0)
    expect(longestCheckinRun([1, 2, 3, 5, 6])).toBe(3)
    expect(longestCheckinRun([4, 2, 1, 2])).toBe(2)
  })

  it('counts only weeks where every planned session is done, rest days ignored', () => {
    expect(fullWeekCount(content, ['1:1', '1:3', '2:1'])).toBe(2)
    expect(fullWeekCount(content, ['1:1', '2:1'])).toBe(1)
    expect(fullWeekCount(null, ['1:1'])).toBe(0)
  })

  it('awards badges from events already stored', () => {
    expect(deriveBadges({ content, doneKeys: [], checkinWeeks: [], totalWeeks: 2 })).toEqual([])
    const badges = deriveBadges({
      content,
      doneKeys: ['1:1', '1:3', '2:1'],
      checkinWeeks: [1, 2],
      totalWeeks: 2,
    })
    expect(badges.map((b) => b.code)).toEqual(expect.arrayContaining(['first_session', 'full_weeks', 'finished']))
    const streak = deriveBadges({ content, doneKeys: [], checkinWeeks: Array.from({ length: STREAK_WEEKS }, (_, i) => i + 1), totalWeeks: 20 })
    expect(streak.map((b) => b.code)).toContain('streak')
  })
})

describe('route protection', () => {
  const read = (file: string) => fs.readFileSync(path.resolve(__dirname, '../../routes', file), 'utf8')

  it('keeps every coach member route behind the coach check', () => {
    const coaches = read('coaches.ts')
    expect(coaches).toMatch(/router\.use\(authMiddleware, coachMiddleware\)/)
    for (const route of ['/notes', '/notes/:noteId', '/progress']) {
      expect(coaches).toContain(`participants/:userId${route}'`)
    }
  })

  it('keeps every member weigh-in route behind sign in', () => {
    const programs = read('programs.ts')
    const lines = programs.split('\n').filter((l) => l.startsWith('router.') && l.includes('body-progress'))
    expect(lines.length).toBeGreaterThanOrEqual(6)
    for (const line of lines) expect(line).toContain('authMiddleware')
  })
})
