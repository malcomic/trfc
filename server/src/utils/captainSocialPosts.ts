import { query } from '../config/db.js'
import {
  appendCaptainPoints,
  getCaptainPointsSettings,
  nairobiMonthKey,
} from './captainPoints.js'

export class CaptainSocialPostError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'CaptainSocialPostError'
  }
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

async function awardedSocialCount(captainId: string, month: string) {
  const result = await query(
    `SELECT COUNT(*)::int AS n FROM captain_points_ledger
     WHERE captain_id = $1 AND month = $2 AND kind = 'social_post' AND points > 0`,
    [captainId, month]
  )
  return Number(result.rows[0]?.n ?? 0)
}

export async function submitCaptainSocialPost(input: {
  captainId: string
  url: string
  eventId?: string | null
  note?: string | null
}) {
  const url = input.url.trim()
  if (!isHttpsUrl(url)) throw new CaptainSocialPostError('The post link must start with https://', 400)
  const note = input.note?.trim() || null
  if (note && note.length > 500) throw new CaptainSocialPostError('The note must be 500 characters or fewer', 400)
  let eventId: string | null = input.eventId?.trim() || null
  if (eventId) {
    const event = await query(`SELECT id FROM events WHERE id = $1`, [eventId])
    if (!event.rows[0]) throw new CaptainSocialPostError('Event not found', 404)
  }

  const inserted = await query(
    `INSERT INTO captain_social_posts (captain_id, event_id, url, note)
     VALUES ($1, $2, $3, $4)
     RETURNING id, event_id, url, note, status, created_at`,
    [input.captainId, eventId, url, note]
  )
  return inserted.rows[0]
}

export async function listCaptainSocialPosts(captainId: string) {
  const settings = await getCaptainPointsSettings()
  const month = nairobiMonthKey()
  const [posts, awarded] = await Promise.all([
    query(
      `SELECT p.id, p.event_id, p.url, p.note, p.status, p.reject_reason, p.created_at, p.decided_at,
              e.title AS event_title
       FROM captain_social_posts p
       LEFT JOIN events e ON e.id = p.event_id
       WHERE p.captain_id = $1
       ORDER BY p.created_at DESC
       LIMIT 40`,
      [captainId]
    ),
    awardedSocialCount(captainId, month),
  ])
  return {
    posts: posts.rows,
    awardedThisMonth: awarded,
    cap: settings.socialPostCap,
    points: settings.socialPostPoints,
  }
}

export async function listPendingSocialPosts() {
  const result = await query(
    `SELECT p.id, p.captain_id, p.event_id, p.url, p.note, p.status, p.created_at,
            u.name AS captain_name, e.title AS event_title
     FROM captain_social_posts p
     JOIN users u ON u.id = p.captain_id
     LEFT JOIN events e ON e.id = p.event_id
     WHERE p.status = 'pending'
     ORDER BY p.created_at ASC`
  )
  return result.rows
}

export async function decideCaptainSocialPost(input: {
  postId: string
  status: 'approved' | 'rejected'
  reason?: string
  adminId: string
}) {
  const existing = await query(
    `SELECT id, captain_id, status FROM captain_social_posts WHERE id = $1`,
    [input.postId]
  )
  const row = existing.rows[0]
  if (!row) throw new CaptainSocialPostError('Post not found', 404)
  if (row.status !== 'pending') throw new CaptainSocialPostError('This post was already reviewed', 409)

  const reason = input.reason?.trim() || null
  if (input.status === 'rejected' && (!reason || reason.length < 3)) {
    throw new CaptainSocialPostError('Give a short reason', 400)
  }

  const updated = await query(
    `UPDATE captain_social_posts
     SET status = $2, decided_by = $3, decided_at = NOW(), reject_reason = $4
     WHERE id = $1 AND status = 'pending'
     RETURNING id, captain_id, status`,
    [input.postId, input.status, input.adminId, input.status === 'rejected' ? reason : null]
  )
  if (!updated.rows[0]) throw new CaptainSocialPostError('This post was already reviewed', 409)

  if (input.status !== 'approved') return { ...updated.rows[0], pointsAwarded: 0 }

  const settings = await getCaptainPointsSettings()
  const month = nairobiMonthKey()
  const awarded = await awardedSocialCount(row.captain_id, month)
  let pointsAwarded = 0
  if (settings.socialPostPoints > 0 && awarded < settings.socialPostCap) {
    const ledger = await appendCaptainPoints({
      captainId: row.captain_id,
      points: settings.socialPostPoints,
      kind: 'social_post',
      sourceType: 'captain_social_post',
      sourceId: row.id,
      createdBy: input.adminId,
      note: 'Approved social post',
    })
    if (ledger) pointsAwarded = settings.socialPostPoints
  }
  return { ...updated.rows[0], pointsAwarded }
}
