import {
  DEFAULT_SUNDAY_AGENDA,
  SUNDAY_ATTENDANCE,
  SUNDAY_CALL_HOUR_EAT,
  SUNDAY_LINK_VISIBLE_SATURDAY_HOUR_EAT,
  SUNDAY_REMINDER_HOUR_BEFORE_EAT,
  SUNDAY_REMINDER_SATURDAY_HOUR_EAT,
  type SundayAttendanceStatus,
  type SundayReminderStage,
} from '../config/coaching.js'
import { query } from '../config/db.js'
import { addDays, daysBetween, nairobiToday, parseDay } from './nairobiDate.js'
import { takesAPlace, type MemberStage } from './memberStage.js'

const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000

export interface SundayAgenda {
  week_went: string
  wins: string
  insights: string
  next_week: string
  questions: string
}

export interface SundaySettings {
  programId: string
  zoomLink: string | null
  agenda: SundayAgenda
  enabled: boolean
}

export interface SundayOccurrence {
  id: string
  programId: string
  callDate: string
  startsAt: string
  zoomLink: string | null
  agenda: SundayAgenda
  recordingUrl: string | null
  heldAt: string | null
  recapSentAt: string | null
}

export class SundayError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

/** Weekday in Nairobi: 0 = Sunday … 6 = Saturday (JS getUTCDay after offset). */
export function nairobiWeekday(now: Date = new Date()): number {
  return new Date(now.getTime() + NAIROBI_OFFSET_MS).getUTCDay()
}

export function nairobiHourMinute(now: Date = new Date()): { hour: number; minute: number } {
  const d = new Date(now.getTime() + NAIROBI_OFFSET_MS)
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes() }
}

/** Upcoming or current Sunday (YYYY-MM-DD) in Nairobi. If today is Sunday, returns today. */
export function upcomingSundayDate(today: string = nairobiToday()): string {
  const date = parseDay(today)
  if (!date) throw new Error(`Invalid date: ${today}`)
  const weekday = date.getUTCDay() // already a calendar day at UTC midnight
  const daysUntil = weekday === 0 ? 0 : 7 - weekday
  return addDays(today, daysUntil)
}

/** Previous completed Sunday before `today` (not including today if today is Sunday). */
export function previousSundayDate(today: string = nairobiToday()): string {
  const upcoming = upcomingSundayDate(today)
  if (upcoming === today) return addDays(today, -7)
  return addDays(upcoming, -7)
}

/** Instant for a Nairobi calendar day at a given hour:00 EAT. */
export function nairobiDateTime(day: string, hour: number, minute = 0): Date {
  const date = parseDay(day)
  if (!date) throw new Error(`Invalid date: ${day}`)
  return new Date(date.getTime() - NAIROBI_OFFSET_MS + (hour * 60 + minute) * 60_000)
}

export function normalizeAgenda(raw: unknown): SundayAgenda {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const pick = (key: keyof SundayAgenda, fallback: string) =>
    typeof obj[key] === 'string' ? (obj[key] as string).slice(0, 2000) : fallback
  return {
    week_went: pick('week_went', DEFAULT_SUNDAY_AGENDA.week_went),
    wins: pick('wins', DEFAULT_SUNDAY_AGENDA.wins),
    insights: pick('insights', DEFAULT_SUNDAY_AGENDA.insights),
    next_week: pick('next_week', DEFAULT_SUNDAY_AGENDA.next_week),
    questions: pick('questions', DEFAULT_SUNDAY_AGENDA.questions),
  }
}

export function normalizeZoomLink(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw !== 'string') throw new SundayError('Zoom link must be text', 400)
  const link = raw.trim()
  if (link.length > 2000) throw new SundayError('Zoom link is too long', 400)
  if (link && !/^https?:\/\//i.test(link)) throw new SundayError('Zoom link must start with http:// or https://', 400)
  return link || null
}

export function isAttendanceStatus(value: unknown): value is SundayAttendanceStatus {
  return typeof value === 'string' && (SUNDAY_ATTENDANCE as readonly string[]).includes(value)
}

/**
 * Which reminder stage is due right now for an occurrence that starts Sunday 20:00 EAT.
 * Saturday from 18:00 → saturday_eve; Sunday from 19:00 until call → hour_before.
 */
export function dueSundayReminderStage(callDate: string, now: Date = new Date()): SundayReminderStage | null {
  const today = nairobiToday(now)
  const { hour } = nairobiHourMinute(now)
  const saturday = addDays(callDate, -1)
  if (today === saturday && hour >= SUNDAY_REMINDER_SATURDAY_HOUR_EAT) return 'saturday_eve'
  if (today === callDate && hour >= SUNDAY_REMINDER_HOUR_BEFORE_EAT && hour < SUNDAY_CALL_HOUR_EAT) {
    return 'hour_before'
  }
  return null
}

/** Members see the Zoom link from Saturday noon EAT through the call. */
export function isSundayLinkVisible(callDate: string, now: Date = new Date()): boolean {
  const today = nairobiToday(now)
  const { hour } = nairobiHourMinute(now)
  const saturday = addDays(callDate, -1)
  if (today > callDate) return false
  if (today === callDate) return true
  if (today === saturday && hour >= SUNDAY_LINK_VISIBLE_SATURDAY_HOUR_EAT) return true
  return false
}

function mapSettings(row: {
  program_id: string
  zoom_link: string | null
  agenda: unknown
  enabled: boolean
}): SundaySettings {
  return {
    programId: row.program_id,
    zoomLink: row.zoom_link,
    agenda: normalizeAgenda(row.agenda),
    enabled: row.enabled,
  }
}

function mapOccurrence(row: {
  id: string
  program_id: string
  call_date: string | Date
  starts_at: Date | string
  zoom_link: string | null
  agenda: unknown
  recording_url: string | null
  held_at: Date | string | null
  recap_sent_at: Date | string | null
}): SundayOccurrence {
  const callDate =
    typeof row.call_date === 'string' ? row.call_date.slice(0, 10) : nairobiToday(new Date(row.call_date))
  return {
    id: row.id,
    programId: row.program_id,
    callDate,
    startsAt: new Date(row.starts_at).toISOString(),
    zoomLink: row.zoom_link,
    agenda: normalizeAgenda(row.agenda),
    recordingUrl: row.recording_url,
    heldAt: row.held_at ? new Date(row.held_at).toISOString() : null,
    recapSentAt: row.recap_sent_at ? new Date(row.recap_sent_at).toISOString() : null,
  }
}

export async function getSundaySettings(programId: string): Promise<SundaySettings> {
  const res = await query(
    `SELECT program_id, zoom_link, agenda, enabled FROM coach_sunday_settings WHERE program_id = $1`,
    [programId]
  )
  if (res.rows[0]) return mapSettings(res.rows[0])
  return {
    programId,
    zoomLink: null,
    agenda: normalizeAgenda(DEFAULT_SUNDAY_AGENDA),
    enabled: true,
  }
}

export async function upsertSundaySettings(
  programId: string,
  input: { zoomLink?: unknown; agenda?: unknown; enabled?: unknown }
): Promise<SundaySettings> {
  const current = await getSundaySettings(programId)
  const zoomLink = input.zoomLink !== undefined ? normalizeZoomLink(input.zoomLink) : current.zoomLink
  const agenda = input.agenda !== undefined ? normalizeAgenda(input.agenda) : current.agenda
  const enabled =
    input.enabled !== undefined
      ? typeof input.enabled === 'boolean'
        ? input.enabled
        : current.enabled
      : current.enabled

  await query(
    `INSERT INTO coach_sunday_settings (program_id, zoom_link, agenda, enabled, updated_at)
     VALUES ($1, $2, $3::jsonb, $4, NOW())
     ON CONFLICT (program_id) DO UPDATE SET
       zoom_link = EXCLUDED.zoom_link,
       agenda = EXCLUDED.agenda,
       enabled = EXCLUDED.enabled,
       updated_at = NOW()`,
    [programId, zoomLink, JSON.stringify(agenda), enabled]
  )
  return getSundaySettings(programId)
}

/** Create the next Sunday occurrence if settings have a zoom link and it does not exist yet. */
export async function ensureSundayOccurrence(
  programId: string,
  callDate: string = upcomingSundayDate()
): Promise<SundayOccurrence | null> {
  const settings = await getSundaySettings(programId)
  if (!settings.enabled || !settings.zoomLink) return null

  const startsAt = nairobiDateTime(callDate, SUNDAY_CALL_HOUR_EAT)
  const inserted = await query(
    `INSERT INTO coach_sunday_occurrences (program_id, call_date, starts_at, zoom_link, agenda)
     VALUES ($1, $2::date, $3, $4, $5::jsonb)
     ON CONFLICT (program_id, call_date) DO UPDATE SET
       zoom_link = COALESCE(coach_sunday_occurrences.zoom_link, EXCLUDED.zoom_link)
     RETURNING id, program_id, call_date, starts_at, zoom_link, agenda, recording_url, held_at, recap_sent_at`,
    [programId, callDate, startsAt.toISOString(), settings.zoomLink, JSON.stringify(settings.agenda)]
  )
  return mapOccurrence(inserted.rows[0])
}

export async function listSundayOccurrences(
  programId: string,
  opts: { limit?: number } = {}
): Promise<SundayOccurrence[]> {
  const limit = Math.min(Math.max(opts.limit ?? 8, 1), 40)
  await ensureSundayOccurrence(programId)
  const res = await query(
    `SELECT id, program_id, call_date, starts_at, zoom_link, agenda, recording_url, held_at, recap_sent_at
     FROM coach_sunday_occurrences
     WHERE program_id = $1
     ORDER BY call_date DESC
     LIMIT $2`,
    [programId, limit]
  )
  return res.rows.map(mapOccurrence)
}

export async function getSundayOccurrence(occurrenceId: string): Promise<SundayOccurrence | null> {
  const res = await query(
    `SELECT id, program_id, call_date, starts_at, zoom_link, agenda, recording_url, held_at, recap_sent_at
     FROM coach_sunday_occurrences WHERE id = $1`,
    [occurrenceId]
  )
  return res.rows[0] ? mapOccurrence(res.rows[0]) : null
}

export async function updateSundayOccurrence(
  occurrenceId: string,
  input: {
    recordingUrl?: unknown
    zoomLink?: unknown
    agenda?: unknown
    markHeld?: boolean
  }
): Promise<SundayOccurrence> {
  const current = await getSundayOccurrence(occurrenceId)
  if (!current) throw new SundayError('Sunday call not found', 404)

  const recordingUrl =
    input.recordingUrl !== undefined ? normalizeZoomLink(input.recordingUrl) : current.recordingUrl
  const zoomLink = input.zoomLink !== undefined ? normalizeZoomLink(input.zoomLink) : current.zoomLink
  const agenda = input.agenda !== undefined ? normalizeAgenda(input.agenda) : current.agenda
  const heldAt = input.markHeld ? new Date().toISOString() : current.heldAt

  const res = await query(
    `UPDATE coach_sunday_occurrences
     SET recording_url = $2, zoom_link = $3, agenda = $4::jsonb,
         held_at = COALESCE($5::timestamptz, held_at)
     WHERE id = $1
     RETURNING id, program_id, call_date, starts_at, zoom_link, agenda, recording_url, held_at, recap_sent_at`,
    [occurrenceId, recordingUrl, zoomLink, JSON.stringify(agenda), input.markHeld ? heldAt : null]
  )
  return mapOccurrence(res.rows[0])
}

export async function upsertSundayAttendance(
  occurrenceId: string,
  markedBy: string,
  entries: Array<{ participantId: string; status: SundayAttendanceStatus }>
): Promise<number> {
  let count = 0
  for (const entry of entries) {
    if (!isAttendanceStatus(entry.status)) throw new SundayError('Invalid attendance status', 400)
    await query(
      `INSERT INTO coach_sunday_attendance (occurrence_id, participant_id, status, marked_by, marked_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (occurrence_id, participant_id) DO UPDATE SET
         status = EXCLUDED.status,
         marked_by = EXCLUDED.marked_by,
         marked_at = NOW()`,
      [occurrenceId, entry.participantId, entry.status, markedBy]
    )
    count += 1
  }
  return count
}

export async function listSundayAttendance(
  occurrenceId: string
): Promise<Array<{ participantId: string; status: SundayAttendanceStatus; markedAt: string }>> {
  const res = await query(
    `SELECT participant_id, status, marked_at FROM coach_sunday_attendance WHERE occurrence_id = $1`,
    [occurrenceId]
  )
  return res.rows.map((r) => ({
    participantId: r.participant_id as string,
    status: r.status as SundayAttendanceStatus,
    markedAt: new Date(r.marked_at).toISOString(),
  }))
}

/** Claim a reminder send; returns false if already claimed. */
export async function claimSundayReminder(
  occurrenceId: string,
  channel: 'email' | 'group',
  stage: SundayReminderStage
): Promise<boolean> {
  const res = await query(
    `INSERT INTO coach_sunday_reminders (occurrence_id, channel, stage)
     VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING
     RETURNING occurrence_id`,
    [occurrenceId, channel, stage]
  )
  return res.rows.length > 0
}

export async function markRecapSent(occurrenceId: string): Promise<void> {
  await query(`UPDATE coach_sunday_occurrences SET recap_sent_at = NOW() WHERE id = $1`, [occurrenceId])
}

/**
 * Force quiet when a member missed the last two held Sundays and has no check-in
 * on or after the older of those Sundays.
 */
export function shouldSundayQuietBoost(input: {
  stage: MemberStage
  lastTwoHeld: Array<{ callDate: string; status: SundayAttendanceStatus | null }>
  lastCheckinAt: Date | null
}): boolean {
  if (!takesAPlace(input.stage) && input.stage !== 'active') return false
  if (input.lastTwoHeld.length < 2) return false
  const [newer, older] = input.lastTwoHeld
  const missed = (s: SundayAttendanceStatus | null) => s === 'missed' || s === null
  if (!missed(newer.status) || !missed(older.status)) return false
  if (!input.lastCheckinAt) return true
  const checkinDay = nairobiToday(input.lastCheckinAt)
  return checkinDay < older.callDate
}

/** Load quiet-boost keys `programId:userId` for members who should show as quiet. */
export async function loadSundayQuietBoostKeys(
  programIds: string[],
  today: string = nairobiToday()
): Promise<Set<string>> {
  const keys = new Set<string>()
  if (programIds.length === 0) return keys

  const occ = await query(
    `SELECT id, program_id, call_date::text AS call_date
     FROM coach_sunday_occurrences
     WHERE program_id = ANY($1::varchar[])
       AND held_at IS NOT NULL
       AND call_date < $2::date
     ORDER BY program_id, call_date DESC`,
    [programIds, today]
  )

  const byProgram = new Map<string, Array<{ id: string; callDate: string }>>()
  for (const row of occ.rows as { id: string; program_id: string; call_date: string }[]) {
    const list = byProgram.get(row.program_id) ?? []
    if (list.length >= 2) continue
    list.push({ id: row.id, callDate: row.call_date.slice(0, 10) })
    byProgram.set(row.program_id, list)
  }

  for (const [programId, held] of byProgram) {
    if (held.length < 2) continue
    const [newer, older] = held
    const att = await query(
      `SELECT occurrence_id, participant_id, status
       FROM coach_sunday_attendance
       WHERE occurrence_id = ANY($1::uuid[])`,
      [[newer.id, older.id]]
    )
    const statusBy = new Map<string, SundayAttendanceStatus>()
    for (const a of att.rows as { occurrence_id: string; participant_id: string; status: SundayAttendanceStatus }[]) {
      statusBy.set(`${a.occurrence_id}:${a.participant_id}`, a.status)
    }

    const members = await query(
      `SELECT pe.user_id, pe.status,
              (SELECT MAX(c.submitted_at) FROM program_checkins c
               WHERE c.user_id = pe.user_id AND c.program = pe.program) AS last_checkin
       FROM program_enrollments pe
       WHERE pe.program = $1 AND pe.status = 'active'`,
      [programId]
    )

    for (const m of members.rows as {
      user_id: string
      status: string
      last_checkin: Date | null
    }[]) {
      const newerStatus = statusBy.get(`${newer.id}:${m.user_id}`) ?? null
      const olderStatus = statusBy.get(`${older.id}:${m.user_id}`) ?? null
      if (
        shouldSundayQuietBoost({
          stage: 'active',
          lastTwoHeld: [
            { callDate: newer.callDate, status: newerStatus },
            { callDate: older.callDate, status: olderStatus },
          ],
          lastCheckinAt: m.last_checkin,
        })
      ) {
        keys.add(`${programId}:${m.user_id}`)
      }
    }
  }
  return keys
}

/** Programs with Sunday enabled and a zoom link (for the reminder job). */
export async function listEnabledSundayPrograms(): Promise<
  Array<{ programId: string; programName: string; programSlug: string; zoomLink: string }>
> {
  const res = await query(
    `SELECT s.program_id, s.zoom_link, p.name, p.slug
     FROM coach_sunday_settings s
     JOIN programs p ON p.id = s.program_id
     WHERE s.enabled = TRUE AND s.zoom_link IS NOT NULL AND length(trim(s.zoom_link)) > 0`
  )
  return res.rows.map((r) => ({
    programId: r.program_id as string,
    programName: r.name as string,
    programSlug: r.slug as string,
    zoomLink: r.zoom_link as string,
  }))
}

export async function listActiveMemberEmails(programId: string): Promise<Array<{ userId: string; email: string; name: string }>> {
  const res = await query(
    `SELECT u.id, u.email, u.name
     FROM program_enrollments pe
     JOIN users u ON u.id = pe.user_id
     WHERE pe.program = $1 AND pe.status = 'active'
       AND u.email IS NOT NULL AND u.anonymised_at IS NULL`,
    [programId]
  )
  return res.rows.map((r) => ({
    userId: r.id as string,
    email: r.email as string,
    name: (r.name as string) || 'there',
  }))
}

/** Exported for tests: days between two Sundays should be 7. */
export function sundaysApart(a: string, b: string): number {
  return Math.abs(daysBetween(a, b))
}
