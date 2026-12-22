import { query } from '../config/db.js'
import { addDays, daysBetween, isValidDay, nairobiToday, secondSaturdayOnOrAfter } from './nairobiDate.js'

/** A scheduled monthly intake of a program. Weeks open one at a time on set dates. */
export interface BatchInfo {
  id: string
  programId: string
  name: string
  startDate: string
  enrolClosesOn: string
  graduationDate: string | null
  status: 'scheduled' | 'cancelled'
  /** Max paid joiners for this intake (finder Offer fill bar). */
  placesLimit: number
  /** Date each week opens, index 0 is week 1. */
  weekOpens: string[]
}

export interface BatchFill {
  batchId: string
  name: string
  startDate: string
  limit: number
  taken: number
  left: number
  percent: number
  full: boolean
}

export interface FreezeInfo {
  startsOn: string
  endsOn: string
}

export interface EnrollmentState {
  enrollmentId: string
  status: string
  enrolledAt: Date
  batch: BatchInfo | null
  freeze: FreezeInfo | null
}

// ---------- Pure date rules ----------

export function freezeLengthDays(freeze: FreezeInfo | null | undefined): number {
  return freeze ? Math.max(0, daysBetween(freeze.startsOn, freeze.endsOn)) : 0
}

/** A week that would open on or after the freeze began is pushed back by the length of the freeze. */
export function effectiveOpenDate(opensOn: string, freeze: FreezeInfo | null | undefined): string {
  if (!freeze || freeze.startsOn > opensOn) return opensOn
  return addDays(opensOn, freezeLengthDays(freeze))
}

export function effectiveWeekOpens(batch: BatchInfo, freeze: FreezeInfo | null | undefined): string[] {
  return batch.weekOpens.map((d) => effectiveOpenDate(d, freeze))
}

export function effectiveGraduationDate(batch: BatchInfo, freeze: FreezeInfo | null | undefined): string | null {
  if (!batch.graduationDate) return null
  return effectiveOpenDate(batch.graduationDate, freeze)
}

/** Number of weeks whose open date has arrived. */
export function dateOpenWeek(weekOpens: string[], today: string): number {
  let count = 0
  for (const day of weekOpens) {
    if (day <= today) count += 1
    else break
  }
  return count
}

/**
 * The highest week a member can use. Rolling members (no date week) follow check-ins only.
 * Batch members need the date to have passed and the previous check-in to be done.
 */
export function openWeekFor(currentWeek: number, dateWeek: number | null): number {
  if (dateWeek === null) return currentWeek
  return Math.min(currentWeek, dateWeek)
}

export function nextWeekOpensOn(weekOpens: string[], today: string): string | null {
  return weekOpens.find((d) => d > today) ?? null
}

export function defaultWeekDates(startDate: string, weeks: number): string[] {
  return Array.from({ length: weeks }, (_, i) => addDays(startDate, i * 7))
}

/** The community run on the second Saturday of a month, on or after the day the final week ends. */
export function defaultGraduationDate(startDate: string, weeks: number): string {
  return secondSaturdayOnOrAfter(addDays(startDate, weeks * 7))
}

export interface BatchInput {
  name?: unknown
  startDate?: unknown
  enrolClosesOn?: unknown
  graduationDate?: unknown
  weekOpens?: unknown
  placesLimit?: unknown
}

export interface CleanBatch {
  name: string
  startDate: string
  enrolClosesOn: string
  graduationDate: string
  weekOpens: string[]
  placesLimit: number
}

/** Parse a positive integer places limit; empty uses fallback. */
export function parsePlacesLimit(raw: unknown, fallback = 100): number | null {
  if (raw === undefined || raw === null || raw === '') return fallback
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return null
  return n
}

export type BatchValidation = { ok: true; value: CleanBatch } | { ok: false; error: string }

export function validateBatchInput(input: BatchInput, totalWeeks: number, today: string): BatchValidation {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name || name.length > 80) return { ok: false, error: 'Give the batch a name of up to 80 characters' }
  if (totalWeeks < 1) return { ok: false, error: 'This program has no published weeks yet' }
  if (!isValidDay(input.startDate)) return { ok: false, error: 'Enter a valid start date' }
  if (input.startDate < today) return { ok: false, error: 'The start date cannot be in the past' }
  if (!isValidDay(input.enrolClosesOn)) return { ok: false, error: 'Enter a valid enrolment close date' }
  if (input.enrolClosesOn > input.startDate) {
    return { ok: false, error: 'Enrolment must close on or before the start date' }
  }
  const startDate = input.startDate
  const weekOpens =
    input.weekOpens === undefined || input.weekOpens === null
      ? defaultWeekDates(startDate, totalWeeks)
      : input.weekOpens
  if (!Array.isArray(weekOpens) || weekOpens.length !== totalWeeks) {
    return { ok: false, error: `Give exactly ${totalWeeks} week open dates` }
  }
  for (let i = 0; i < weekOpens.length; i++) {
    if (!isValidDay(weekOpens[i])) return { ok: false, error: `Week ${i + 1} has an invalid open date` }
    if (i > 0 && weekOpens[i] <= weekOpens[i - 1]) {
      return { ok: false, error: 'Week open dates must be in order, each after the one before' }
    }
  }
  if (weekOpens[0] < startDate) return { ok: false, error: 'Week 1 cannot open before the start date' }
  const lastOpens = weekOpens[weekOpens.length - 1] as string
  let graduationDate: string
  if (input.graduationDate === undefined || input.graduationDate === null || input.graduationDate === '') {
    graduationDate = defaultGraduationDate(startDate, totalWeeks)
  } else if (isValidDay(input.graduationDate)) {
    graduationDate = input.graduationDate
  } else {
    return { ok: false, error: 'Enter a valid graduation date' }
  }
  if (graduationDate <= lastOpens) return { ok: false, error: 'Graduation must be after the last week opens' }
  const placesLimit = parsePlacesLimit(input.placesLimit, 100)
  if (placesLimit === null) return { ok: false, error: 'Places limit must be a whole number of at least 1' }
  return {
    ok: true,
    value: {
      name,
      startDate,
      enrolClosesOn: input.enrolClosesOn as string,
      graduationDate,
      weekOpens: weekOpens as string[],
      placesLimit,
    },
  }
}

// ---------- Database ----------

interface BatchRow {
  id: string
  program_id: string
  name: string
  start_date: string
  enrol_closes_on: string
  graduation_date: string | null
  status: 'scheduled' | 'cancelled'
  places_limit: number | string
}

const BATCH_COLUMNS = `b.id, b.program_id, b.name, b.status, b.places_limit,
  to_char(b.start_date, 'YYYY-MM-DD') AS start_date,
  to_char(b.enrol_closes_on, 'YYYY-MM-DD') AS enrol_closes_on,
  to_char(b.graduation_date, 'YYYY-MM-DD') AS graduation_date`

function mapBatch(row: BatchRow, weekOpens: string[]): BatchInfo {
  const placesLimit = Number(row.places_limit)
  return {
    id: row.id,
    programId: row.program_id,
    name: row.name,
    startDate: row.start_date,
    enrolClosesOn: row.enrol_closes_on,
    graduationDate: row.graduation_date,
    status: row.status,
    placesLimit: Number.isFinite(placesLimit) && placesLimit > 0 ? placesLimit : 100,
    weekOpens,
  }
}

/** Pure fill stats for the Offer bar and join checks. */
export function computeBatchFill(
  batch: Pick<BatchInfo, 'id' | 'name' | 'startDate' | 'placesLimit'>,
  taken: number
): BatchFill {
  const limit = Math.max(1, batch.placesLimit)
  const safeTaken = Math.max(0, Math.floor(taken))
  const percent = Math.min(100, Math.round((safeTaken / limit) * 100))
  const left = Math.max(0, limit - safeTaken)
  return {
    batchId: batch.id,
    name: batch.name,
    startDate: batch.startDate,
    limit,
    taken: safeTaken,
    left,
    percent,
    full: safeTaken >= limit,
  }
}

export async function countBatchPlacesTaken(batchId: string): Promise<number> {
  const result = await query(
    `SELECT COUNT(*)::int AS cnt
     FROM program_enrollments
     WHERE batch_id = $1 AND status = 'active'`,
    [batchId]
  )
  return Number(result.rows[0]?.cnt ?? 0)
}

export async function getBatchFill(batch: BatchInfo): Promise<BatchFill> {
  return computeBatchFill(batch, await countBatchPlacesTaken(batch.id))
}

/** Batches with their week dates, for the given ids. */
export async function loadBatches(batchIds: string[]): Promise<Map<string, BatchInfo>> {
  const map = new Map<string, BatchInfo>()
  if (batchIds.length === 0) return map
  const [batches, weeks] = await Promise.all([
    query(`SELECT ${BATCH_COLUMNS} FROM program_batches b WHERE b.id = ANY($1::uuid[])`, [batchIds]),
    query(
      `SELECT batch_id, to_char(opens_on, 'YYYY-MM-DD') AS opens_on
       FROM program_batch_weeks WHERE batch_id = ANY($1::uuid[]) ORDER BY batch_id, week`,
      [batchIds]
    ),
  ])
  const datesByBatch = new Map<string, string[]>()
  for (const w of weeks.rows as { batch_id: string; opens_on: string }[]) {
    const list = datesByBatch.get(w.batch_id) ?? []
    list.push(w.opens_on)
    datesByBatch.set(w.batch_id, list)
  }
  for (const row of batches.rows as BatchRow[]) {
    map.set(row.id, mapBatch(row, datesByBatch.get(row.id) ?? []))
  }
  return map
}

export async function listProgramBatches(programId: string): Promise<BatchInfo[]> {
  const result = await query(
    `SELECT ${BATCH_COLUMNS} FROM program_batches b WHERE b.program_id = $1 ORDER BY b.start_date`,
    [programId]
  )
  const ids = (result.rows as BatchRow[]).map((r) => r.id)
  const batches = await loadBatches(ids)
  return ids.map((id) => batches.get(id) as BatchInfo)
}

/** The member's batch and freeze for one program, or null if they are not enrolled. */
export async function loadEnrollmentState(userId: string, programId: string): Promise<EnrollmentState | null> {
  const result = await query(
    `SELECT e.id, e.status, e.enrolled_at, e.batch_id,
            to_char(f.starts_on, 'YYYY-MM-DD') AS freeze_starts_on,
            to_char(f.ends_on, 'YYYY-MM-DD') AS freeze_ends_on
     FROM program_enrollments e
     LEFT JOIN program_freezes f ON f.enrollment_id = e.id
     WHERE e.user_id = $1 AND e.program = $2`,
    [userId, programId]
  )
  const row = result.rows[0]
  if (!row) return null
  const batch = row.batch_id ? ((await loadBatches([row.batch_id])).get(row.batch_id) ?? null) : null
  return {
    enrollmentId: row.id,
    status: row.status,
    enrolledAt: new Date(row.enrolled_at),
    batch,
    freeze: row.freeze_starts_on ? { startsOn: row.freeze_starts_on, endsOn: row.freeze_ends_on } : null,
  }
}

export type JoinBatch =
  | { mode: 'rolling' }
  | { mode: 'batch'; batch: BatchInfo }
  | { mode: 'closed'; next: BatchInfo | null }

/**
 * Where a new member should land. Programs with no batches at all keep rolling enrolment.
 * Once a program has batches, the earliest batch still taking enrolments is used.
 */
export async function resolveJoinBatch(programId: string, today: string = nairobiToday()): Promise<JoinBatch> {
  const batches = (await listProgramBatches(programId)).filter((b) => b.status === 'scheduled')
  if (batches.length === 0) return { mode: 'rolling' }
  const open = batches.find((b) => b.enrolClosesOn >= today && b.startDate >= today)
  if (open) return { mode: 'batch', batch: open }
  const next = batches.find((b) => b.startDate > today) ?? null
  return { mode: 'closed', next }
}
