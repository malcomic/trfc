import { query } from '../config/db.js'
import { ZONE_ACTIVITY_CTES, type MemberStatus } from './captainZone.js'
import {
  CaptainMessagingError,
  getOrCreateConversation,
  normalizeMessageBody,
  postMessage,
} from './captainMessaging.js'
import { awardFollowUpPoints, awardWelcomePoints } from './captainPoints.js'

export class CaptainMemberActionError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'CaptainMemberActionError'
  }
}

export type ActionChannel = 'whatsapp' | 'logged_only' | 'app'

async function loadSharedWhatsapp(captainId: string, memberId: string): Promise<string | null> {
  const result = await query(
    `SELECT CASE WHEN s.enabled THEN COALESCE(u.whatsapp, u.phone_normalized) END AS whatsapp
     FROM users u
     LEFT JOIN captain_whatsapp_shares s ON s.member_id = u.id AND s.captain_id = $1
     WHERE u.id = $2`,
    [captainId, memberId]
  )
  return (result.rows[0]?.whatsapp as string | null) ?? null
}

/**
 * Confirms the actor is an active captain and the member is registered under them.
 * Returns the member's display name for WhatsApp prefills if needed later.
 */
export async function assertMyMember(captainId: string, memberId: string): Promise<{ name: string }> {
  const captain = await query(
    `SELECT status FROM captains WHERE user_id = $1`,
    [captainId]
  )
  if (!captain.rows[0]) {
    throw new CaptainMemberActionError('Captain profile not found', 404)
  }
  if (captain.rows[0].status !== 'active') {
    throw new CaptainMemberActionError('Your captain account is not active', 403)
  }

  const member = await query(
    `SELECT name FROM users
     WHERE id = $1
       AND captain_id = $2
       AND role = 'member'
       AND deletion_requested_at IS NULL`,
    [memberId, captainId]
  )
  if (!member.rows[0]) {
    throw new CaptainMemberActionError('That member is not registered under you', 403)
  }
  return { name: member.rows[0].name as string }
}

async function loadMemberCareRow(
  captainId: string,
  memberId: string
): Promise<{ status: MemberStatus; follow_up_count: number; welcomed_at: string | null } | null> {
  const result = await query(
    `WITH ${ZONE_ACTIVITY_CTES}
     SELECT m.status, m.follow_up_count, m.welcomed_at
     FROM member_status m
     WHERE m.id = $2 AND m.is_my_member`,
    [captainId, memberId]
  )
  const row = result.rows[0]
  if (!row) return null
  return {
    status: row.status as MemberStatus,
    follow_up_count: Number(row.follow_up_count ?? 0),
    welcomed_at: row.welcomed_at ? String(row.welcomed_at) : null,
  }
}

function parseBody(body: unknown): string {
  try {
    return normalizeMessageBody(body)
  } catch (error) {
    if (error instanceof CaptainMessagingError) {
      throw new CaptainMemberActionError(error.message, error.status)
    }
    throw error
  }
}

/** Logs a one-time welcome via in-app message. Allowed until the first welcome exists. */
export async function logWelcome(captainId: string, memberId: string, body: unknown) {
  const text = parseBody(body)
  await assertMyMember(captainId, memberId)

  const existing = await query(
    `SELECT created_at FROM captain_member_actions
     WHERE captain_id = $1 AND member_id = $2 AND kind = 'welcome'
     LIMIT 1`,
    [captainId, memberId]
  )
  if (existing.rows[0]) {
    throw new CaptainMemberActionError('You already welcomed this member', 409)
  }

  const conversation = await getOrCreateConversation(captainId, memberId)
  const message = await postMessage({
    conversationId: conversation.id,
    senderId: captainId,
    body: text,
    kind: 'welcome',
  })

  const inserted = await query(
    `INSERT INTO captain_member_actions (captain_id, member_id, kind, channel)
     VALUES ($1, $2, 'welcome', 'app')
     RETURNING id, created_at`,
    [captainId, memberId]
  )
  await awardWelcomePoints(captainId, inserted.rows[0].id as string).catch((err) =>
    console.error('Captain welcome points failed:', err?.message || err)
  )
  const whatsapp = await loadSharedWhatsapp(captainId, memberId)
  return {
    welcomed_at: inserted.rows[0].created_at as string,
    whatsapp,
    message,
  }
}

/** Logs a follow-up via in-app message when the member is at risk or flagged. */
export async function logFollowUp(captainId: string, memberId: string, body: unknown) {
  const text = parseBody(body)
  await assertMyMember(captainId, memberId)

  const care = await loadMemberCareRow(captainId, memberId)
  if (!care) {
    throw new CaptainMemberActionError('That member is not registered under you', 403)
  }
  if (care.status !== 'at_risk' && care.status !== 'flagged' && care.status !== 'pending_removal') {
    throw new CaptainMemberActionError('Follow-up is only for members who are at risk or flagged', 400)
  }

  const conversation = await getOrCreateConversation(captainId, memberId)
  const message = await postMessage({
    conversationId: conversation.id,
    senderId: captainId,
    body: text,
    kind: 'follow_up',
  })

  const action = await query(
    `INSERT INTO captain_member_actions (captain_id, member_id, kind, channel)
     VALUES ($1, $2, 'follow_up', 'app')
     RETURNING id`,
    [captainId, memberId]
  )
  await awardFollowUpPoints(captainId, action.rows[0].id as string).catch((err) =>
    console.error('Captain follow-up points failed:', err?.message || err)
  )

  const after = await loadMemberCareRow(captainId, memberId)
  const whatsapp = await loadSharedWhatsapp(captainId, memberId)
  return {
    follow_up_count: after?.follow_up_count ?? care.follow_up_count + 1,
    status: after?.status ?? care.status,
    whatsapp,
    message,
  }
}
