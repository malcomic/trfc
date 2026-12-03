import { query } from '../config/db.js'
import { SAVED_REPLY_LIMIT, SAVED_REPLY_MAX_LENGTH } from '../config/coaching.js'

export const SAVED_REPLY_TITLE_MAX_LENGTH = 60

export class SavedReplyError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface SavedReply {
  id: string
  title: string
  body: string
  sortOrder: number
}

/** Five replies a new coach starts with. They can edit or delete them. */
export const STARTER_REPLIES: { title: string; body: string }[] = [
  { title: 'Well done', body: 'Well done, {first_name}! That was a strong week. Keep it going.' },
  { title: 'Checking in', body: 'Hi {first_name}, I noticed we have not heard from you for a few days. How are you getting on?' },
  { title: 'Missed a session', body: 'No stress about the missed session, {first_name}. Pick up with the next one and tell me if anything got in the way.' },
  { title: 'Rest and recover', body: 'Take it easy today, {first_name}. Rest is part of the plan. How is your body feeling?' },
  { title: 'Question about your form', body: 'Thanks for the update, {first_name}. Tell me a bit more about how that felt and I will adjust the plan if needed.' },
]

const mapReply = (r: { id: string; title: string; body: string; sort_order: number }): SavedReply => ({
  id: r.id,
  title: r.title,
  body: r.body,
  sortOrder: Number(r.sort_order),
})

export function normalizeSavedReply(input: { title?: unknown; body?: unknown }): { title: string; body: string } {
  if (typeof input.title !== 'string' || !input.title.trim()) throw new SavedReplyError('Title is required', 400)
  if (typeof input.body !== 'string' || !input.body.trim()) throw new SavedReplyError('Reply text is required', 400)
  const title = input.title.trim()
  const body = input.body.trim()
  if (title.length > SAVED_REPLY_TITLE_MAX_LENGTH) {
    throw new SavedReplyError(`Title must be ${SAVED_REPLY_TITLE_MAX_LENGTH} characters or fewer`, 400)
  }
  if (body.length > SAVED_REPLY_MAX_LENGTH) {
    throw new SavedReplyError(`Reply must be ${SAVED_REPLY_MAX_LENGTH} characters or fewer`, 400)
  }
  return { title, body }
}

/** The coach's saved replies. The first time, five starter replies are added. */
export async function listSavedReplies(coachId: string): Promise<SavedReply[]> {
  const load = () =>
    query(
      `SELECT id, title, body, sort_order FROM coach_saved_replies WHERE coach_id = $1 ORDER BY sort_order, created_at`,
      [coachId]
    )
  let result = await load()
  if (result.rows.length === 0) {
    const seeded = await query(
      `SELECT 1 FROM coach_saved_replies WHERE coach_id = $1 LIMIT 1`,
      [coachId]
    )
    if (seeded.rows.length === 0) {
      for (const [index, reply] of STARTER_REPLIES.entries()) {
        await query(
          `INSERT INTO coach_saved_replies (coach_id, title, body, sort_order) VALUES ($1, $2, $3, $4)`,
          [coachId, reply.title, reply.body, index]
        )
      }
      result = await load()
    }
  }
  return result.rows.map(mapReply)
}

export async function createSavedReply(coachId: string, input: { title?: unknown; body?: unknown }): Promise<SavedReply> {
  const { title, body } = normalizeSavedReply(input)
  const count = await query(`SELECT COUNT(*)::int AS cnt, COALESCE(MAX(sort_order), -1) AS top FROM coach_saved_replies WHERE coach_id = $1`, [coachId])
  if (Number(count.rows[0]?.cnt ?? 0) >= SAVED_REPLY_LIMIT) {
    throw new SavedReplyError(`You can save up to ${SAVED_REPLY_LIMIT} replies`, 400)
  }
  const next = Number(count.rows[0]?.top ?? -1) + 1
  const inserted = await query(
    `INSERT INTO coach_saved_replies (coach_id, title, body, sort_order) VALUES ($1, $2, $3, $4)
     RETURNING id, title, body, sort_order`,
    [coachId, title, body, next]
  )
  return mapReply(inserted.rows[0])
}

export async function updateSavedReply(
  coachId: string,
  id: string,
  input: { title?: unknown; body?: unknown }
): Promise<SavedReply> {
  if (!UUID.test(id)) throw new SavedReplyError('Saved reply not found', 404)
  const { title, body } = normalizeSavedReply(input)
  const updated = await query(
    `UPDATE coach_saved_replies SET title = $3, body = $4, updated_at = NOW()
     WHERE id = $1 AND coach_id = $2 RETURNING id, title, body, sort_order`,
    [id, coachId, title, body]
  )
  if (!updated.rows[0]) throw new SavedReplyError('Saved reply not found', 404)
  return mapReply(updated.rows[0])
}

export async function deleteSavedReply(coachId: string, id: string): Promise<void> {
  if (!UUID.test(id)) throw new SavedReplyError('Saved reply not found', 404)
  const deleted = await query(`DELETE FROM coach_saved_replies WHERE id = $1 AND coach_id = $2 RETURNING id`, [id, coachId])
  if (!deleted.rows[0]) throw new SavedReplyError('Saved reply not found', 404)
}
