import { query } from '../config/db.js'
import { appendCaptainPoints, getCaptainPointsSettings } from './captainPoints.js'

export class EventFeedbackError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'EventFeedbackError'
  }
}

const SCANNED_MEMBERS_SQL = `
  SELECT DISTINCT u.id, u.email, u.name, u.captain_id
  FROM users u
  JOIN (
    SELECT user_id FROM event_checkins WHERE event_id = $1
    UNION
    SELECT user_id FROM tickets
    WHERE event_id = $1 AND checked_in_at IS NOT NULL AND user_id IS NOT NULL
  ) s ON s.user_id = u.id
  WHERE u.deletion_requested_at IS NULL
`

export async function loadEventFeedbackSummary(eventId: string) {
  const event = await query(
    `SELECT id, title, event_date, cancelled_at FROM events WHERE id = $1`,
    [eventId]
  )
  if (!event.rows[0]) throw new EventFeedbackError('Event not found', 404)
  const send = await query(`SELECT * FROM event_feedback_sends WHERE event_id = $1`, [eventId])
  const replies = await query(
    `SELECT COUNT(*)::int AS n FROM event_replies WHERE event_id = $1`,
    [eventId]
  )
  return {
    event: event.rows[0],
    send: send.rows[0] ?? null,
    replyCount: Number(replies.rows[0]?.n ?? 0),
  }
}

export async function queueEventFeedbackEmails(eventId: string, adminId: string) {
  const event = await query(
    `SELECT id, title, event_date, cancelled_at FROM events WHERE id = $1`,
    [eventId]
  )
  const row = event.rows[0]
  if (!row) throw new EventFeedbackError('Event not found', 404)
  if (row.cancelled_at) throw new EventFeedbackError('Cancelled events do not send feedback email', 400)
  if (new Date(row.event_date).getTime() > Date.now()) {
    throw new EventFeedbackError('The event has not happened yet', 400)
  }
  const existing = await query(`SELECT event_id FROM event_feedback_sends WHERE event_id = $1`, [eventId])
  if (existing.rows[0]) throw new EventFeedbackError('Feedback email was already sent for this event', 409)

  const scanned = await query(SCANNED_MEMBERS_SQL, [eventId])
  const recipients = scanned.rows.filter(
    (member) => typeof member.email === 'string' && member.email.trim() !== ''
  )

  await query(
    `INSERT INTO event_feedback_sends (event_id, sent_by, scanned_count, emailed_count)
     VALUES ($1, $2, $3, $4)`,
    [eventId, adminId, scanned.rows.length, recipients.length]
  )
  for (const member of recipients) {
    await query(
      `INSERT INTO event_feedback_emails (event_id, user_id, email)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [eventId, member.id, String(member.email).trim()]
    )
  }
  return {
    scannedCount: scanned.rows.length,
    emailedCount: recipients.length,
    replyCount: 0,
  }
}

async function assertCanReply(eventId: string, userId: string) {
  const event = await query(
    `SELECT id, title, event_date, cancelled_at FROM events WHERE id = $1`,
    [eventId]
  )
  if (!event.rows[0] || event.rows[0].cancelled_at) {
    throw new EventFeedbackError('Event not found', 404)
  }
  const send = await query(`SELECT event_id FROM event_feedback_sends WHERE event_id = $1`, [eventId])
  if (!send.rows[0]) throw new EventFeedbackError('Feedback is not open for this event yet', 400)
  const scanned = await query(
    `SELECT 1 FROM event_checkins WHERE event_id = $1 AND user_id = $2
     UNION
     SELECT 1 FROM tickets
     WHERE event_id = $1 AND user_id = $2 AND checked_in_at IS NOT NULL
     LIMIT 1`,
    [eventId, userId]
  )
  if (!scanned.rows[0]) throw new EventFeedbackError('Only members who were scanned can reply', 403)
  const existing = await query(
    `SELECT id, kind FROM event_replies WHERE event_id = $1 AND user_id = $2`,
    [eventId, userId]
  )
  return { event: event.rows[0], existing: existing.rows[0] ?? null }
}

export async function getEventFeedbackForm(eventId: string, userId: string) {
  const { event, existing } = await assertCanReply(eventId, userId)
  return {
    eventId: event.id,
    title: event.title,
    eventDate: event.event_date,
    replied: !!existing,
    replyKind: existing?.kind ?? null,
  }
}

export async function submitEventFeedback(input: {
  eventId: string
  userId: string
  kind: 'feedback' | 'testimonial'
  message: string
  memberName?: string
  rating?: number
}) {
  const message = input.message.trim()
  if (message.length < 8) throw new EventFeedbackError('Write a short reply', 400)
  if (message.length > 2000) throw new EventFeedbackError('The reply must be 2000 characters or fewer', 400)
  if (input.kind !== 'feedback' && input.kind !== 'testimonial') {
    throw new EventFeedbackError('Choose feedback or a testimonial', 400)
  }

  const { existing } = await assertCanReply(input.eventId, input.userId)
  if (existing) throw new EventFeedbackError('You already replied for this event', 409)

  let testimonialId: string | null = null
  if (input.kind === 'testimonial') {
    const rating = Number(input.rating ?? 5)
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new EventFeedbackError('Rating must be between 1 and 5', 400)
    }
    const name = (input.memberName || '').trim() || 'Member'
    const inserted = await query(
      `INSERT INTO testimonials (member_name, message, rating, user_id, event_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [name.slice(0, 100), message, rating, input.userId, input.eventId]
    )
    testimonialId = inserted.rows[0].id
  }

  let reply
  try {
    const inserted = await query(
      `INSERT INTO event_replies (event_id, user_id, kind, message, testimonial_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, kind`,
      [input.eventId, input.userId, input.kind, message, testimonialId]
    )
    reply = inserted.rows[0]
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw new EventFeedbackError('You already replied for this event', 409)
    }
    throw error
  }

  if (input.kind === 'feedback') {
    const member = await query(
      `SELECT captain_id FROM users WHERE id = $1 AND captain_id IS NOT NULL AND deletion_requested_at IS NULL`,
      [input.userId]
    )
    const captainId = member.rows[0]?.captain_id as string | undefined
    if (captainId) {
      const settings = await getCaptainPointsSettings()
      if (settings.eventFeedbackPoints > 0) {
        await appendCaptainPoints({
          captainId,
          points: settings.eventFeedbackPoints,
          kind: 'event_feedback',
          sourceType: 'event_reply',
          sourceId: reply.id,
          note: 'Member sent event feedback',
        })
      }
    }
  }

  return { id: reply.id, kind: reply.kind }
}

export async function listCaptainEventFeedback(captainId: string) {
  const result = await query(
    `SELECT e.id AS event_id, e.title, e.event_date,
            s.sent_at,
            COUNT(DISTINCT scanned.user_id)::int AS scanned_count,
            COUNT(DISTINCT r.id)::int AS reply_count
     FROM event_feedback_sends s
     JOIN events e ON e.id = s.event_id
     JOIN (
       SELECT event_id, user_id FROM event_checkins
       UNION
       SELECT event_id, user_id FROM tickets
       WHERE checked_in_at IS NOT NULL AND user_id IS NOT NULL
     ) scanned ON scanned.event_id = e.id
     JOIN users u ON u.id = scanned.user_id AND u.captain_id = $1
     LEFT JOIN event_replies r ON r.event_id = e.id AND r.user_id = u.id
     GROUP BY e.id, e.title, e.event_date, s.sent_at
     ORDER BY e.event_date DESC
     LIMIT 20`,
    [captainId]
  )
  return result.rows
}
