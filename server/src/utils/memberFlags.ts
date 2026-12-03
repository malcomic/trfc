import { NOT_MESSAGED_DAYS, REPLY_TARGET_HOURS } from '../config/coaching.js'
import { isPastWeek, type WeekCell } from './coachCompliance.js'
import type { MemberStage } from './memberStage.js'

export type FlagLevel = 'red' | 'orange'

export const FLAG_CODES = {
  dropped: 'dropped',
  missed_checkins: 'missed_checkins',
  pain_flag: 'pain_flag',
  reply_overdue: 'reply_overdue',
  quiet: 'quiet',
  behind: 'behind',
  low_sessions: 'low_sessions',
  not_messaged: 'not_messaged',
} as const
export type FlagCode = (typeof FLAG_CODES)[keyof typeof FLAG_CODES]

export interface MemberFlag {
  level: FlagLevel
  code: FlagCode
}

export interface FlagInput {
  stage: MemberStage
  quiet: boolean
  /** Week the calendar says the member should be on. */
  expectedWeek: number
  /** Week the member's check-ins have reached. */
  currentWeek: number
  weeks: WeekCell[]
  hasOpenPainFlag: boolean
  /** When the member's oldest unanswered message was sent. */
  waitingSince: Date | null
  /** Last real message from the coach. Welcome and pain-flag notices do not count. */
  lastCoachMessageAt: Date | null
  enrolledAt: Date
  now?: Date
}

export interface MemberFlags {
  red: number
  orange: number
  flags: MemberFlag[]
}

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** Two finished weeks in a row, the latest two, without a check-in. */
function missedTwoCheckinsInARow(weeks: WeekCell[]): boolean {
  const past = weeks.filter(isPastWeek)
  if (past.length < 2) return false
  const [a, b] = past.slice(-2)
  return !a.checkedIn && !b.checkedIn
}

/**
 * Red means a human needs to act now; orange means keep an eye on them. Members who have finished
 * are never flagged.
 */
export function computeFlags(input: FlagInput): MemberFlags {
  const now = input.now ?? new Date()
  const flags: MemberFlag[] = []
  const add = (level: FlagLevel, code: FlagCode) => flags.push({ level, code })

  if (input.stage !== 'finished') {
    if (input.stage === 'dropped') add('red', FLAG_CODES.dropped)
    if (input.stage === 'active' && missedTwoCheckinsInARow(input.weeks)) add('red', FLAG_CODES.missed_checkins)
    if (input.hasOpenPainFlag) add('red', FLAG_CODES.pain_flag)
    if (input.waitingSince && now.getTime() - input.waitingSince.getTime() > REPLY_TARGET_HOURS * HOUR_MS) {
      add('red', FLAG_CODES.reply_overdue)
    }
  }

  if (input.stage === 'active') {
    if (input.quiet) add('orange', FLAG_CODES.quiet)
    if (input.expectedWeek - input.currentWeek >= 1) add('orange', FLAG_CODES.behind)

    const lastFinished = input.weeks.filter(isPastWeek).slice(-1)[0]
    if (lastFinished && lastFinished.planned > 0 && lastFinished.done * 2 < lastFinished.planned) {
      add('orange', FLAG_CODES.low_sessions)
    }

    const reference = input.lastCoachMessageAt ?? input.enrolledAt
    if (now.getTime() - reference.getTime() >= NOT_MESSAGED_DAYS * DAY_MS) add('orange', FLAG_CODES.not_messaged)
  }

  return {
    red: flags.filter((f) => f.level === 'red').length,
    orange: flags.filter((f) => f.level === 'orange').length,
    flags,
  }
}
