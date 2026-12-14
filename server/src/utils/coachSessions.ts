import {
  SESSION_ATTENDANCE,
  SESSION_DEFAULT_SEAT_LIMIT,
  SESSION_DESCRIPTION_MAX_LENGTH,
  SESSION_KINDS,
  SESSION_REPEAT_MAX_INSTANCES,
  SESSION_REPEATS,
  SESSION_TITLE_MAX_LENGTH,
  type SessionAttendanceStatus,
  type SessionKind,
  type SessionRepeat,
} from '../config/coaching.js'
import { query } from '../config/db.js'
import { randomUUID } from 'crypto'

export interface CoachSession {
  id: string
  coachId: string
  programId: string | null
  kind: SessionKind
  title: string
  description: string
  startsAt: string
  durationMinutes: number
  seatLimit: number | null
  repeat: SessionRepeat
  seriesId: string
  cancelledAt: string | null
}

export class SessionError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export function isSessionKind(value: unknown): value is SessionKind {
  return typeof value === 'string' && (SESSION_KINDS as readonly string[]).includes(value)
}

export function isSessionRepeat(value: unknown): value is SessionRepeat {
  return typeof value === 'string' && (SESSION_REPEATS as readonly string[]).includes(value)
}

export function isSessionAttendanceStatus(value: unknown): value is SessionAttendanceStatus {
  return typeof value === 'string' && (SESSION_ATTENDANCE as readonly string[]).includes(value)
}

function mapSession(row: {
  id: string
  coach_id: string
  program_id: string | null
  kind: SessionKind
  title: string
  description: string
  starts_at: Date | string
  duration_minutes: number
  seat_limit: number | null
  repeat: SessionRepeat
  series_id: string
  cancelled_at: Date | string | null
}): CoachSession {
  return {
    id: row.id,
    coachId: row.coach_id,
    programId: row.program_id,
    kind: row.kind,
    title: row.title,
    description: row.description || '',
    startsAt: new Date(row.starts_at).toISOString(),
    durationMinutes: Number(row.duration_minutes),
    seatLimit: row.seat_limit == null ? null : Number(row.seat_limit),
    repeat: row.repeat,
    seriesId: row.series_id,
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at).toISOString() : null,
  }
}

/** Expand a starting instant into up to SESSION_REPEAT_MAX_INSTANCES dates. */
export function expandSessionStarts(startsAt: Date, repeat: SessionRepeat): Date[] {
  const out: Date[] = [new Date(startsAt)]
  if (repeat === 'none') return out
  for (let i = 1; i < SESSION_REPEAT_MAX_INSTANCES; i++) {
    const next = new Date(startsAt)
    if (repeat === 'weekly') next.setUTCDate(next.getUTCDate() + 7 * i)
    else {
      next.setUTCMonth(next.getUTCMonth() + i)
    }
    out.push(next)
  }
  return out
}

export async function listCoachSessions(
  coachId: string,
  opts: { programId?: string; includeCancelled?: boolean; from?: Date } = {}
): Promise<CoachSession[]> {
  const from = opts.from ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const params: unknown[] = [coachId, from.toISOString()]
  let sql = `
    SELECT id, coach_id, program_id, kind, title, description, starts_at, duration_minutes,
           seat_limit, repeat, series_id, cancelled_at
    FROM coach_sessions
    WHERE coach_id = $1 AND starts_at >= $2`
  if (opts.programId) {
    params.push(opts.programId)
    sql += ` AND (program_id = $${params.length} OR program_id IS NULL)`
  }
  if (!opts.includeCancelled) sql += ` AND cancelled_at IS NULL`
  sql += ` ORDER BY starts_at ASC LIMIT 100`
  const res = await query(sql, params)
  return res.rows.map(mapSession)
}

export async function createCoachSessions(
  coachId: string,
  input: {
    programId?: string | null
    kind: unknown
    title: unknown
    description?: unknown
    startsAt: unknown
    durationMinutes?: unknown
    seatLimit?: unknown
    repeat?: unknown
  }
): Promise<CoachSession[]> {
  if (!isSessionKind(input.kind)) throw new SessionError('Pick a session type', 400)
  const repeat = input.repeat === undefined ? 'none' : input.repeat
  if (!isSessionRepeat(repeat)) throw new SessionError('Invalid repeat option', 400)
  if (typeof input.title !== 'string' || !input.title.trim()) throw new SessionError('Add a title', 400)
  const title = input.title.trim().slice(0, SESSION_TITLE_MAX_LENGTH)
  const description =
    typeof input.description === 'string' ? input.description.trim().slice(0, SESSION_DESCRIPTION_MAX_LENGTH) : ''
  const startsAt = new Date(String(input.startsAt))
  if (Number.isNaN(startsAt.getTime())) throw new SessionError('Start time is invalid', 400)
  const durationMinutes =
    input.durationMinutes === undefined || input.durationMinutes === null
      ? 60
      : Number(input.durationMinutes)
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 480) {
    throw new SessionError('Duration must be between 15 and 480 minutes', 400)
  }
  let seatLimit: number | null =
    input.seatLimit === undefined || input.seatLimit === null || input.seatLimit === ''
      ? SESSION_DEFAULT_SEAT_LIMIT
      : Number(input.seatLimit)
  if (seatLimit !== null && (!Number.isInteger(seatLimit) || seatLimit < 1 || seatLimit > 500)) {
    throw new SessionError('Seat limit must be between 1 and 500', 400)
  }
  const programId = input.programId || null
  const seriesId = randomUUID()
  const starts = expandSessionStarts(startsAt, repeat)
  const created: CoachSession[] = []
  for (const start of starts) {
    const res = await query(
      `INSERT INTO coach_sessions
         (coach_id, program_id, kind, title, description, starts_at, duration_minutes, seat_limit, repeat, series_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, coach_id, program_id, kind, title, description, starts_at, duration_minutes,
                 seat_limit, repeat, series_id, cancelled_at`,
      [
        coachId,
        programId,
        input.kind,
        title,
        description,
        start.toISOString(),
        durationMinutes,
        seatLimit,
        // Only the first row keeps the requested repeat; instances share series_id.
        start === starts[0] ? repeat : 'none',
        seriesId,
      ]
    )
    created.push(mapSession(res.rows[0]))
  }
  return created
}

export async function getCoachSession(sessionId: string, coachId: string): Promise<CoachSession | null> {
  const res = await query(
    `SELECT id, coach_id, program_id, kind, title, description, starts_at, duration_minutes,
            seat_limit, repeat, series_id, cancelled_at
     FROM coach_sessions WHERE id = $1 AND coach_id = $2`,
    [sessionId, coachId]
  )
  return res.rows[0] ? mapSession(res.rows[0]) : null
}

export async function cancelCoachSession(
  sessionId: string,
  coachId: string,
  scope: 'one' | 'series' = 'one'
): Promise<number> {
  const session = await getCoachSession(sessionId, coachId)
  if (!session) throw new SessionError('Session not found', 404)
  if (scope === 'series') {
    const res = await query(
      `UPDATE coach_sessions SET cancelled_at = NOW()
       WHERE coach_id = $1 AND series_id = $2 AND cancelled_at IS NULL AND starts_at >= $3
       RETURNING id`,
      [coachId, session.seriesId, session.startsAt]
    )
    return res.rows.length
  }
  await query(`UPDATE coach_sessions SET cancelled_at = NOW() WHERE id = $1 AND coach_id = $2`, [
    sessionId,
    coachId,
  ])
  return 1
}

export async function upsertSessionAttendance(
  sessionId: string,
  markedBy: string,
  entries: Array<{ participantId: string; status: SessionAttendanceStatus }>
): Promise<number> {
  let count = 0
  for (const entry of entries) {
    if (!isSessionAttendanceStatus(entry.status)) throw new SessionError('Invalid attendance status', 400)
    await query(
      `INSERT INTO coach_session_attendance (session_id, participant_id, status, marked_by, marked_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (session_id, participant_id) DO UPDATE SET
         status = EXCLUDED.status,
         marked_by = EXCLUDED.marked_by,
         marked_at = NOW()`,
      [sessionId, entry.participantId, entry.status, markedBy]
    )
    count += 1
  }
  return count
}

export async function listUpcomingSessionsForProgram(programId: string, coachId?: string): Promise<CoachSession[]> {
  const params: unknown[] = [programId, new Date().toISOString()]
  let sql = `
    SELECT id, coach_id, program_id, kind, title, description, starts_at, duration_minutes,
           seat_limit, repeat, series_id, cancelled_at
    FROM coach_sessions
    WHERE cancelled_at IS NULL AND starts_at >= $2
      AND (program_id = $1 OR program_id IS NULL)`
  if (coachId) {
    params.push(coachId)
    sql += ` AND coach_id = $${params.length}`
  }
  sql += ` ORDER BY starts_at ASC LIMIT 20`
  const res = await query(sql, params)
  return res.rows.map(mapSession)
}
