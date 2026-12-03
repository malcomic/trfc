import { NOT_RESPONDED_DAYS } from '../config/coaching.js'
import type { MemberFlag } from './memberFlags.js'
import type { MemberStage } from './memberStage.js'

export type MemberTagCode = 'program_expired' | 'not_signed_in' | 'not_messaged' | 'not_responded'

export const MEMBER_TAG_LABELS: Record<MemberTagCode, string> = {
  program_expired: 'Main program expired',
  not_signed_in: 'Not signed in lately',
  not_messaged: 'Not messaged lately',
  not_responded: 'Not responded lately',
}

export interface TagInput {
  stage: MemberStage
  flags: MemberFlag[]
  /** True when the member holds an active place in another program. */
  hasOtherActiveProgram: boolean
  lastCoachMessageAt: Date | null
  lastMemberMessageAt: Date | null
  now?: Date
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The coach wrote last, and the member has been silent for NOT_RESPONDED_DAYS or more since. */
export function hasNotResponded(input: Pick<TagInput, 'stage' | 'lastCoachMessageAt' | 'lastMemberMessageAt' | 'now'>): boolean {
  if (input.stage !== 'active') return false
  const coach = input.lastCoachMessageAt
  if (!coach) return false
  const member = input.lastMemberMessageAt
  if (member && member.getTime() >= coach.getTime()) return false
  const now = input.now ?? new Date()
  return now.getTime() - coach.getTime() >= NOT_RESPONDED_DAYS * DAY_MS
}

/**
 * Plain-language tags for one member. Three of them are the Phase 2 flags under other names, so
 * Home, Members and the member page cannot disagree about who is quiet or not messaged.
 */
export function computeTags(input: TagInput): MemberTagCode[] {
  const has = (code: string) => input.flags.some((f) => f.code === code)
  const tags: MemberTagCode[] = []
  if (input.stage === 'finished' && !input.hasOtherActiveProgram) tags.push('program_expired')
  if (has('quiet')) tags.push('not_signed_in')
  if (has('not_messaged')) tags.push('not_messaged')
  if (hasNotResponded(input)) tags.push('not_responded')
  return tags
}
