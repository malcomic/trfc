import { query } from '../config/db.js'
import { REPLY_TARGET_HOURS, SUNDAY_CALL_HOUR_EAT } from '../config/coaching.js'
import { previousMonth } from './captainLadder.js'
import { KpiDashboardError, type KpiColour, type KpiKind, type KpiUnit } from './kpiDashboard.js'
import { computeStage } from './memberStage.js'
import { addDays, nairobiToday, parseDay } from './nairobiDate.js'
import {
  effectiveGraduationDate,
  loadBatches,
  type BatchInfo,
  type FreezeInfo,
} from './programBatches.js'
import { getPublishedContent } from './programCatalog.js'
import { halfwayWeek } from './progressCheckpoints.js'
import { nairobiDateTime } from './sundayCheckin.js'

export const COACH_KPI_START_MONTH = '2027-01'

export interface CoachKpiRow {
  key: string
  label: string
  kind: KpiKind
  unit: KpiUnit
  actual: number | null
  noData: boolean
  previousActual: number | null
  previousNoData: boolean
  floor: number | null
  realistic: number | null
  stretch: number | null
  colour: KpiColour | null
  held?: number
  started?: number
  used?: number
  limit?: number
}

export interface CoachKpiPlaceRow {
  coachId: string
  name: string
  used: number
  limit: number
}

export interface CoachKpiMonthView {
  month: string
  previousMonth: string | null
  headlines: CoachKpiRow[]
  stock: CoachKpiRow[]
  metrics: CoachKpiRow[]
  care: CoachKpiRow[]
  group: CoachKpiRow[]
  places: CoachKpiPlaceRow[]
  changes: import('./kpiPhase2.js').KpiChangeRow[]
  close?: import('./coachKpiPhase3.js').CoachKpiCloseInfo
}

export interface CoachKpiValue {
  actual: number | null
  noData: boolean
  held?: number
  started?: number
  used?: number
  limit?: number
}

interface MonthActuals {
  newPaidMembers: number
  checkinRate: CoachKpiValue
  halfway: CoachKpiValue
  finished: CoachKpiValue
  replyRate: CoachKpiValue
  sundayHeld: CoachKpiValue
  activeMembers: CoachKpiValue
  programSales: number
  commissions: number
  payoutShare: CoachKpiValue
}

interface CheckinRow {
  userId: string
  program: string
  submittedAt: Date
}

const HEADLINES: Array<{ key: keyof MonthActuals; label: string; unit: KpiUnit }> = [
  { key: 'newPaidMembers', label: 'New paid program members', unit: 'count' },
  { key: 'checkinRate', label: 'Check-in rate', unit: 'percent' },
  { key: 'halfway', label: 'Members who reached halfway', unit: 'count' },
  { key: 'finished', label: 'Members who finished', unit: 'count' },
  { key: 'replyRate', label: 'Reply rate within 6 hours', unit: 'percent' },
  { key: 'sundayHeld', label: 'Sunday check-ins held', unit: 'count' },
]

const STOCK: Array<{ key: keyof MonthActuals; label: string; unit: KpiUnit; kind: KpiKind }> = [
  { key: 'activeMembers', label: 'Active coached members', unit: 'count', kind: 'stock' },
  { key: 'programSales', label: 'Program sales', unit: 'kes', kind: 'flow' },
  { key: 'commissions', label: 'Coach commissions', unit: 'kes', kind: 'flow' },
  { key: 'payoutShare', label: 'Coach payout share', unit: 'percent', kind: 'flow' },
]

export function parseCoachKpiMonth(value: unknown): string {
  const month = String(value || '').trim()
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new KpiDashboardError('Month must be YYYY-MM', 400)
  }
  if (month < COACH_KPI_START_MONTH) {
    throw new KpiDashboardError('Coaches KPI counting starts in January 2027', 400)
  }
  return month
}

export function monthStart(month: string): string {
  return `${month}-01`
}

export function nextMonthStart(month: string): string {
  const [year, mon] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, mon, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`
}

function nairobiInstant(day: string): Date {
  return new Date(`${day}T00:00:00+03:00`)
}

export function monthWindow(month: string) {
  const start = nairobiInstant(monthStart(month))
  const end = nairobiInstant(nextMonthStart(month))
  return { start, end }
}

export function asOfForMonth(month: string, now = new Date()): Date {
  const { end } = monthWindow(month)
  return now < end ? now : new Date(end.getTime() - 1)
}

export function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export function noData(): CoachKpiValue {
  return { actual: null, noData: true }
}

export function value(actual: number, extra?: { held?: number; started?: number; used?: number; limit?: number }): CoachKpiValue {
  return { actual, noData: false, ...extra }
}

export function asValue(raw: number | CoachKpiValue): CoachKpiValue {
  return typeof raw === 'number' ? value(raw) : raw
}

function inRange(at: Date, start: Date, end: Date) {
  return at >= start && at < end
}

async function countValue(sql: string, params: unknown[]): Promise<number> {
  const result = await query(sql, params)
  return num(result.rows[0]?.n)
}

export async function loadAssignedPrograms(): Promise<Array<{ programId: string; coachId: string }>> {
  const result = await query(
    `SELECT a.program_id, a.coach_id
     FROM coach_program_assignments a
     JOIN coaches c ON c.user_id = a.coach_id
     WHERE c.status = 'active'
     ORDER BY a.program_id`
  )
  return result.rows.map((row) => ({
    programId: String(row.program_id),
    coachId: row.coach_id == null ? '' : String(row.coach_id),
  }))
}

async function loadAssignedProgramIds(): Promise<string[]> {
  return (await loadAssignedPrograms()).map((row) => row.programId)
}

async function loadTotalWeeks(programIds: string[]): Promise<Map<string, number>> {
  const weeks = new Map<string, number>()
  for (const programId of programIds) {
    const content = await getPublishedContent(programId)
    weeks.set(programId, content?.weeks?.length ?? 0)
  }
  return weeks
}

export function reachingCheckinAt(checkins: Date[], needed: number): Date | null {
  if (needed <= 0 || checkins.length < needed) return null
  return [...checkins].sort((a, b) => a.getTime() - b.getTime())[needed - 1] ?? null
}

export function completedReplies(
  messages: Array<{ fromMember: boolean; createdAt: Date }>
): Array<{ hours: number; repliedAt: Date }> {
  const sorted = [...messages].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  const replies: Array<{ hours: number; repliedAt: Date }> = []
  let waitingSince: Date | null = null
  for (const message of sorted) {
    if (message.fromMember) {
      if (!waitingSince) waitingSince = message.createdAt
    } else if (waitingSince) {
      replies.push({
        hours: (message.createdAt.getTime() - waitingSince.getTime()) / (60 * 60 * 1000),
        repliedAt: message.createdAt,
      })
      waitingSince = null
    }
  }
  return replies
}

export function sundaysInMonth(month: string): string[] {
  const days: string[] = []
  let day = monthStart(month)
  const end = nextMonthStart(month)
  while (day < end) {
    const parsed = parseDay(day)
    if (parsed && parsed.getUTCDay() === 0) days.push(day)
    day = addDays(day, 1)
  }
  return days
}

async function loadCheckins(programIds: string[], asOf: Date): Promise<CheckinRow[]> {
  if (programIds.length === 0) return []
  const result = await query(
    `SELECT user_id, program, submitted_at
     FROM program_checkins
     WHERE program = ANY($1::varchar[])
       AND submitted_at <= $2
     ORDER BY submitted_at`,
    [programIds, asOf]
  )
  return result.rows.map((row) => ({
    userId: String(row.user_id),
    program: String(row.program),
    submittedAt: new Date(row.submitted_at),
  }))
}

function groupCheckins(rows: CheckinRow[]) {
  const grouped = new Map<string, Date[]>()
  for (const row of rows) {
    const key = `${row.program}:${row.userId}`
    const list = grouped.get(key) ?? []
    list.push(row.submittedAt)
    grouped.set(key, list)
  }
  return grouped
}

export async function loadStillInMembers(programIds: string[], asOf: Date): Promise<Set<string>> {
  const stillIn = new Set<string>()
  if (programIds.length === 0) return stillIn
  const today = nairobiToday(asOf)
  const [enrollments, checkins, sessions] = await Promise.all([
    query(
      `SELECT pe.user_id, pe.program, pe.status, pe.enrolled_at, pe.batch_id,
              to_char(f.starts_on, 'YYYY-MM-DD') AS freeze_starts_on,
              to_char(f.ends_on, 'YYYY-MM-DD') AS freeze_ends_on
       FROM program_enrollments pe
       LEFT JOIN program_freezes f ON f.enrollment_id = pe.id
       WHERE pe.program = ANY($1::varchar[])
         AND pe.enrolled_at <= $2`,
      [programIds, asOf]
    ),
    query(
      `SELECT user_id, program, COUNT(*)::int AS cnt, MAX(submitted_at) AS last_at
       FROM program_checkins
       WHERE program = ANY($1::varchar[])
         AND submitted_at <= $2
       GROUP BY user_id, program`,
      [programIds, asOf]
    ),
    query(
      `SELECT user_id, program, MAX(completed_at) AS last_at
       FROM program_session_progress
       WHERE program = ANY($1::varchar[])
         AND completed_at IS NOT NULL
         AND completed_at <= $2
       GROUP BY user_id, program`,
      [programIds, asOf]
    ),
  ])

  const checkinBy = new Map<string, { cnt: number; last: Date | null }>()
  for (const row of checkins.rows) {
    checkinBy.set(`${row.program}:${row.user_id}`, {
      cnt: num(row.cnt),
      last: row.last_at ? new Date(row.last_at) : null,
    })
  }
  const sessionBy = new Map<string, Date | null>()
  for (const row of sessions.rows) {
    sessionBy.set(`${row.program}:${row.user_id}`, row.last_at ? new Date(row.last_at) : null)
  }

  const batchIds = [...new Set(enrollments.rows.map((row) => row.batch_id).filter(Boolean))] as string[]
  const batches = await loadBatches(batchIds)
  const totalWeeks = await loadTotalWeeks(programIds)

  for (const row of enrollments.rows) {
    const key = `${row.program}:${row.user_id}`
    const checkin = checkinBy.get(key)
    const sessionLast = sessionBy.get(key) ?? null
    const checkinLast = checkin?.last ?? null
    const lastActivityAt =
      checkinLast && sessionLast ? (checkinLast > sessionLast ? checkinLast : sessionLast) : checkinLast ?? sessionLast
    const weeks = totalWeeks.get(String(row.program)) ?? 0
    const graduated = weeks > 0 && (checkin?.cnt ?? 0) >= weeks
    const batch: BatchInfo | null = row.batch_id ? (batches.get(String(row.batch_id)) ?? null) : null
    const freeze: FreezeInfo | null = row.freeze_starts_on
      ? { startsOn: String(row.freeze_starts_on), endsOn: String(row.freeze_ends_on) }
      : null
    const stage = computeStage({
      enrollmentStatus: String(row.status),
      enrolledAt: new Date(row.enrolled_at),
      batchStartDate: batch?.startDate ?? null,
      graduationDate: batch ? effectiveGraduationDate(batch, freeze) : null,
      freeze,
      graduated,
      lastActivityAt,
      today,
    })
    if (stage.stage === 'registered' || stage.stage === 'active' || stage.stage === 'frozen') {
      stillIn.add(String(row.user_id))
    }
  }
  return stillIn
}

async function loadCheckinRate(programIds: string[], month: string, asOf: Date): Promise<CoachKpiValue> {
  const stillIn = await loadStillInMembers(programIds, asOf)
  if (stillIn.size === 0) return noData()
  const { start, end } = monthWindow(month)
  const result = await query(
    `SELECT DISTINCT user_id
     FROM program_checkins
     WHERE program = ANY($1::varchar[])
       AND submitted_at >= $2
       AND submitted_at < $3
       AND submitted_at <= $4`,
    [programIds, start, end, asOf]
  )
  const checkedIn = result.rows.filter((row) => stillIn.has(String(row.user_id))).length
  return value(Math.round((checkedIn / stillIn.size) * 1000) / 10)
}

async function loadReachedCount(
  programIds: string[],
  month: string,
  asOf: Date,
  neededFor: (totalWeeks: number) => number | null
): Promise<CoachKpiValue> {
  const grouped = groupCheckins(await loadCheckins(programIds, asOf))
  const totalWeeks = await loadTotalWeeks(programIds)
  const { start, end } = monthWindow(month)
  let count = 0
  for (const [key, times] of grouped) {
    const program = key.split(':')[0]
    const needed = neededFor(totalWeeks.get(program) ?? 0)
    if (needed == null) continue
    const reachedAt = reachingCheckinAt(times, needed)
    if (reachedAt && inRange(reachedAt, start, end)) count += 1
  }
  return value(count)
}

async function loadReplyRate(programIds: string[], month: string, asOf: Date): Promise<CoachKpiValue> {
  const result = await query(
    `SELECT m.conversation_id, (m.sender_id = c.participant_id) AS from_member, m.created_at, m.kind
     FROM coach_messages m
     JOIN coach_conversations c ON c.id = m.conversation_id
     WHERE c.program_id = ANY($1::varchar[])
       AND m.created_at <= $2
       AND (m.kind = 'message' OR m.sender_id = c.participant_id)
     ORDER BY m.conversation_id, m.created_at`,
    [programIds, asOf]
  )
  const byConversation = new Map<string, Array<{ fromMember: boolean; createdAt: Date }>>()
  for (const row of result.rows) {
    if (!row.from_member && row.kind && String(row.kind) !== 'message') continue
    const list = byConversation.get(String(row.conversation_id)) ?? []
    list.push({ fromMember: Boolean(row.from_member), createdAt: new Date(row.created_at) })
    byConversation.set(String(row.conversation_id), list)
  }
  const { start, end } = monthWindow(month)
  const replies = [...byConversation.values()]
    .flatMap((messages) => completedReplies(messages))
    .filter((reply) => inRange(reply.repliedAt, start, end))
  if (replies.length === 0) return noData()
  const within = replies.filter((reply) => reply.hours <= REPLY_TARGET_HOURS).length
  return value(Math.round((within / replies.length) * 1000) / 10)
}

async function loadSundayHeld(programIds: string[], month: string, asOf: Date): Promise<CoachKpiValue> {
  const settings = await query(
    `SELECT program_id, zoom_link, enabled
     FROM coach_sunday_settings
     WHERE program_id = ANY($1::varchar[])`,
    [programIds]
  )
  const enabled = new Map<string, { zoomLink: string | null; enabled: boolean }>()
  for (const programId of programIds) {
    enabled.set(programId, { zoomLink: null, enabled: true })
  }
  for (const row of settings.rows) {
    enabled.set(String(row.program_id), {
      zoomLink: row.zoom_link == null ? null : String(row.zoom_link),
      enabled: Boolean(row.enabled),
    })
  }
  const eligible = programIds.filter((programId) => {
    const row = enabled.get(programId)
    return Boolean(row?.enabled && row.zoomLink)
  })
  const sundays = sundaysInMonth(month)
  let started = 0
  let held = 0
  if (eligible.length > 0) {
    const occurrences = await query(
      `SELECT program_id, to_char(call_date, 'YYYY-MM-DD') AS call_date, held_at
       FROM coach_sunday_occurrences
       WHERE program_id = ANY($1::varchar[])
         AND call_date >= $2::date
         AND call_date < $3::date`,
      [eligible, monthStart(month), nextMonthStart(month)]
    )
    const heldBy = new Map<string, Date | null>()
    for (const row of occurrences.rows) {
      heldBy.set(`${row.program_id}:${row.call_date}`, row.held_at ? new Date(row.held_at) : null)
    }
    for (const programId of eligible) {
      for (const sunday of sundays) {
        const startsAt = nairobiDateTime(sunday, SUNDAY_CALL_HOUR_EAT)
        if (startsAt > asOf) continue
        started += 1
        const heldAt = heldBy.get(`${programId}:${sunday}`)
        if (heldAt && heldAt <= asOf) held += 1
      }
    }
  }
  return value(held, { held, started })
}

async function loadMonthActuals(month: string, now = new Date()): Promise<MonthActuals> {
  const start = monthStart(month)
  const asOf = asOfForMonth(month, now)
  const assigned = await loadAssignedProgramIds()
  const hasCoach = assigned.length > 0

  const [newPaidMembers, programSales, commissions] = await Promise.all([
    countValue(
      `SELECT COUNT(*)::int AS n FROM signups
       WHERE payment_status = 'paid' AND COALESCE(amount, 0) > 0
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::float AS n FROM signups
       WHERE payment_status = 'paid' AND COALESCE(amount, 0) > 0
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
    countValue(
      `SELECT COALESCE(SUM(amount), 0)::float AS n FROM coach_commissions
       WHERE status IN ('pending', 'approved', 'paid')
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')`,
      [start]
    ),
  ])

  const care = hasCoach
    ? {
        checkinRate: await loadCheckinRate(assigned, month, asOf),
        halfway: await loadReachedCount(assigned, month, asOf, (weeks) =>
          weeks >= 4 ? halfwayWeek(weeks) - 1 : null
        ),
        finished: await loadReachedCount(assigned, month, asOf, (weeks) => (weeks > 0 ? weeks : null)),
        replyRate: await loadReplyRate(assigned, month, asOf),
        sundayHeld: await loadSundayHeld(assigned, month, asOf),
        activeMembers: value((await loadStillInMembers(assigned, asOf)).size),
      }
    : {
        checkinRate: noData(),
        halfway: noData(),
        finished: noData(),
        replyRate: noData(),
        sundayHeld: noData(),
        activeMembers: noData(),
      }

  return {
    newPaidMembers,
    ...care,
    programSales,
    commissions,
    payoutShare: programSales <= 0 ? noData() : value(Math.round((commissions / programSales) * 1000) / 10),
  }
}

function buildRow(
  spec: { key: string; label: string; unit: KpiUnit; kind: KpiKind },
  current: MonthActuals,
  previous: MonthActuals | null
): CoachKpiRow {
  const currentValue = asValue(current[spec.key as keyof MonthActuals] as number | CoachKpiValue)
  const previousValue = previous
    ? asValue(previous[spec.key as keyof MonthActuals] as number | CoachKpiValue)
    : { actual: null, noData: false }
  const row: CoachKpiRow = {
    key: spec.key,
    label: spec.label,
    kind: spec.kind,
    unit: spec.unit,
    actual: currentValue.actual,
    noData: currentValue.noData,
    previousActual: previous ? previousValue.actual : null,
    previousNoData: previous ? previousValue.noData : false,
    floor: null,
    realistic: null,
    stretch: null,
    colour: null,
  }
  if (spec.key === 'sundayHeld') {
    row.held = currentValue.held ?? currentValue.actual ?? 0
    row.started = currentValue.started ?? 0
  }
  return row
}

export async function buildLiveCoachKpiMonth(monthInput: unknown, now = new Date()): Promise<CoachKpiMonthView> {
  const month = parseCoachKpiMonth(monthInput)
  const prev = previousMonth(month)
  const previousKey = prev >= COACH_KPI_START_MONTH ? prev : null
  const [current, previous] = await Promise.all([
    loadMonthActuals(month, now),
    previousKey ? loadMonthActuals(previousKey, now) : Promise.resolve(null),
  ])
  const view: CoachKpiMonthView = {
    month,
    previousMonth: previousKey,
    headlines: HEADLINES.map((spec) => buildRow({ ...spec, kind: 'flow' }, current, previous)),
    stock: STOCK.map((spec) => buildRow(spec, current, previous)),
    metrics: [],
    care: [],
    group: [],
    places: [],
    changes: [],
  }
  const { attachCoachKpiPhase2 } = await import('./coachKpiPhase2.js')
  return attachCoachKpiPhase2(view, now)
}

export async function getCoachKpiMonth(monthInput: unknown, now = new Date()): Promise<CoachKpiMonthView> {
  const month = parseCoachKpiMonth(monthInput)
  const { applyCoachPreviousSnapshot, attachCoachPhase3, loadClosedCoachSnapshot, readClosedCoachKpiMonth } = await import(
    './coachKpiPhase3.js'
  )
  const closed = await readClosedCoachKpiMonth(month, now)
  if (closed) return closed

  let view = await buildLiveCoachKpiMonth(month, now)
  const prev = previousMonth(month)
  if (prev >= COACH_KPI_START_MONTH) {
    const previousClose = await loadClosedCoachSnapshot(prev)
    if (previousClose?.snapshot?.view) {
      view = applyCoachPreviousSnapshot(view, previousClose.snapshot.view)
    }
  }
  return attachCoachPhase3(view, now)
}
