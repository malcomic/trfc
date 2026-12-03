import { query } from '../config/db.js'
import { BROADCAST_MAX } from '../config/coaching.js'
import { getAssignedProgramIds } from './coachAccess.js'
import {
  CoachMessagingError,
  getOrCreateConversation,
  normalizeMessageBody,
  postMessage,
} from './coachMessaging.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface BroadcastRecipient {
  programId: string
  userId: string
}

export interface BroadcastResult {
  sent: number
  failed: { userId: string; programId: string; reason: string }[]
}

/** Puts the member's first name where the coach wrote {first_name}. */
export function expandFirstName(body: string, fullName: string | null | undefined): string {
  const first = (fullName ?? '').trim().split(/\s+/)[0] || 'there'
  return body.replace(/\{first_name\}/g, first)
}

/** Reads the recipient list, drops repeats and rejects lists that are empty or too long. */
export function normalizeRecipients(value: unknown): BroadcastRecipient[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new CoachMessagingError('Choose at least one member', 400)
  }
  const seen = new Set<string>()
  const recipients: BroadcastRecipient[] = []
  for (const item of value) {
    const programId = (item as { programId?: unknown } | null)?.programId
    const userId = (item as { userId?: unknown } | null)?.userId
    if (typeof programId !== 'string' || typeof userId !== 'string' || !programId || !userId) {
      throw new CoachMessagingError('Each recipient needs a program and a member', 400)
    }
    const key = `${programId}:${userId}`
    if (seen.has(key)) continue
    seen.add(key)
    recipients.push({ programId, userId })
  }
  if (recipients.length > BROADCAST_MAX) {
    throw new CoachMessagingError(`You can message up to ${BROADCAST_MAX} members at once`, 400)
  }
  return recipients
}

/**
 * Sends the same message to several members as separate 1:1 messages. A recipient who is not in one
 * of the coach's programs, or whose message fails, is reported without stopping the rest.
 */
export async function sendBroadcast(input: {
  coachId: string
  recipients: unknown
  body: unknown
}): Promise<BroadcastResult> {
  const body = normalizeMessageBody(input.body)
  const recipients = normalizeRecipients(input.recipients)

  const programIds = await getAssignedProgramIds(input.coachId)
  const enrolled = new Map<string, string>()
  const validIds = [...new Set(recipients.map((r) => r.userId))].filter((id) => UUID.test(id))
  if (programIds.length > 0 && validIds.length > 0) {
    const result = await query(
      `SELECT pe.user_id, pe.program, u.name
       FROM program_enrollments pe JOIN users u ON u.id = pe.user_id
       WHERE pe.program = ANY($1::varchar[]) AND pe.user_id = ANY($2::uuid[])`,
      [programIds, validIds]
    )
    for (const r of result.rows as { user_id: string; program: string; name: string }[]) {
      enrolled.set(`${r.program}:${r.user_id}`, r.name)
    }
  }

  const outcome: BroadcastResult = { sent: 0, failed: [] }
  for (const recipient of recipients) {
    const name = enrolled.get(`${recipient.programId}:${recipient.userId}`)
    if (name === undefined) {
      outcome.failed.push({ ...recipient, reason: 'Not one of your members' })
      continue
    }
    try {
      const conversation = await getOrCreateConversation(recipient.programId, recipient.userId)
      await postMessage({
        conversationId: conversation.id,
        senderId: input.coachId,
        body: expandFirstName(body, name),
      })
      outcome.sent += 1
    } catch (error) {
      console.error(`Broadcast to ${recipient.userId} failed:`, error)
      outcome.failed.push({ ...recipient, reason: 'Could not send' })
    }
  }
  return outcome
}
