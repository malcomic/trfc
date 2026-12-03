import { query } from '../config/db.js'
import { getOrCreateConversation, postMessage } from './coachMessaging.js'
import { sendEmail } from './emailService.js'
import {
  PAIN_FLAG_NOTICE_SUBJECT,
  buildPainFlagNoticeHTML,
  buildPainFlagNoticeText,
} from './emailTemplates.js'

export const PAIN_FLAG_NOTE_MAX_LENGTH = 1000

/** Posted in the member's thread when a coach flags pain or injury. */
export const PAIN_FLAG_MEMBER_MESSAGE =
  'Your coach has asked the TRFC team to check in with you about pain or an injury. We will be in touch. If it is urgent, please see a doctor or physiotherapist.'

export type PainFlagStatus = 'open' | 'handled'

export interface PainFlag {
  id: string
  programId: string
  programName: string | null
  participantId: string
  participantName: string | null
  coachId: string
  coachName: string | null
  coachNote: string | null
  status: PainFlagStatus
  createdAt: string
  handledAt: string | null
  handledByName: string | null
}

export class PainFlagError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export function normalizePainNote(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new PainFlagError('Note must be text', 400)
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length > PAIN_FLAG_NOTE_MAX_LENGTH) {
    throw new PainFlagError(`Note must be ${PAIN_FLAG_NOTE_MAX_LENGTH} characters or fewer`, 400)
  }
  return trimmed
}

const FLAG_SELECT = `
  SELECT f.id, f.program_id, p.name AS program_name, f.participant_id, u.name AS participant_name,
         f.coach_id, cu.name AS coach_name, f.coach_note, f.status, f.created_at, f.handled_at,
         hu.name AS handled_by_name
  FROM coach_pain_flags f
  LEFT JOIN programs p ON p.id = f.program_id
  LEFT JOIN users u ON u.id = f.participant_id
  LEFT JOIN users cu ON cu.id = f.coach_id
  LEFT JOIN users hu ON hu.id = f.handled_by`

function mapFlag(r: Record<string, any>): PainFlag {
  return {
    id: r.id,
    programId: r.program_id,
    programName: r.program_name ?? null,
    participantId: r.participant_id,
    participantName: r.participant_name ?? null,
    coachId: r.coach_id,
    coachName: r.coach_name ?? null,
    coachNote: r.coach_note ?? null,
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
    handledAt: r.handled_at ? new Date(r.handled_at).toISOString() : null,
    handledByName: r.handled_by_name ?? null,
  }
}

/**
 * Records a coach's pain flag and tells the member their coach has passed it on. A member can have one
 * open flag per program, so flagging twice does nothing new. Returns whether a new flag was made.
 */
export async function createPainFlag(input: {
  coachId: string
  programId: string
  participantId: string
  note?: unknown
}): Promise<{ flag: PainFlag; created: boolean }> {
  const note = normalizePainNote(input.note)

  const open = await query(
    `${FLAG_SELECT} WHERE f.program_id = $1 AND f.participant_id = $2 AND f.status = 'open'
     ORDER BY f.created_at DESC LIMIT 1`,
    [input.programId, input.participantId]
  )
  if (open.rows[0]) return { flag: mapFlag(open.rows[0]), created: false }

  const conversation = await getOrCreateConversation(input.programId, input.participantId)
  const message = await postMessage({
    conversationId: conversation.id,
    senderId: input.coachId,
    body: PAIN_FLAG_MEMBER_MESSAGE,
    kind: 'pain_flag',
  })
  const inserted = await query(
    `INSERT INTO coach_pain_flags (program_id, participant_id, coach_id, message_id, coach_note)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [input.programId, input.participantId, input.coachId, message.id, note]
  )
  const flagId = inserted.rows[0].id as string
  const loaded = await query(`${FLAG_SELECT} WHERE f.id = $1`, [flagId])
  return { flag: mapFlag(loaded.rows[0]), created: true }
}

export async function listPainFlags(
  status: PainFlagStatus | 'all' = 'open',
  limit = 200
): Promise<PainFlag[]> {
  const params: unknown[] = [limit]
  let where = ''
  if (status !== 'all') {
    params.push(status)
    where = 'WHERE f.status = $2'
  }
  const result = await query(`${FLAG_SELECT} ${where} ORDER BY f.created_at DESC LIMIT $1`, params)
  return result.rows.map(mapFlag)
}

export async function listPainFlagsForMember(programId: string, participantId: string): Promise<PainFlag[]> {
  const result = await query(
    `${FLAG_SELECT} WHERE f.program_id = $1 AND f.participant_id = $2 ORDER BY f.created_at DESC LIMIT 10`,
    [programId, participantId]
  )
  return result.rows.map(mapFlag)
}

export async function handlePainFlag(flagId: string, adminId: string): Promise<PainFlag> {
  const updated = await query(
    `UPDATE coach_pain_flags SET status = 'handled', handled_by = $2, handled_at = NOW()
     WHERE id = $1 AND status = 'open' RETURNING id`,
    [flagId, adminId]
  )
  if (updated.rows.length === 0) {
    const existing = await query(`${FLAG_SELECT} WHERE f.id = $1`, [flagId])
    if (!existing.rows[0]) throw new PainFlagError('Pain flag not found', 404)
    return mapFlag(existing.rows[0])
  }
  const loaded = await query(`${FLAG_SELECT} WHERE f.id = $1`, [flagId])
  return mapFlag(loaded.rows[0])
}

/**
 * Emails every admin. The email names the member and program only; the coach's note stays in the
 * dashboard. Never throws.
 */
export async function notifyAdminsOfPainFlag(flag: Pick<PainFlag, 'id' | 'participantName' | 'programName'>): Promise<number> {
  try {
    const admins = await query(`SELECT email FROM users WHERE role = 'admin' AND email IS NOT NULL AND anonymised_at IS NULL`)
    const data = {
      memberName: flag.participantName ?? 'A member',
      programName: flag.programName ?? 'a program',
    }
    let sent = 0
    for (const admin of admins.rows as { email: string }[]) {
      const result = await sendEmail({
        to: admin.email,
        subject: PAIN_FLAG_NOTICE_SUBJECT,
        html: buildPainFlagNoticeHTML(data),
        text: buildPainFlagNoticeText(data),
      })
      if (result.success) sent += 1
    }
    if (sent > 0) await query(`UPDATE coach_pain_flags SET email_sent_at = NOW() WHERE id = $1`, [flag.id])
    else console.warn(`Pain flag ${flag.id} saved, but no admin email could be sent.`)
    return sent
  } catch (error) {
    console.error(`Pain flag email failed for ${flag.id}:`, error)
    return 0
  }
}
