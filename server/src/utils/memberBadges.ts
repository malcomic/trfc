import { STREAK_WEEKS } from '../config/coaching.js'
import type { ProgramContent } from '../types/programContent.js'
import { plannedDays } from './coachCompliance.js'

export type BadgeCode = 'first_session' | 'full_weeks' | 'streak' | 'finished'

export interface Badge {
  code: BadgeCode
  label: string
}

/** The longest run of consecutive weeks with a check-in. */
export function longestCheckinRun(weeks: number[]): number {
  const set = new Set(weeks)
  let best = 0
  for (const week of set) {
    if (set.has(week - 1)) continue
    let run = 0
    for (let w = week; set.has(w); w += 1) run += 1
    best = Math.max(best, run)
  }
  return best
}

/** Weeks in which every planned session is done. */
export function fullWeekCount(content: ProgramContent | null | undefined, doneKeys: string[]): number {
  const done = new Set(doneKeys)
  let count = 0
  for (const week of content?.weeks ?? []) {
    const planned = plannedDays(content, week.week)
    if (planned.length > 0 && planned.every((day) => done.has(`${week.week}:${day}`))) count += 1
  }
  return count
}

/** Badges for the coach's profile summary, from events we already store. No new badge system. */
export function deriveBadges(input: {
  content: ProgramContent | null | undefined
  doneKeys: string[]
  checkinWeeks: number[]
  totalWeeks: number
}): Badge[] {
  const badges: Badge[] = []
  if (input.doneKeys.length > 0) badges.push({ code: 'first_session', label: 'First session done' })
  const full = fullWeekCount(input.content, input.doneKeys)
  if (full > 0) badges.push({ code: 'full_weeks', label: full === 1 ? '1 full week' : `${full} full weeks` })
  const run = longestCheckinRun(input.checkinWeeks)
  if (run >= STREAK_WEEKS) badges.push({ code: 'streak', label: `${run} check-ins in a row` })
  if (input.totalWeeks > 0 && new Set(input.checkinWeeks).size >= input.totalWeeks) {
    badges.push({ code: 'finished', label: 'Finished the program' })
  }
  return badges
}
