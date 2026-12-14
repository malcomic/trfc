import { PROGRAM_NOTE_MAX_LENGTH, PROGRAM_REPORT_MAX_LENGTH } from '../config/coaching.js'
import { query } from '../config/db.js'
import { sendEmail } from './emailService.js'
import {
  PROGRAM_REPORT_NOTICE_SUBJECT,
  buildProgramReportNoticeHTML,
  buildProgramReportNoticeText,
} from './emailTemplates.js'

export class ProgramReportError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export interface ProgramNote {
  coachId: string
  programId: string
  body: string
  updatedAt: string
}

export interface ProgramReport {
  id: string
  coachId: string
  programId: string
  note: string
  emailSentAt: string | null
  createdAt: string
  coachName?: string
  programName?: string
}

export function normalizeProgramNoteBody(raw: unknown): string {
  if (typeof raw !== 'string') throw new ProgramReportError('Note must be text', 400)
  return raw.slice(0, PROGRAM_NOTE_MAX_LENGTH)
}

export function normalizeReportNote(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) throw new ProgramReportError('Write a short note for admin', 400)
  const note = raw.trim()
  if (note.length > PROGRAM_REPORT_MAX_LENGTH) throw new ProgramReportError('Note is too long', 400)
  return note
}

export async function getProgramNote(coachId: string, programId: string): Promise<ProgramNote> {
  const res = await query(
    `SELECT coach_id, program_id, body, updated_at FROM coach_program_notes
     WHERE coach_id = $1 AND program_id = $2`,
    [coachId, programId]
  )
  if (!res.rows[0]) {
    return { coachId, programId, body: '', updatedAt: new Date().toISOString() }
  }
  return {
    coachId: res.rows[0].coach_id,
    programId: res.rows[0].program_id,
    body: res.rows[0].body || '',
    updatedAt: new Date(res.rows[0].updated_at).toISOString(),
  }
}

export async function upsertProgramNote(coachId: string, programId: string, bodyRaw: unknown): Promise<ProgramNote> {
  const body = normalizeProgramNoteBody(bodyRaw)
  await query(
    `INSERT INTO coach_program_notes (coach_id, program_id, body, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (coach_id, program_id) DO UPDATE SET body = EXCLUDED.body, updated_at = NOW()`,
    [coachId, programId, body]
  )
  return getProgramNote(coachId, programId)
}

export async function createProgramReport(
  coachId: string,
  programId: string,
  noteRaw: unknown
): Promise<ProgramReport> {
  const note = normalizeReportNote(noteRaw)
  const inserted = await query(
    `INSERT INTO coach_program_reports (coach_id, program_id, note)
     VALUES ($1, $2, $3)
     RETURNING id, coach_id, program_id, note, email_sent_at, created_at`,
    [coachId, programId, note]
  )
  const row = inserted.rows[0]
  const meta = await query(
    `SELECT u.name AS coach_name, p.name AS program_name
     FROM users u, programs p
     WHERE u.id = $1 AND p.id = $2`,
    [coachId, programId]
  )
  return {
    id: row.id,
    coachId: row.coach_id,
    programId: row.program_id,
    note: row.note,
    emailSentAt: row.email_sent_at ? new Date(row.email_sent_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    coachName: meta.rows[0]?.coach_name,
    programName: meta.rows[0]?.program_name,
  }
}

/**
 * Emails every admin. The email names the coach and program only; the note stays in the DB.
 * Never throws.
 */
export async function notifyAdminsOfProgramReport(
  report: Pick<ProgramReport, 'id' | 'coachName' | 'programName'>
): Promise<number> {
  try {
    const admins = await query(
      `SELECT email FROM users WHERE role = 'admin' AND email IS NOT NULL AND anonymised_at IS NULL`
    )
    const data = {
      coachName: report.coachName ?? 'A coach',
      programName: report.programName ?? 'a program',
    }
    let sent = 0
    for (const admin of admins.rows as { email: string }[]) {
      const result = await sendEmail({
        to: admin.email,
        subject: PROGRAM_REPORT_NOTICE_SUBJECT,
        html: buildProgramReportNoticeHTML(data),
        text: buildProgramReportNoticeText(data),
      })
      if (result.success) sent += 1
    }
    if (sent > 0) {
      await query(`UPDATE coach_program_reports SET email_sent_at = NOW() WHERE id = $1`, [report.id])
    } else {
      console.warn(`Program report ${report.id} saved, but no admin email could be sent.`)
    }
    return sent
  } catch (error) {
    console.error(`Program report email failed for ${report.id}:`, error)
    return 0
  }
}
