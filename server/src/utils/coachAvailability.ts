import { DEFAULT_AVAILABILITY_NOTE, DEFAULT_AVAILABILITY_SLOTS } from '../config/coaching.js'
import { query } from '../config/db.js'

export interface AvailabilitySlot {
  weekday: number
  startMinute: number
  endMinute: number
}

export interface CoachAvailability {
  coachId: string
  note: string
  timezone: string
  slots: AvailabilitySlot[]
}

export class AvailabilityError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export function normalizeSlots(raw: unknown): AvailabilitySlot[] {
  if (!Array.isArray(raw)) throw new AvailabilityError('Slots must be a list', 400)
  const slots: AvailabilitySlot[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') throw new AvailabilityError('Invalid slot', 400)
    const row = item as Record<string, unknown>
    const weekday = Number(row.weekday)
    const startMinute = Number(row.startMinute ?? row.start_minute)
    const endMinute = Number(row.endMinute ?? row.end_minute)
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      throw new AvailabilityError('Weekday must be 0 (Sunday) to 6 (Saturday)', 400)
    }
    if (!Number.isInteger(startMinute) || startMinute < 0 || startMinute >= 1440) {
      throw new AvailabilityError('Start time is invalid', 400)
    }
    if (!Number.isInteger(endMinute) || endMinute <= startMinute || endMinute > 1440) {
      throw new AvailabilityError('End time must be after the start', 400)
    }
    slots.push({ weekday, startMinute, endMinute })
  }
  slots.sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute)
  return slots
}

export function normalizeAvailabilityNote(raw: unknown): string {
  if (raw === undefined || raw === null) return DEFAULT_AVAILABILITY_NOTE
  if (typeof raw !== 'string') throw new AvailabilityError('Note must be text', 400)
  const note = raw.trim().slice(0, 500)
  return note || DEFAULT_AVAILABILITY_NOTE
}

async function seedDefaults(coachId: string): Promise<void> {
  await query(
    `INSERT INTO coach_availability (coach_id, note, timezone)
     VALUES ($1, $2, 'Africa/Nairobi')
     ON CONFLICT (coach_id) DO NOTHING`,
    [coachId, DEFAULT_AVAILABILITY_NOTE]
  )
  const existing = await query(`SELECT 1 FROM coach_availability_slots WHERE coach_id = $1 LIMIT 1`, [coachId])
  if (existing.rows.length > 0) return
  for (const slot of DEFAULT_AVAILABILITY_SLOTS) {
    await query(
      `INSERT INTO coach_availability_slots (coach_id, weekday, start_minute, end_minute)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING`,
      [coachId, slot.weekday, slot.startMinute, slot.endMinute]
    )
  }
}

export async function getCoachAvailability(coachId: string): Promise<CoachAvailability> {
  await seedDefaults(coachId)
  const [header, slots] = await Promise.all([
    query(`SELECT coach_id, note, timezone FROM coach_availability WHERE coach_id = $1`, [coachId]),
    query(
      `SELECT weekday, start_minute, end_minute FROM coach_availability_slots
       WHERE coach_id = $1 ORDER BY weekday, start_minute`,
      [coachId]
    ),
  ])
  const row = header.rows[0]
  return {
    coachId,
    note: (row?.note as string) || DEFAULT_AVAILABILITY_NOTE,
    timezone: (row?.timezone as string) || 'Africa/Nairobi',
    slots: slots.rows.map((s) => ({
      weekday: Number(s.weekday),
      startMinute: Number(s.start_minute),
      endMinute: Number(s.end_minute),
    })),
  }
}

export async function upsertCoachAvailability(
  coachId: string,
  input: { note?: unknown; slots?: unknown }
): Promise<CoachAvailability> {
  const current = await getCoachAvailability(coachId)
  const note = input.note !== undefined ? normalizeAvailabilityNote(input.note) : current.note
  const slots = input.slots !== undefined ? normalizeSlots(input.slots) : current.slots

  await query(
    `INSERT INTO coach_availability (coach_id, note, timezone, updated_at)
     VALUES ($1, $2, 'Africa/Nairobi', NOW())
     ON CONFLICT (coach_id) DO UPDATE SET note = EXCLUDED.note, updated_at = NOW()`,
    [coachId, note]
  )
  await query(`DELETE FROM coach_availability_slots WHERE coach_id = $1`, [coachId])
  for (const slot of slots) {
    await query(
      `INSERT INTO coach_availability_slots (coach_id, weekday, start_minute, end_minute)
       VALUES ($1, $2, $3, $4)`,
      [coachId, slot.weekday, slot.startMinute, slot.endMinute]
    )
  }
  return getCoachAvailability(coachId)
}

/** Availability for the coach assigned to a program (member-facing). */
export async function getAvailabilityForProgram(programId: string): Promise<CoachAvailability | null> {
  const res = await query(
    `SELECT coach_id FROM coach_program_assignments WHERE program_id = $1 LIMIT 1`,
    [programId]
  )
  if (!res.rows[0]) return null
  return getCoachAvailability(res.rows[0].coach_id as string)
}
