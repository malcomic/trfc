import { COMPLIANCE_WEEKS } from '../config/coaching.js'
import type { ProgramContent } from '../types/programContent.js'
import type { MemberStage } from './memberStage.js'

export type WeekState = 'done' | 'partial' | 'missed' | 'current' | 'frozen' | 'not_open'

export interface WeekCell {
  week: number
  /** Sessions planned for the week, rest days left out. */
  planned: number
  /** Planned sessions the member finished. */
  done: number
  checkedIn: boolean
  state: WeekState
}

export interface ComplianceInput {
  content: ProgramContent | null | undefined
  stage: MemberStage
  /** Week the calendar says the member should be on. */
  expectedWeek: number
  /** Latest week the member can open, which depends on their check-ins. */
  openWeek: number
  totalWeeks: number
  checkinWeeks: Iterable<number>
  /** Finished sessions as "week:day". */
  doneKeys: Iterable<string>
}

/** Days that count as a session: rest days do not. */
export function plannedDays(content: ProgramContent | null | undefined, week: number): number[] {
  const found = content?.weeks?.find((w) => w.week === week)
  return (found?.days ?? []).filter((d) => d.kind !== 'rest').map((d) => d.day)
}

/**
 * The member's last four weeks ending at the week the calendar is on. A finished week is "done" when
 * every planned session and the check-in are in, "missed" when under half the sessions and no
 * check-in are in, and "partial" in between.
 */
export function buildWeekCompliance(input: ComplianceInput, weeks: number = COMPLIANCE_WEEKS): WeekCell[] {
  if (input.totalWeeks <= 0) return []
  const checkins = new Set(input.checkinWeeks)
  const done = new Set(input.doneKeys)
  const last = Math.max(1, Math.min(input.totalWeeks, input.expectedWeek))
  const first = Math.max(1, last - weeks + 1)
  const cells: WeekCell[] = []

  for (let week = first; week <= last; week += 1) {
    const planned = plannedDays(input.content, week)
    const doneCount = planned.filter((day) => done.has(`${week}:${day}`)).length
    const checkedIn = checkins.has(week)
    let state: WeekState

    if (input.stage === 'registered' || input.openWeek < 1) {
      state = 'not_open'
    } else if (week === last && input.stage !== 'finished') {
      state = input.stage === 'frozen' ? 'frozen' : 'current'
    } else if (doneCount >= planned.length && checkedIn) {
      state = 'done'
    } else if (doneCount * 2 < planned.length && !checkedIn) {
      state = 'missed'
    } else if (planned.length === 0 && !checkedIn) {
      state = 'missed'
    } else {
      state = 'partial'
    }
    cells.push({ week, planned: planned.length, done: doneCount, checkedIn, state })
  }
  return cells
}

export function isPastWeek(cell: WeekCell): boolean {
  return cell.state === 'done' || cell.state === 'partial' || cell.state === 'missed'
}
