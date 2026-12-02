import { ACTIVE_WINDOW_DAYS, QUIET_DAYS, REGISTERED_GRACE_DAYS } from '../config/coaching.js'
import { freezeLengthDays, type FreezeInfo } from './programBatches.js'
import { daysBetween, toNairobiDate } from './nairobiDate.js'

export type MemberStage = 'registered' | 'active' | 'frozen' | 'finished' | 'dropped'

export const MEMBER_STAGES: MemberStage[] = ['registered', 'active', 'frozen', 'finished', 'dropped']

export interface StageInput {
  enrollmentStatus: string
  enrolledAt: Date
  /** Start of the member's batch, or null for rolling members. */
  batchStartDate: string | null
  /** Graduation date for the member, already moved by any freeze. */
  graduationDate: string | null
  freeze: FreezeInfo | null
  /** Every check-in done, or the program marked complete. */
  graduated: boolean
  /** Latest sheet or check-in, null if none yet. */
  lastActivityAt: Date | null
  /** Today in Nairobi, YYYY-MM-DD. */
  today: string
}

export interface StageResult {
  stage: MemberStage
  /** Active, but no sheet or check-in for QUIET_DAYS or more. */
  quiet: boolean
  /** Whole days without a sheet or check-in, not counting a week the member froze their program. */
  daysSinceActivity: number
}

function isFrozenOn(freeze: FreezeInfo | null, today: string): boolean {
  return !!freeze && freeze.startsOn <= today && today < freeze.endsOn
}

/**
 * Derives the member's stage from facts we already store. Nothing here is saved, so a member who
 * was "dropped" returns to "active" as soon as they send a sheet or check-in again.
 */
export function computeStage(input: StageInput): StageResult {
  const { today } = input
  const enrolledDay = toNairobiDate(input.enrolledAt)
  const lastActivityDay = input.lastActivityAt ? toNairobiDate(input.lastActivityAt) : null

  // Silent days: from the last activity (or the start) to today, minus a finished freeze that sat inside that gap.
  const reference = lastActivityDay ?? input.batchStartDate ?? enrolledDay
  let silent = Math.max(0, daysBetween(reference, today))
  const { freeze } = input
  if (freeze && today >= freeze.endsOn && freeze.startsOn >= reference) {
    silent = Math.max(0, silent - freezeLengthDays(freeze))
  }

  if (input.enrollmentStatus === 'dropped') return { stage: 'dropped', quiet: false, daysSinceActivity: silent }

  const pastGraduation = !!input.graduationDate && today > input.graduationDate
  if (input.graduated || input.enrollmentStatus === 'completed' || pastGraduation) {
    return { stage: 'finished', quiet: false, daysSinceActivity: silent }
  }

  if (isFrozenOn(freeze, today)) return { stage: 'frozen', quiet: false, daysSinceActivity: silent }

  if (input.batchStartDate) {
    if (today < input.batchStartDate) return { stage: 'registered', quiet: false, daysSinceActivity: 0 }
  } else if (!lastActivityDay && daysBetween(enrolledDay, today) < REGISTERED_GRACE_DAYS) {
    return { stage: 'registered', quiet: false, daysSinceActivity: silent }
  }

  if (silent >= ACTIVE_WINDOW_DAYS) return { stage: 'dropped', quiet: false, daysSinceActivity: silent }
  return { stage: 'active', quiet: silent >= QUIET_DAYS, daysSinceActivity: silent }
}

/** Members who take up one of the coach's places. */
export function takesAPlace(stage: MemberStage): boolean {
  return stage === 'registered' || stage === 'active'
}
