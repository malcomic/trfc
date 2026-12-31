import { query } from '../config/db.js'
import {
  COACH_MEMBER_LIMIT,
  COACH_WEEKLY_POSTS_TARGET,
  NOT_MESSAGED_DAYS,
  REPLY_TARGET_HOURS,
} from '../config/coaching.js'
import {
  asOfForMonth,
  asValue,
  loadAssignedPrograms,
  loadStillInMembers,
  monthStart,
  monthWindow,
  nextMonthStart,
  noData,
  num,
  parseCoachKpiMonth,
  sundaysInMonth,
  value,
  type CoachKpiMonthView,
  type CoachKpiPlaceRow,
  type CoachKpiRow,
  type CoachKpiValue,
} from './coachKpiDashboard.js'
import { KpiDashboardError, kpiColour, type KpiColour, type KpiKind, type KpiUnit } from './kpiDashboard.js'
import { loadKpiChanges, logKpiChange, type KpiSplitRow } from './kpiPhase2.js'
import { computeStage, takesAPlace } from './memberStage.js'
import { addDays, nairobiToday, parseDay } from './nairobiDate.js'
import {
  effectiveGraduationDate,
  loadBatches,
  type BatchInfo,
  type FreezeInfo,
} from './programBatches.js'
import { getPublishedContent } from './programCatalog.js'
import { type SundayAttendanceStatus } from '../config/coaching.js'
import { shouldSundayQuietBoost } from './sundayCheckin.js'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

const LOWER_BETTER = new Set(['quiet', 'dropped', 'waitingReplies', 'waitingOver6h', 'notMessaged', 'painOpen'])

const METRICS: Array<{ key: string; label: string; unit: KpiUnit; kind: KpiKind }> = [
  { key: 'quiet', label: 'Quiet members', unit: 'count', kind: 'stock' },
  { key: 'dropped', label: 'Dropped members', unit: 'count', kind: 'stock' },
  { key: 'sessionsCompleted', label: 'Training sessions completed', unit: 'count', kind: 'flow' },
  { key: 'weighinStart', label: 'Start weigh-ins', unit: 'count', kind: 'flow' },
  { key: 'weighinHalfway', label: 'Halfway weigh-ins', unit: 'count', kind: 'flow' },
  { key: 'weighinFinish', label: 'Finish weigh-ins', unit: 'count', kind: 'flow' },
]

const CARE: Array<{ key: string; label: string; unit: KpiUnit; kind: KpiKind }> = [
  { key: 'waitingReplies', label: 'Members still waiting for a reply', unit: 'count', kind: 'stock' },
  { key: 'waitingOver6h', label: 'Members waiting more than 6 hours', unit: 'count', kind: 'stock' },
  { key: 'feedbackSent', label: 'Coach feedback sent', unit: 'count', kind: 'flow' },
  { key: 'feedbackShare', label: 'Members who got feedback', unit: 'percent', kind: 'flow' },
  { key: 'painOpened', label: 'Pain flags opened', unit: 'count', kind: 'flow' },
  { key: 'painHandled', label: 'Pain flags handled', unit: 'count', kind: 'flow' },
  { key: 'painOpen', label: 'Pain flags still open', unit: 'count', kind: 'stock' },
  { key: 'notMessaged', label: 'Members not messaged lately', unit: 'count', kind: 'stock' },
]

const GROUP: Array<{ key: string; label: string; unit: KpiUnit; kind: KpiKind }> = [
  { key: 'sundayAttendance', label: 'Sunday attendance', unit: 'percent', kind: 'flow' },
  { key: 'groupPosts', label: 'Group posts', unit: 'count', kind: 'flow' },
  { key: 'weeks3Posts', label: 'Weeks that reached 3 posts', unit: 'count', kind: 'flow' },
  { key: 'sessionsQa', label: 'Q&A sessions held', unit: 'count', kind: 'flow' },
  { key: 'sessionsGraduation', label: 'Graduation sessions held', unit: 'count', kind: 'flow' },
  { key: 'sessionsSaturday', label: 'Saturday sessions held', unit: 'count', kind: 'flow' },
  { key: 'sessionAttendance', label: 'Session attendance', unit: 'percent', kind: 'flow' },
  { key: 'placesUsed', label: 'Places used', unit: 'count', kind: 'stock' },
]

const PHASE1_KEYS = [
  'newPaidMembers',
  'checkinRate',
  'halfway',
  'finished',
  'replyRate',
  'sundayHeld',
  'activeMembers',
  'programSales',
  'commissions',
  'payoutShare',
]

export interface CoachKpiSplitView {
  month: string
  metric: string
  coaches: KpiSplitRow[]
  programs: KpiSplitRow[]
}

interface RosterFact {
  userId: string
  programId: string
  enrolledAt: Date
  stage: ReturnType<typeof computeStage>['stage']
  quiet: boolean
  lastCoachMessageAt: Date | null
}

interface MonthFacts {
  quiet: CoachKpiValue
  dropped: CoachKpiValue
  sessionsCompleted: number
  weighinStart: number
  weighinHalfway: number
  weighinFinish: number
  waitingReplies: CoachKpiValue
  waitingOver6h: CoachKpiValue
  feedbackSent: number
  feedbackShare: CoachKpiValue
  painOpened: number
  painHandled: number
  painOpen: CoachKpiValue
  notMessaged: CoachKpiValue
  sundayAttendance: CoachKpiValue
  groupPosts: number
  weeks3Posts: CoachKpiValue
  sessionsQa: number
  sessionsGraduation: number
  sessionsSaturday: number
  sessionAttendance: CoachKpiValue
  placesUsed: CoachKpiValue
  places: CoachKpiPlaceRow[]
}

export function coachTargetKey(metric: string): string {
  return `coach_${metric.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`
}

export function coachKpiColour(
  actual: number | null,
  floor: number | null,
  realistic: number | null,
  lowerBetter: boolean
): KpiColour | null {
  if (actual == null || floor == null || realistic == null) return null
  if (!lowerBetter) return kpiColour(actual, floor, realistic)
  if (actual > floor) return 'red'
  if (actual > realistic) return 'yellow'
  return 'green'
}

export function mondaysInMonth(month: string): string[] {
  const days: string[] = []
  let day = monthStart(month)
  const end = nextMonthStart(month)
  while (day < end) {
    const parsed = parseDay(day)
    if (parsed && parsed.getUTCDay() === 1) days.push(day)
    day = addDays(day, 1)
  }
  return days
}

function emptyFacts(): MonthFacts {
  return {
    quiet: noData(),
    dropped: noData(),
    sessionsCompleted: 0,
    weighinStart: 0,
    weighinHalfway: 0,
    weighinFinish: 0,
    waitingReplies: noData(),
    waitingOver6h: noData(),
    feedbackSent: 0,
    feedbackShare: noData(),
    painOpened: 0,
    painHandled: 0,
    painOpen: noData(),
    notMessaged: noData(),
    sundayAttendance: noData(),
    groupPosts: 0,
    weeks3Posts: noData(),
    sessionsQa: 0,
    sessionsGraduation: 0,
    sessionsSaturday: 0,
    sessionAttendance: noData(),
    placesUsed: noData(),
    places: [],
  }
}

async function loadTotalWeeks(programIds: string[]): Promise<Map<string, number>> {
  const weeks = new Map<string, number>()
  for (const programId of programIds) {
    const content = await getPublishedContent(programId)
    weeks.set(programId, content?.weeks?.length ?? 0)
  }
  return weeks
}

async function loadQuietBoostKeys(programIds: string[], asOf: Date, activeKeys: Set<string>): Promise<Set<string>> {
  const keys = new Set<string>()
  if (programIds.length === 0) return keys
  const today = nairobiToday(asOf)
  const occ = await query(
    `SELECT id, program_id, to_char(call_date, 'YYYY-MM-DD') AS call_date
     FROM coach_sunday_occurrences
     WHERE program_id = ANY($1::varchar[])
       AND held_at IS NOT NULL
       AND held_at <= $2
       AND call_date < $3::date
     ORDER BY program_id, call_date DESC`,
    [programIds, asOf, today]
  )
  const byProgram = new Map<string, Array<{ id: string; callDate: string }>>()
  for (const row of occ.rows) {
    if (!row.id) continue
    const list = byProgram.get(String(row.program_id)) ?? []
    if (list.length >= 2) continue
    list.push({ id: String(row.id), callDate: String(row.call_date).slice(0, 10) })
    byProgram.set(String(row.program_id), list)
  }
  for (const [programId, held] of byProgram) {
    if (held.length < 2) continue
    const [newer, older] = held
    const att = await query(
      `SELECT occurrence_id, participant_id, status
       FROM coach_sunday_attendance
       WHERE occurrence_id = ANY($1::uuid[])
         AND marked_at <= $2`,
      [[newer.id, older.id], asOf]
    )
    const statusBy = new Map<string, SundayAttendanceStatus>()
    for (const row of att.rows) {
      statusBy.set(`${row.occurrence_id}:${row.participant_id}`, row.status as SundayAttendanceStatus)
    }
    const checkins = await query(
      `SELECT user_id, MAX(submitted_at) AS last_checkin
       FROM program_checkins
       WHERE program = $1 AND submitted_at <= $2
       GROUP BY user_id`,
      [programId, asOf]
    )
    const lastBy = new Map<string, Date | null>()
    for (const row of checkins.rows) {
      lastBy.set(String(row.user_id), row.last_checkin ? new Date(row.last_checkin) : null)
    }
    for (const key of activeKeys) {
      if (!key.startsWith(`${programId}:`)) continue
      const userId = key.slice(programId.length + 1)
      if (
        shouldSundayQuietBoost({
          stage: 'active',
          lastTwoHeld: [
            { callDate: newer.callDate, status: statusBy.get(`${newer.id}:${userId}`) ?? null },
            { callDate: older.callDate, status: statusBy.get(`${older.id}:${userId}`) ?? null },
          ],
          lastCheckinAt: lastBy.get(userId) ?? null,
        })
      ) {
        keys.add(key)
      }
    }
  }
  return keys
}

async function loadRosterFacts(programIds: string[], asOf: Date): Promise<RosterFact[]> {
  if (programIds.length === 0) return []
  const today = nairobiToday(asOf)
  const [enrollments, checkins, sessions, messages] = await Promise.all([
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
    query(
      `SELECT c.program_id, c.participant_id,
              MAX(m.created_at) FILTER (WHERE m.sender_id <> c.participant_id AND m.kind = 'message') AS coach_at
       FROM coach_conversations c
       JOIN coach_messages m ON m.conversation_id = c.id
       WHERE c.program_id = ANY($1::varchar[])
         AND m.created_at <= $2
       GROUP BY c.program_id, c.participant_id`,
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
  const coachAt = new Map<string, Date | null>()
  for (const row of messages.rows) {
    coachAt.set(`${row.program_id}:${row.participant_id}`, row.coach_at ? new Date(row.coach_at) : null)
  }

  const batchIds = [...new Set(enrollments.rows.map((row) => row.batch_id).filter(Boolean))] as string[]
  const batches = await loadBatches(batchIds)
  const totalWeeks = await loadTotalWeeks(programIds)
  const facts: RosterFact[] = []
  const activeKeys = new Set<string>()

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
    if (stage.stage === 'active') activeKeys.add(key)
    facts.push({
      userId: String(row.user_id),
      programId: String(row.program),
      enrolledAt: new Date(row.enrolled_at),
      stage: stage.stage,
      quiet: stage.quiet,
      lastCoachMessageAt: coachAt.get(key) ?? null,
    })
  }

  const boost = await loadQuietBoostKeys(programIds, asOf, activeKeys)
  return facts.map((fact) => ({
    ...fact,
    quiet: fact.stage === 'active' && (fact.quiet || boost.has(`${fact.programId}:${fact.userId}`)),
  }))
}

async function loadWaiting(programIds: string[], asOf: Date) {
  const result = await query(
    `SELECT m.conversation_id, c.program_id, c.participant_id,
            (m.sender_id = c.participant_id) AS from_member, m.created_at, m.kind
     FROM coach_messages m
     JOIN coach_conversations c ON c.id = m.conversation_id
     WHERE c.program_id = ANY($1::varchar[])
       AND m.created_at <= $2
       AND (m.kind = 'message' OR m.sender_id = c.participant_id)
     ORDER BY m.conversation_id, m.created_at`,
    [programIds, asOf]
  )
  const waiting: Array<{ programId: string; userId: string; waitingSince: Date }> = []
  let currentId = ''
  let programId = ''
  let userId = ''
  let waitingSince: Date | null = null
  const flush = () => {
    if (currentId && waitingSince) waiting.push({ programId, userId, waitingSince })
  }
  for (const row of result.rows) {
    if (!row.from_member && row.kind && String(row.kind) !== 'message') continue
    const id = String(row.conversation_id)
    if (id !== currentId) {
      flush()
      currentId = id
      programId = String(row.program_id)
      userId = String(row.participant_id)
      waitingSince = null
    }
    if (row.from_member) {
      if (!waitingSince) waitingSince = new Date(row.created_at)
    } else if (waitingSince) {
      waitingSince = null
    }
  }
  flush()
  return waiting
}

async function countValue(sql: string, params: unknown[]): Promise<number> {
  const result = await query(sql, params)
  return num(result.rows[0]?.n)
}

async function loadCoachNames(coachIds: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  if (coachIds.length === 0) return names
  const result = await query(`SELECT id, name FROM users WHERE id = ANY($1::uuid[])`, [coachIds])
  for (const row of result.rows) names.set(String(row.id), String(row.name || 'Coach'))
  return names
}

async function loadProgramNames(programIds: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  if (programIds.length === 0) return names
  const result = await query(`SELECT id, name FROM programs WHERE id = ANY($1::varchar[])`, [programIds])
  for (const row of result.rows) names.set(String(row.id), String(row.name || row.id))
  return names
}

async function loadPhase2Facts(month: string, now: Date): Promise<MonthFacts> {
  const assigned = await loadAssignedPrograms()
  const programIds = assigned.map((row) => row.programId)
  if (programIds.length === 0) return emptyFacts()

  const asOf = asOfForMonth(month, now)
  const { start, end } = monthWindow(month)
  const coachByProgram = new Map(assigned.map((row) => [row.programId, row.coachId]))
  const coachIds = [...new Set(assigned.map((row) => row.coachId).filter(Boolean))]
  const roster = await loadRosterFacts(programIds, asOf)
  const stillIn = await loadStillInMembers(programIds, asOf)
  const waiting = await loadWaiting(programIds, asOf)

  const [
    sessionsCompleted,
    weighins,
    feedback,
    pain,
    posts,
    sundayMarks,
    sessions,
    sessionMarks,
  ] = await Promise.all([
    countValue(
      `SELECT COUNT(*)::int AS n FROM program_session_progress
       WHERE program = ANY($1::varchar[])
         AND completed_at IS NOT NULL
         AND completed_at >= $2 AND completed_at < $3 AND completed_at <= $4`,
      [programIds, start, end, asOf]
    ),
    query(
      `SELECT checkpoint, COUNT(*)::int AS n
       FROM member_progress_entries
       WHERE program_id = ANY($1::varchar[])
         AND checkpoint IN ('start', 'halfway', 'finish')
         AND taken_on >= $2::date AND taken_on < $3::date
         AND created_at <= $4
       GROUP BY checkpoint`,
      [programIds, monthStart(month), nextMonthStart(month), asOf]
    ),
    query(
      `SELECT participant_id, COUNT(*)::int AS n
       FROM coach_feedback
       WHERE program_id = ANY($1::varchar[])
         AND created_at >= $2 AND created_at < $3 AND created_at <= $4
       GROUP BY participant_id`,
      [programIds, start, end, asOf]
    ),
    query(
      `SELECT created_at, handled_at
       FROM coach_pain_flags
       WHERE program_id = ANY($1::varchar[])
         AND created_at <= $2`,
      [programIds, asOf]
    ),
    query(
      `SELECT m.sender_id, m.created_at, g.program_id
       FROM coach_group_messages m
       JOIN coach_groups g ON g.id = m.group_id
       WHERE g.program_id = ANY($1::varchar[])
         AND m.removed_at IS NULL
         AND m.created_at <= $2`,
      [programIds, asOf]
    ),
    query(
      `SELECT o.program_id, a.status
       FROM coach_sunday_occurrences o
       JOIN coach_sunday_attendance a ON a.occurrence_id = o.id
       WHERE o.program_id = ANY($1::varchar[])
         AND o.held_at IS NOT NULL
         AND o.held_at <= $2
         AND o.call_date >= $3::date
         AND o.call_date < $4::date
         AND a.marked_at <= $2`,
      [programIds, asOf, monthStart(month), nextMonthStart(month)]
    ),
    query(
      `SELECT id, kind, starts_at, cancelled_at
       FROM coach_sessions
       WHERE program_id = ANY($1::varchar[])
         AND starts_at >= $2 AND starts_at < $3 AND starts_at <= $4`,
      [programIds, start, end, asOf]
    ),
    query(
      `SELECT a.session_id, a.status
       FROM coach_session_attendance a
       JOIN coach_sessions s ON s.id = a.session_id
       WHERE s.program_id = ANY($1::varchar[])
         AND s.starts_at >= $2 AND s.starts_at < $3 AND s.starts_at <= $4
         AND s.cancelled_at IS NULL
         AND a.marked_at <= $5`,
      [programIds, start, end, asOf, asOf]
    ),
  ])

  const weighinCount = { start: 0, halfway: 0, finish: 0 }
  for (const row of weighins.rows) {
    const key = String(row.checkpoint) as keyof typeof weighinCount
    if (key in weighinCount) weighinCount[key] = num(row.n)
  }

  let feedbackSent = 0
  const feedbackMembers = new Set<string>()
  for (const row of feedback.rows) {
    feedbackSent += num(row.n)
    if (stillIn.has(String(row.participant_id))) feedbackMembers.add(String(row.participant_id))
  }

  let painOpened = 0
  let painHandled = 0
  let painOpen = 0
  for (const row of pain.rows) {
    const created = new Date(row.created_at)
    const handled = row.handled_at ? new Date(row.handled_at) : null
    if (created >= start && created < end) painOpened += 1
    if (handled && handled >= start && handled < end && handled <= asOf) painHandled += 1
    if (created <= asOf && (!handled || handled > asOf)) painOpen += 1
  }

  const monthPosts = posts.rows.filter((row) => {
    const at = new Date(row.created_at)
    const coachId = coachByProgram.get(String(row.program_id))
    return Boolean(coachId) && String(row.sender_id) === coachId && at >= start && at < end
  })
  const mondays = mondaysInMonth(month)
  let weeksMet = 0
  const weeksTotal = coachIds.length * mondays.length
  for (const coachId of coachIds) {
    for (const monday of mondays) {
      const weekStart = new Date(`${monday}T00:00:00+03:00`)
      const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS)
      const count = posts.rows.filter((row) => {
        const at = new Date(row.created_at)
        return (
          String(row.sender_id) === coachId &&
          coachByProgram.get(String(row.program_id)) === coachId &&
          at >= weekStart &&
          at < weekEnd &&
          at <= asOf
        )
      }).length
      if (count >= COACH_WEEKLY_POSTS_TARGET) weeksMet += 1
    }
  }

  const sundayMarked = sundayMarks.rows.length
  const sundayAttended = sundayMarks.rows.filter(
    (row) => row.status === 'joined_live' || row.status === 'watched_recording'
  ).length

  const heldSessions = sessions.rows.filter((row) => !row.cancelled_at)
  const heldIds = new Set(heldSessions.map((row) => String(row.id)))
  const marked = sessionMarks.rows.filter((row) => heldIds.has(String(row.session_id)))
  const attended = marked.filter((row) => row.status === 'attended').length

  const names = await loadCoachNames(coachIds)
  const places: CoachKpiPlaceRow[] = coachIds.map((coachId) => {
    const programs = new Set(assigned.filter((row) => row.coachId === coachId).map((row) => row.programId))
    const used = roster.filter((fact) => programs.has(fact.programId) && takesAPlace(fact.stage)).length
    return { coachId, name: names.get(coachId) ?? 'Coach', used, limit: COACH_MEMBER_LIMIT }
  })
  const placesUsed = places.reduce((sum, row) => sum + row.used, 0)
  const placesLimit = places.length * COACH_MEMBER_LIMIT

  const overdue = waiting.filter((row) => asOf.getTime() - row.waitingSince.getTime() > REPLY_TARGET_HOURS * HOUR_MS)
  const notMessaged = roster.filter((fact) => {
    if (fact.stage !== 'active') return false
    const since = fact.lastCoachMessageAt ?? fact.enrolledAt
    return Math.floor((asOf.getTime() - since.getTime()) / DAY_MS) >= NOT_MESSAGED_DAYS
  })

  return {
    quiet: value(roster.filter((fact) => fact.quiet).length),
    dropped: value(roster.filter((fact) => fact.stage === 'dropped').length),
    sessionsCompleted,
    weighinStart: weighinCount.start,
    weighinHalfway: weighinCount.halfway,
    weighinFinish: weighinCount.finish,
    waitingReplies: value(waiting.length),
    waitingOver6h: value(overdue.length),
    feedbackSent,
    feedbackShare:
      stillIn.size === 0 ? noData() : value(Math.round((feedbackMembers.size / stillIn.size) * 1000) / 10),
    painOpened,
    painHandled,
    painOpen: value(painOpen),
    notMessaged: value(notMessaged.length),
    sundayAttendance:
      sundayMarked === 0 ? noData() : value(Math.round((sundayAttended / sundayMarked) * 1000) / 10),
    groupPosts: monthPosts.length,
    weeks3Posts: weeksTotal === 0 ? noData() : value(weeksMet, { held: weeksMet, started: weeksTotal }),
    sessionsQa: heldSessions.filter((row) => row.kind === 'qa').length,
    sessionsGraduation: heldSessions.filter((row) => row.kind === 'graduation').length,
    sessionsSaturday: heldSessions.filter((row) => row.kind === 'saturday_run').length,
    sessionAttendance: marked.length === 0 ? noData() : value(Math.round((attended / marked.length) * 1000) / 10),
    placesUsed: places.length === 0 ? noData() : value(placesUsed, { used: placesUsed, limit: placesLimit }),
    places,
  }
}

async function loadTargets(month: string) {
  const result = await query(`SELECT metric_key, floor, realistic, stretch FROM kpi_targets WHERE month = $1`, [month])
  return new Map(
    result.rows.map((row) => [
      String(row.metric_key),
      {
        floor: row.floor == null ? null : Number(row.floor),
        realistic: row.realistic == null ? null : Number(row.realistic),
        stretch: row.stretch == null ? null : Number(row.stretch),
      },
    ])
  )
}

function factValue(facts: MonthFacts, key: string): CoachKpiValue {
  return asValue(facts[key as keyof MonthFacts] as number | CoachKpiValue)
}

function applyTargets(
  row: CoachKpiRow,
  current: CoachKpiValue,
  previous: CoachKpiValue | null,
  targets: Map<string, { floor: number | null; realistic: number | null; stretch: number | null }>
): CoachKpiRow {
  const target = targets.get(coachTargetKey(row.key)) ?? { floor: null, realistic: null, stretch: null }
  const next: CoachKpiRow = {
    ...row,
    actual: current.actual,
    noData: current.noData,
    previousActual: previous ? previous.actual : row.previousActual,
    previousNoData: previous ? previous.noData : row.previousNoData,
    floor: target.floor,
    realistic: target.realistic,
    stretch: target.stretch,
    colour: current.noData ? null : coachKpiColour(current.actual, target.floor, target.realistic, LOWER_BETTER.has(row.key)),
  }
  if (current.held != null) next.held = current.held
  if (current.started != null) next.started = current.started
  if (current.used != null) next.used = current.used
  if (current.limit != null) next.limit = current.limit
  return next
}

function buildPhase2Row(
  spec: { key: string; label: string; unit: KpiUnit; kind: KpiKind },
  current: MonthFacts,
  previous: MonthFacts | null,
  previousMonthKey: string | null,
  targets: Map<string, { floor: number | null; realistic: number | null; stretch: number | null }>
): CoachKpiRow {
  const currentValue = factValue(current, spec.key)
  const previousValue = previous ? factValue(previous, spec.key) : null
  return applyTargets(
    {
      key: spec.key,
      label: spec.label,
      kind: spec.kind,
      unit: spec.unit,
      actual: currentValue.actual,
      noData: currentValue.noData,
      previousActual: previousMonthKey && previousValue ? previousValue.actual : null,
      previousNoData: previousMonthKey && previousValue ? previousValue.noData : false,
      floor: null,
      realistic: null,
      stretch: null,
      colour: null,
    },
    currentValue,
    previousValue,
    targets
  )
}

export async function attachCoachKpiPhase2(view: CoachKpiMonthView, now = new Date()): Promise<CoachKpiMonthView> {
  const previousKey = view.previousMonth
  const [current, previous, targets, changes] = await Promise.all([
    loadPhase2Facts(view.month, now),
    previousKey ? loadPhase2Facts(previousKey, now) : Promise.resolve(null),
    loadTargets(view.month),
    loadKpiChanges(view.month, 'coaches'),
  ])
  const decorate = (row: CoachKpiRow) =>
    applyTargets(row, { actual: row.actual, noData: row.noData, held: row.held, started: row.started }, null, targets)
  return {
    ...view,
    headlines: view.headlines.map(decorate),
    stock: view.stock.map(decorate),
    metrics: METRICS.map((spec) => buildPhase2Row(spec, current, previous, previousKey, targets)),
    care: CARE.map((spec) => buildPhase2Row(spec, current, previous, previousKey, targets)),
    group: GROUP.map((spec) => buildPhase2Row(spec, current, previous, previousKey, targets)),
    places: current.places,
    changes,
  }
}

function bump(map: Map<string, { name: string; value: number }>, id: string | null, name: string, amount: number) {
  const key = id ?? 'none'
  const current = map.get(key) ?? { name, value: 0 }
  current.value += amount
  map.set(key, current)
}

function rowsFrom(map: Map<string, { name: string; value: number }>, emptyName: string): KpiSplitRow[] {
  return [...map.entries()]
    .map(([id, row]) => ({ id: id === 'none' ? null : id, name: row.name || emptyName, value: row.value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
}

export const COACH_KPI_METRIC_KEYS = [...PHASE1_KEYS, ...METRICS, ...CARE, ...GROUP].map((row) =>
  typeof row === 'string' ? row : row.key
)

export async function getCoachKpiSplit(monthInput: unknown, metricInput: unknown, now = new Date()): Promise<CoachKpiSplitView> {
  const month = parseCoachKpiMonth(monthInput)
  const metric = String(metricInput || '').trim()
  if (!metric) throw new KpiDashboardError('Metric is required', 400)
  const known = new Set(COACH_KPI_METRIC_KEYS)
  if (!known.has(metric)) throw new KpiDashboardError('Unknown coaches KPI metric', 400)
  const { closedCoachSplit } = await import('./coachKpiPhase3.js')
  const frozen = await closedCoachSplit(month, metric)
  if (frozen) return frozen

  const assigned = await loadAssignedPrograms()
  const programIds = assigned.map((row) => row.programId)
  const coachByProgram = new Map(assigned.map((row) => [row.programId, row.coachId]))
  const coachNames = await loadCoachNames([...new Set(assigned.map((row) => row.coachId).filter(Boolean))])
  const programNames = await loadProgramNames([
    ...new Set([
      ...programIds,
      ...((await query(`SELECT DISTINCT program FROM signups WHERE payment_status = 'paid' AND COALESCE(amount, 0) > 0`)).rows.map(
        (row) => String(row.program)
      ) ?? []),
    ]),
  ])
  const coaches = new Map<string, { name: string; value: number }>()
  const programs = new Map<string, { name: string; value: number }>()
  const add = (programId: string | null, amount: number, coachId?: string | null) => {
    const resolvedCoach = coachId ?? (programId ? coachByProgram.get(programId) ?? null : null)
    bump(coaches, resolvedCoach, resolvedCoach ? coachNames.get(resolvedCoach) ?? 'Coach' : 'No coach', amount)
    bump(programs, programId, programId ? programNames.get(programId) ?? programId : 'No program', amount)
  }

  const asOf = asOfForMonth(month, now)
  const { start, end } = monthWindow(month)
  const startDay = monthStart(month)

  if (metric === 'newPaidMembers' || metric === 'programSales') {
    const result = await query(
      `SELECT program, COUNT(*)::int AS n, COALESCE(SUM(amount), 0)::float AS sales
       FROM signups
       WHERE payment_status = 'paid' AND COALESCE(amount, 0) > 0
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')
       GROUP BY program`,
      [startDay]
    )
    for (const row of result.rows) {
      add(String(row.program), metric === 'programSales' ? num(row.sales) : num(row.n))
    }
  } else if (metric === 'commissions' || metric === 'payoutShare') {
    const result = await query(
      `SELECT coach_id, program_id, COALESCE(SUM(amount), 0)::float AS n
       FROM coach_commissions
       WHERE status IN ('pending', 'approved', 'paid')
         AND created_at >= $1::timestamp
         AND created_at < ($1::date + INTERVAL '1 month')
       GROUP BY coach_id, program_id`,
      [startDay]
    )
    for (const row of result.rows) add(String(row.program_id), num(row.n), String(row.coach_id))
  } else if (programIds.length > 0) {
    const roster = await loadRosterFacts(programIds, asOf)
    if (metric === 'quiet' || metric === 'dropped' || metric === 'placesUsed' || metric === 'notMessaged' || metric === 'activeMembers') {
      for (const fact of roster) {
        const match =
          metric === 'quiet'
            ? fact.quiet
            : metric === 'dropped'
              ? fact.stage === 'dropped'
              : metric === 'placesUsed'
                ? takesAPlace(fact.stage)
                : metric === 'notMessaged'
                  ? fact.stage === 'active' &&
                    Math.floor((asOf.getTime() - (fact.lastCoachMessageAt ?? fact.enrolledAt).getTime()) / DAY_MS) >=
                      NOT_MESSAGED_DAYS
                  : fact.stage === 'registered' || fact.stage === 'active' || fact.stage === 'frozen'
        if (match) add(fact.programId, 1)
      }
    } else if (metric === 'sessionsCompleted') {
      const result = await query(
        `SELECT program, COUNT(*)::int AS n FROM program_session_progress
         WHERE program = ANY($1::varchar[]) AND completed_at IS NOT NULL
           AND completed_at >= $2 AND completed_at < $3 AND completed_at <= $4
         GROUP BY program`,
        [programIds, start, end, asOf]
      )
      for (const row of result.rows) add(String(row.program), num(row.n))
    } else if (metric === 'weighinStart' || metric === 'weighinHalfway' || metric === 'weighinFinish') {
      const checkpoint = metric === 'weighinStart' ? 'start' : metric === 'weighinHalfway' ? 'halfway' : 'finish'
      const result = await query(
        `SELECT program_id, COUNT(*)::int AS n FROM member_progress_entries
         WHERE program_id = ANY($1::varchar[]) AND checkpoint = $2
           AND taken_on >= $3::date AND taken_on < $4::date AND created_at <= $5
         GROUP BY program_id`,
        [programIds, checkpoint, startDay, nextMonthStart(month), asOf]
      )
      for (const row of result.rows) add(String(row.program_id), num(row.n))
    } else if (metric === 'waitingReplies' || metric === 'waitingOver6h') {
      const waiting = await loadWaiting(programIds, asOf)
      for (const row of waiting) {
        if (metric === 'waitingOver6h' && asOf.getTime() - row.waitingSince.getTime() <= REPLY_TARGET_HOURS * HOUR_MS) continue
        add(row.programId, 1)
      }
    } else if (metric === 'feedbackSent' || metric === 'feedbackShare') {
      const result = await query(
        `SELECT program_id, participant_id FROM coach_feedback
         WHERE program_id = ANY($1::varchar[]) AND created_at >= $2 AND created_at < $3 AND created_at <= $4`,
        [programIds, start, end, asOf]
      )
      if (metric === 'feedbackSent') {
        for (const row of result.rows) add(String(row.program_id), 1)
      } else {
        const seen = new Set<string>()
        for (const row of result.rows) {
          const key = `${row.program_id}:${row.participant_id}`
          if (seen.has(key)) continue
          seen.add(key)
          add(String(row.program_id), 1)
        }
      }
    } else if (metric === 'painOpened' || metric === 'painHandled' || metric === 'painOpen') {
      const result = await query(
        `SELECT program_id, created_at, handled_at FROM coach_pain_flags
         WHERE program_id = ANY($1::varchar[]) AND created_at <= $2`,
        [programIds, asOf]
      )
      for (const row of result.rows) {
        const created = new Date(row.created_at)
        const handled = row.handled_at ? new Date(row.handled_at) : null
        const match =
          metric === 'painOpened'
            ? created >= start && created < end
            : metric === 'painHandled'
              ? Boolean(handled && handled >= start && handled < end && handled <= asOf)
              : created <= asOf && (!handled || handled > asOf)
        if (match) add(String(row.program_id), 1)
      }
    } else if (metric === 'groupPosts') {
      const result = await query(
        `SELECT g.program_id, m.sender_id, COUNT(*)::int AS n
         FROM coach_group_messages m
         JOIN coach_groups g ON g.id = m.group_id
         WHERE g.program_id = ANY($1::varchar[]) AND m.removed_at IS NULL
           AND m.created_at >= $2 AND m.created_at < $3 AND m.created_at <= $4
         GROUP BY g.program_id, m.sender_id`,
        [programIds, start, end, asOf]
      )
      for (const row of result.rows) {
        if (coachByProgram.get(String(row.program_id)) === String(row.sender_id)) add(String(row.program_id), num(row.n))
      }
    } else if (metric === 'sundayHeld' || metric === 'sundayAttendance') {
      const sundays = sundaysInMonth(month)
      if (metric === 'sundayHeld') {
        const occ = await query(
          `SELECT program_id, to_char(call_date, 'YYYY-MM-DD') AS call_date, held_at
           FROM coach_sunday_occurrences
           WHERE program_id = ANY($1::varchar[]) AND call_date >= $2::date AND call_date < $3::date`,
          [programIds, startDay, nextMonthStart(month)]
        )
        for (const row of occ.rows) {
          if (row.held_at && new Date(row.held_at) <= asOf) add(String(row.program_id), 1)
        }
        void sundays
      } else {
        const marks = await query(
          `SELECT o.program_id, a.status
           FROM coach_sunday_occurrences o
           JOIN coach_sunday_attendance a ON a.occurrence_id = o.id
           WHERE o.program_id = ANY($1::varchar[]) AND o.held_at IS NOT NULL AND o.held_at <= $2
             AND o.call_date >= $3::date AND o.call_date < $4::date AND a.marked_at <= $2`,
          [programIds, asOf, startDay, nextMonthStart(month)]
        )
        for (const row of marks.rows) {
          if (row.status === 'joined_live' || row.status === 'watched_recording') add(String(row.program_id), 1)
        }
      }
    } else if (metric === 'sessionsQa' || metric === 'sessionsGraduation' || metric === 'sessionsSaturday' || metric === 'sessionAttendance') {
      const kind = metric === 'sessionsQa' ? 'qa' : metric === 'sessionsGraduation' ? 'graduation' : metric === 'sessionsSaturday' ? 'saturday_run' : null
      const result = await query(
        `SELECT program_id, kind, id FROM coach_sessions
         WHERE program_id = ANY($1::varchar[]) AND cancelled_at IS NULL
           AND starts_at >= $2 AND starts_at < $3 AND starts_at <= $4`,
        [programIds, start, end, asOf]
      )
      if (kind) {
        for (const row of result.rows) if (row.kind === kind) add(String(row.program_id), 1)
      } else {
        const ids = result.rows.map((row) => String(row.id))
        if (ids.length > 0) {
          const marks = await query(
            `SELECT s.program_id, a.status FROM coach_session_attendance a
             JOIN coach_sessions s ON s.id = a.session_id
             WHERE a.session_id = ANY($1::uuid[]) AND a.marked_at <= $2`,
            [ids, asOf]
          )
          for (const row of marks.rows) if (row.status === 'attended') add(String(row.program_id), 1)
        }
      }
    } else if (metric === 'checkinRate') {
      const stillIn = await loadStillInMembers(programIds, asOf)
      const result = await query(
        `SELECT program, user_id FROM program_checkins
         WHERE program = ANY($1::varchar[]) AND submitted_at >= $2 AND submitted_at < $3 AND submitted_at <= $4`,
        [programIds, start, end, asOf]
      )
      const seen = new Set<string>()
      for (const row of result.rows) {
        const key = `${row.program}:${row.user_id}`
        if (!stillIn.has(String(row.user_id)) || seen.has(key)) continue
        seen.add(key)
        add(String(row.program), 1)
      }
    } else if (metric === 'halfway' || metric === 'finished') {
      const { reachingCheckinAt } = await import('./coachKpiDashboard.js')
      const { halfwayWeek } = await import('./progressCheckpoints.js')
      const checkins = await query(
        `SELECT user_id, program, submitted_at FROM program_checkins
         WHERE program = ANY($1::varchar[]) AND submitted_at <= $2
         ORDER BY submitted_at`,
        [programIds, asOf]
      )
      const grouped = new Map<string, Date[]>()
      for (const row of checkins.rows) {
        const key = `${row.program}:${row.user_id}`
        const list = grouped.get(key) ?? []
        list.push(new Date(row.submitted_at))
        grouped.set(key, list)
      }
      const weeks = await loadTotalWeeks(programIds)
      for (const [key, times] of grouped) {
        const programId = key.split(':')[0]
        const total = weeks.get(programId) ?? 0
        const needed = metric === 'halfway' ? (total >= 4 ? halfwayWeek(total) - 1 : null) : total > 0 ? total : null
        if (needed == null) continue
        const reachedAt = reachingCheckinAt(times, needed)
        if (reachedAt && reachedAt >= start && reachedAt < end) add(programId, 1)
      }
    } else if (metric === 'replyRate') {
      const result = await query(
        `SELECT m.conversation_id, c.program_id, (m.sender_id = c.participant_id) AS from_member, m.created_at, m.kind
         FROM coach_messages m
         JOIN coach_conversations c ON c.id = m.conversation_id
         WHERE c.program_id = ANY($1::varchar[]) AND m.created_at <= $2
           AND (m.kind = 'message' OR m.sender_id = c.participant_id)
         ORDER BY m.conversation_id, m.created_at`,
        [programIds, asOf]
      )
      const byConversation = new Map<string, { programId: string; messages: Array<{ fromMember: boolean; createdAt: Date }> }>()
      for (const row of result.rows) {
        if (!row.from_member && row.kind && String(row.kind) !== 'message') continue
        const current = byConversation.get(String(row.conversation_id)) ?? {
          programId: String(row.program_id),
          messages: [],
        }
        current.messages.push({ fromMember: Boolean(row.from_member), createdAt: new Date(row.created_at) })
        byConversation.set(String(row.conversation_id), current)
      }
      const { completedReplies } = await import('./coachKpiDashboard.js')
      for (const thread of byConversation.values()) {
        const replies = completedReplies(thread.messages).filter((reply) => reply.repliedAt >= start && reply.repliedAt < end)
        if (replies.length > 0) add(thread.programId, replies.length)
      }
    } else if (metric === 'weeks3Posts') {
      const posts = await query(
        `SELECT m.sender_id, m.created_at, g.program_id
         FROM coach_group_messages m
         JOIN coach_groups g ON g.id = m.group_id
         WHERE g.program_id = ANY($1::varchar[]) AND m.removed_at IS NULL AND m.created_at <= $2`,
        [programIds, asOf]
      )
      const mondays = mondaysInMonth(month)
      const coachIds = [...new Set(assigned.map((row) => row.coachId).filter(Boolean))]
      for (const coachId of coachIds) {
        let met = 0
        for (const monday of mondays) {
          const weekStart = new Date(`${monday}T00:00:00+03:00`)
          const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS)
          const count = posts.rows.filter((row) => {
            const at = new Date(row.created_at)
            return (
              String(row.sender_id) === coachId &&
              coachByProgram.get(String(row.program_id)) === coachId &&
              at >= weekStart &&
              at < weekEnd &&
              at <= asOf
            )
          }).length
          if (count >= COACH_WEEKLY_POSTS_TARGET) met += 1
        }
        bump(coaches, coachId, coachNames.get(coachId) ?? 'Coach', met)
      }
      for (const programId of programIds) {
        const coachId = coachByProgram.get(programId)
        let met = 0
        if (coachId) {
          for (const monday of mondays) {
            const weekStart = new Date(`${monday}T00:00:00+03:00`)
            const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS)
            const count = posts.rows.filter((row) => {
              const at = new Date(row.created_at)
              return (
                String(row.sender_id) === coachId &&
                String(row.program_id) === programId &&
                at >= weekStart &&
                at < weekEnd &&
                at <= asOf
              )
            }).length
            if (count >= COACH_WEEKLY_POSTS_TARGET) met += 1
          }
        }
        bump(programs, programId, programNames.get(programId) ?? programId, met)
      }
    }
  }

  return {
    month,
    metric,
    coaches: rowsFrom(coaches, 'No coach'),
    programs: rowsFrom(programs, 'No program'),
  }
}

function parseOptionalNumber(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) throw new KpiDashboardError('Targets must be numbers', 400)
  return n
}

export async function saveCoachKpiTargets(monthInput: unknown, targetsInput: unknown, adminId: string) {
  const month = parseCoachKpiMonth(monthInput)
  const { assertCoachKpiMonthOpen } = await import('./coachKpiPhase3.js')
  await assertCoachKpiMonthOpen(month)
  if (!Array.isArray(targetsInput)) throw new KpiDashboardError('Targets must be a list', 400)
  const allowed = new Set([...PHASE1_KEYS, ...METRICS, ...CARE, ...GROUP].map((row) => coachTargetKey(typeof row === 'string' ? row : row.key)))
  for (const row of targetsInput) {
    const metricKey = String(row?.metricKey || row?.metric_key || '').trim()
    if (!metricKey.startsWith('coach_') || !allowed.has(metricKey) || metricKey.length > 40) {
      throw new KpiDashboardError('Each coaches target needs a coach_ metric key', 400)
    }
    const floor = parseOptionalNumber(row?.floor)
    const realistic = parseOptionalNumber(row?.realistic)
    const stretch = parseOptionalNumber(row?.stretch)
    const existing = await query(`SELECT floor, realistic, stretch FROM kpi_targets WHERE month = $1 AND metric_key = $2`, [
      month,
      metricKey,
    ])
    const nextValue = JSON.stringify({ floor, realistic, stretch })
    const oldValue = existing.rows[0]
      ? JSON.stringify({
          floor: existing.rows[0].floor == null ? null : Number(existing.rows[0].floor),
          realistic: existing.rows[0].realistic == null ? null : Number(existing.rows[0].realistic),
          stretch: existing.rows[0].stretch == null ? null : Number(existing.rows[0].stretch),
        })
      : null
    if (oldValue === nextValue) continue
    if (!existing.rows[0] && floor == null && realistic == null && stretch == null) continue
    await query(
      `INSERT INTO kpi_targets (month, metric_key, floor, realistic, stretch)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (month, metric_key) DO UPDATE SET
         floor = EXCLUDED.floor, realistic = EXCLUDED.realistic, stretch = EXCLUDED.stretch`,
      [month, metricKey, floor, realistic, stretch]
    )
    await logKpiChange({ month, field: `target:${metricKey}`, oldValue, newValue: nextValue, adminId })
  }
  return { month }
}
