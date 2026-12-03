import { PHASE_ENDING_WEEKS } from '../config/coaching.js'
import { daysBetween } from './nairobiDate.js'
import type { MemberStage } from './memberStage.js'

export interface PhaseInput {
  stage: MemberStage
  graduated: boolean
  totalWeeks: number
  /** The week the calendar says the member should be on. */
  expectedWeek: number
  /** Graduation date for the member's batch, already moved by any freeze. */
  graduationDate: string | null
  today: string
}

/** Active members in the last PHASE_ENDING_WEEKS weeks of the program, or within 14 days of graduation. */
export function isPhaseEndingInput(input: PhaseInput): boolean {
  if (input.stage !== 'active' || input.graduated || input.totalWeeks <= 0) return false
  if (input.expectedWeek >= input.totalWeeks - PHASE_ENDING_WEEKS + 1) return true
  if (!input.graduationDate) return false
  const left = daysBetween(input.today, input.graduationDate)
  return left >= 0 && left <= 14
}

export type PhaseWarning = 'ending' | 'expired' | null

/**
 * "ending" while the last weeks run, "expired" when the program is over and the member has nothing
 * else active, so a member never reaches a week with nothing planned.
 */
export function phaseWarning(input: PhaseInput & { hasOtherActiveProgram: boolean }): PhaseWarning {
  if (input.stage === 'finished' && !input.hasOtherActiveProgram) return 'expired'
  if (isPhaseEndingInput(input)) return 'ending'
  return null
}
