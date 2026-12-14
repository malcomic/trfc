import {
  COACH_WEEKLY_POSTS_TARGET,
  NEW_MEMBER_DAYS,
  PHASE_ENDING_WEEKS,
} from '../config/coaching.js'

export const JOURNEY_STAGES = [
  'welcome',
  'settle_in',
  'weekly_rhythm',
  'early_warning',
  'halfway',
  'finish',
] as const

export type JourneyStage = (typeof JOURNEY_STAGES)[number]

export const JOURNEY_STAGE_LABELS: Record<JourneyStage, string> = {
  welcome: 'Welcome',
  settle_in: 'Settle in',
  weekly_rhythm: 'Weekly rhythm',
  early_warning: 'Early warning',
  halfway: 'Halfway review',
  finish: 'Finish and next step',
}

/**
 * Map batch open week (1-based) into the six journey stages for the strip.
 * openWeek 0 (not started) → welcome.
 */
export function journeyStageFromOpenWeek(openWeek: number, totalWeeks: number): JourneyStage {
  if (!totalWeeks || totalWeeks < 1 || openWeek <= 0) return 'welcome'
  const ratio = openWeek / totalWeeks
  if (openWeek === 1) return 'welcome'
  if (ratio < 0.25) return 'settle_in'
  if (ratio < 0.45) return 'weekly_rhythm'
  if (ratio < 0.55) return 'early_warning'
  if (ratio < 0.85) return 'halfway'
  return 'finish'
}

export function isHalfwayMember(currentWeek: number, totalWeeks: number): boolean {
  if (totalWeeks < 2) return false
  const mid = Math.ceil(totalWeeks / 2)
  return currentWeek === mid || currentWeek === mid + 1
}

export function isFinishMember(currentWeek: number, totalWeeks: number, graduated: boolean): boolean {
  if (graduated) return false
  if (totalWeeks < 1) return false
  return currentWeek > totalWeeks - PHASE_ENDING_WEEKS
}

export function groupPostsProgress(postsThisWeek: number, target = COACH_WEEKLY_POSTS_TARGET) {
  return {
    count: postsThisWeek,
    target,
    remaining: Math.max(0, target - postsThisWeek),
    met: postsThisWeek >= target,
  }
}

export { NEW_MEMBER_DAYS }
