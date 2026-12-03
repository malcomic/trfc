import { query } from '../config/db.js'
import { COACH_NOTE_MAX_LENGTH, COACH_NOTES_LIMIT } from '../config/coaching.js'
import { UUID_PATTERN } from './progressEntry.js'

export class CoachNoteError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export interface CoachNote {
  id: string
  body: string
  createdAt: string
  updatedAt: string
}

export function normalizeNoteBody(body: unknown): string {
  if (typeof body !== 'string' || !body.trim()) throw new CoachNoteError('Write a note first', 400)
  const text = body.trim()
  if (text.length > COACH_NOTE_MAX_LENGTH) {
    throw new CoachNoteError(`Notes can be up to ${COACH_NOTE_MAX_LENGTH} characters`, 400)
  }
  return text
}

const mapNote = (r: { id: string; body: string; created_at: string | Date; updated_at: string | Date }): CoachNote => ({
  id: r.id,
  body: r.body,
  createdAt: new Date(r.created_at).toISOString(),
  updatedAt: new Date(r.updated_at).toISOString(),
})

/** Notes the signed-in coach wrote about one member, newest first. No other coach or user can read them. */
export async function listNotes(coachId: string, participantId: string, programId: string): Promise<CoachNote[]> {
  const result = await query(
    `SELECT id, body, created_at, updated_at FROM coach_member_notes
     WHERE coach_id = $1 AND participant_id = $2 AND program_id = $3
     ORDER BY created_at DESC`,
    [coachId, participantId, programId]
  )
  return result.rows.map(mapNote)
}

export async function createNote(
  coachId: string,
  participantId: string,
  programId: string,
  body: unknown
): Promise<CoachNote> {
  const text = normalizeNoteBody(body)
  const count = await query(
    `SELECT COUNT(*)::int AS cnt FROM coach_member_notes WHERE coach_id = $1 AND participant_id = $2 AND program_id = $3`,
    [coachId, participantId, programId]
  )
  if (Number(count.rows[0]?.cnt ?? 0) >= COACH_NOTES_LIMIT) {
    throw new CoachNoteError(`You can keep up to ${COACH_NOTES_LIMIT} notes for one member`, 400)
  }
  const inserted = await query(
    `INSERT INTO coach_member_notes (coach_id, participant_id, program_id, body) VALUES ($1, $2, $3, $4)
     RETURNING id, body, created_at, updated_at`,
    [coachId, participantId, programId, text]
  )
  return mapNote(inserted.rows[0])
}

export async function updateNote(
  coachId: string,
  participantId: string,
  programId: string,
  id: string,
  body: unknown
): Promise<CoachNote> {
  if (!UUID_PATTERN.test(id)) throw new CoachNoteError('Note not found', 404)
  const text = normalizeNoteBody(body)
  const updated = await query(
    `UPDATE coach_member_notes SET body = $5, updated_at = NOW()
     WHERE id = $1 AND coach_id = $2 AND participant_id = $3 AND program_id = $4
     RETURNING id, body, created_at, updated_at`,
    [id, coachId, participantId, programId, text]
  )
  if (!updated.rows[0]) throw new CoachNoteError('Note not found', 404)
  return mapNote(updated.rows[0])
}

export async function deleteNote(coachId: string, participantId: string, programId: string, id: string): Promise<void> {
  if (!UUID_PATTERN.test(id)) throw new CoachNoteError('Note not found', 404)
  const deleted = await query(
    `DELETE FROM coach_member_notes WHERE id = $1 AND coach_id = $2 AND participant_id = $3 AND program_id = $4 RETURNING id`,
    [id, coachId, participantId, programId]
  )
  if (!deleted.rows[0]) throw new CoachNoteError('Note not found', 404)
}
