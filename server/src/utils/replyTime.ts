import { query } from '../config/db.js'
import { REPLY_TARGET_HOURS, REPLY_WINDOW_DAYS } from '../config/coaching.js'

const HOUR_MS = 60 * 60 * 1000

export interface ThreadMessage {
  /** True when the member wrote it, false when the coach did. */
  fromMember: boolean
  createdAt: Date
}

export interface ThreadReplyStats {
  /** Hours the coach took to answer each run of member messages. */
  replyHours: number[]
  /** When the oldest unanswered member message was sent, if any. */
  waitingSince: Date | null
}

/**
 * The reply clock starts at the first member message that has no coach answer yet and stops at the
 * coach's next message. Several member messages in a row count as one wait.
 */
export function threadReplyStats(messages: ThreadMessage[]): ThreadReplyStats {
  const sorted = [...messages].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  const replyHours: number[] = []
  let waitingSince: Date | null = null
  for (const m of sorted) {
    if (m.fromMember) {
      if (!waitingSince) waitingSince = m.createdAt
    } else if (waitingSince) {
      replyHours.push((m.createdAt.getTime() - waitingSince.getTime()) / HOUR_MS)
      waitingSince = null
    }
  }
  return { replyHours, waitingSince }
}

export interface ReplySummary {
  /** Average hours to reply, or null when the coach has not replied to anyone in the window. */
  averageHours: number | null
  targetHours: number
  repliedCount: number
  /** Replies sent within the target. */
  withinTargetCount: number
  /** Members whose latest message has waited longer than the target. */
  overdueCount: number
  /** Members whose latest message is still waiting, however recent. */
  waitingCount: number
}

export function summarizeReplies(
  threads: ThreadReplyStats[],
  now: Date = new Date(),
  targetHours: number = REPLY_TARGET_HOURS
): ReplySummary {
  const all = threads.flatMap((t) => t.replyHours)
  const waiting = threads.filter((t) => t.waitingSince)
  return {
    averageHours: all.length ? all.reduce((sum, h) => sum + h, 0) / all.length : null,
    targetHours,
    repliedCount: all.length,
    withinTargetCount: all.filter((h) => h <= targetHours).length,
    overdueCount: waiting.filter((t) => (now.getTime() - (t.waitingSince as Date).getTime()) / HOUR_MS > targetHours)
      .length,
    waitingCount: waiting.length,
  }
}

/** Reply numbers for a coach's conversations over the last REPLY_WINDOW_DAYS days. */
export async function loadReplySummary(coachId: string, now: Date = new Date()): Promise<ReplySummary> {
  const since = new Date(now.getTime() - REPLY_WINDOW_DAYS * 24 * HOUR_MS)
  const result = await query(
    `SELECT m.conversation_id, (m.sender_id = c.participant_id) AS from_member, m.created_at
     FROM coach_messages m
     JOIN coach_conversations c ON c.id = m.conversation_id
     JOIN coach_program_assignments a ON a.program_id = c.program_id AND a.coach_id = $1
     WHERE m.created_at >= $2
       AND (m.kind = 'message' OR m.sender_id = c.participant_id)
     ORDER BY m.conversation_id, m.created_at`,
    [coachId, since]
  )
  const byConversation = new Map<string, ThreadMessage[]>()
  for (const row of result.rows as { conversation_id: string; from_member: boolean; created_at: string | Date }[]) {
    const list = byConversation.get(row.conversation_id) ?? []
    list.push({ fromMember: row.from_member, createdAt: new Date(row.created_at) })
    byConversation.set(row.conversation_id, list)
  }
  return summarizeReplies([...byConversation.values()].map(threadReplyStats), now)
}
