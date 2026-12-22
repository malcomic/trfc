import { query } from '../config/db.js'

export type CaptainMessageKind = 'message' | 'welcome' | 'follow_up'

export const MESSAGE_MAX_LENGTH = 4000
export const INBOX_LIMIT = 100
export const THREAD_MESSAGE_LIMIT = 200

export class CaptainMessagingError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'CaptainMessagingError'
  }
}

export function normalizeMessageBody(body: unknown): string {
  if (typeof body !== 'string') {
    throw new CaptainMessagingError('Message body is required', 400)
  }
  const trimmed = body.trim()
  if (!trimmed) throw new CaptainMessagingError('Message cannot be empty', 400)
  if (trimmed.length > MESSAGE_MAX_LENGTH) {
    throw new CaptainMessagingError(`Message must be ${MESSAGE_MAX_LENGTH} characters or fewer`, 400)
  }
  return trimmed
}

export async function getOrCreateConversation(captainId: string, memberId: string) {
  const existing = await query(
    `SELECT id, captain_id, member_id, created_at, last_message_at
     FROM captain_conversations
     WHERE captain_id = $1 AND member_id = $2`,
    [captainId, memberId]
  )
  if (existing.rows[0]) return existing.rows[0]

  const inserted = await query(
    `INSERT INTO captain_conversations (captain_id, member_id)
     VALUES ($1, $2)
     ON CONFLICT (captain_id, member_id) DO UPDATE SET captain_id = EXCLUDED.captain_id
     RETURNING id, captain_id, member_id, created_at, last_message_at`,
    [captainId, memberId]
  )
  return inserted.rows[0]
}

export async function findConversation(captainId: string, memberId: string) {
  const result = await query(
    `SELECT id, captain_id, member_id, created_at, last_message_at
     FROM captain_conversations
     WHERE captain_id = $1 AND member_id = $2`,
    [captainId, memberId]
  )
  return result.rows[0] ?? null
}

export function mapMessage(
  row: {
    id: string
    sender_id: string
    body: string
    created_at: string | Date
    read_at: string | Date | null
    kind?: CaptainMessageKind | null
  },
  viewerId: string
) {
  return {
    id: row.id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    readAt: row.read_at,
    kind: (row.kind ?? 'message') as CaptainMessageKind,
    mine: row.sender_id === viewerId,
  }
}

export async function listMessages(conversationId: string, viewerId: string, limit = THREAD_MESSAGE_LIMIT) {
  const result = await query(
    `SELECT id, sender_id, body, created_at, read_at, kind
     FROM captain_messages
     WHERE conversation_id = $1
     ORDER BY created_at ASC
     LIMIT $2`,
    [conversationId, limit]
  )
  return result.rows.map((r) => mapMessage(r, viewerId))
}

export async function postMessage(input: {
  conversationId: string
  senderId: string
  body: string
  kind?: CaptainMessageKind
}) {
  const body = normalizeMessageBody(input.body)
  const kind = input.kind ?? 'message'
  const inserted = await query(
    `INSERT INTO captain_messages (conversation_id, sender_id, body, kind)
     VALUES ($1, $2, $3, $4)
     RETURNING id, sender_id, body, created_at, read_at, kind`,
    [input.conversationId, input.senderId, body, kind]
  )
  await query(`UPDATE captain_conversations SET last_message_at = NOW() WHERE id = $1`, [
    input.conversationId,
  ])
  return mapMessage(inserted.rows[0], input.senderId)
}

export async function markConversationRead(conversationId: string, viewerId: string) {
  await query(
    `UPDATE captain_messages
     SET read_at = NOW()
     WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL`,
    [conversationId, viewerId]
  )
}

export async function unreadCountForCaptain(captainId: string): Promise<number> {
  const result = await query(
    `SELECT COUNT(*)::int AS cnt
     FROM captain_messages m
     JOIN captain_conversations c ON c.id = m.conversation_id
     WHERE c.captain_id = $1
       AND m.sender_id = c.member_id
       AND m.read_at IS NULL`,
    [captainId]
  )
  return Number(result.rows[0]?.cnt ?? 0)
}

export async function unreadCountForMember(memberId: string): Promise<number> {
  const result = await query(
    `SELECT COUNT(*)::int AS cnt
     FROM captain_messages m
     JOIN captain_conversations c ON c.id = m.conversation_id
     WHERE c.member_id = $1
       AND m.sender_id = c.captain_id
       AND m.read_at IS NULL`,
    [memberId]
  )
  return Number(result.rows[0]?.cnt ?? 0)
}

/** Captain inbox: conversations with members registered under them. */
export async function listInboxForCaptain(captainId: string) {
  const result = await query(
    `SELECT c.id, c.captain_id, c.member_id, c.last_message_at,
            u.name AS member_name,
            (
              SELECT m.body FROM captain_messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC LIMIT 1
            ) AS last_body,
            (
              SELECT COUNT(*)::int FROM captain_messages m
              WHERE m.conversation_id = c.id
                AND m.sender_id = c.member_id
                AND m.read_at IS NULL
            ) AS unread_count,
            (
              SELECT (m.sender_id = c.member_id) FROM captain_messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC LIMIT 1
            ) AS last_from_member
     FROM captain_conversations c
     JOIN users u ON u.id = c.member_id
     WHERE c.captain_id = $1
       AND u.captain_id = $1
       AND u.deletion_requested_at IS NULL
     ORDER BY c.last_message_at DESC
     LIMIT $2`,
    [captainId, INBOX_LIMIT]
  )
  return result.rows.map((r) => ({
    conversationId: r.id as string,
    memberId: r.member_id as string,
    memberName: r.member_name as string,
    lastMessageAt: r.last_message_at as string,
    lastMessagePreview: (r.last_body as string | null) ?? '',
    unreadCount: Number(r.unread_count ?? 0),
    lastFrom: (r.last_from_member ? 'member' : 'captain') as 'member' | 'captain',
  }))
}

/** Resolves the member's registered captain (active) for member-side messaging. */
export async function getMemberCaptain(memberId: string): Promise<{
  captainId: string
  captainName: string
} | null> {
  const result = await query(
    `SELECT c.user_id AS captain_id, u.name AS captain_name
     FROM users m
     JOIN captains c ON c.user_id = m.captain_id AND c.status = 'active'
     JOIN users u ON u.id = c.user_id
     WHERE m.id = $1 AND m.deletion_requested_at IS NULL`,
    [memberId]
  )
  const row = result.rows[0]
  if (!row) return null
  return { captainId: row.captain_id as string, captainName: row.captain_name as string }
}
