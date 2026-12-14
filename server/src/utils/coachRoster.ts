import { query } from '../config/db.js'
import { COACH_MEMBER_LIMIT } from '../config/coaching.js'
import type { ProgramContent } from '../types/programContent.js'
import { getAssignedProgramIds } from './coachAccess.js'
import { buildWeekCompliance, type WeekCell } from './coachCompliance.js'
import { computeEngagementStatus, countMissedSessions, type EngagementResult } from './coachEngagement.js'
import { daysBetween, nairobiToday, toNairobiDate } from './nairobiDate.js'
import { parseGender, type Gender } from './gender.js'
import { computeFlags, type MemberFlags } from './memberFlags.js'
import { computeStage, takesAPlace, type MemberStage } from './memberStage.js'
import {
  dateOpenWeek,
  effectiveGraduationDate,
  effectiveWeekOpens,
  loadBatches,
  type BatchInfo,
  type FreezeInfo,
} from './programBatches.js'
import { getPublishedContent } from './programCatalog.js'
import { batchProgressState, currentWeekFrom } from './programProgress.js'
import { loadSundayQuietBoostKeys } from './sundayCheckin.js'

export interface RosterMember {
  userId: string
  name: string
  gender: Gender | null
  programId: string
  enrollmentId: string
  enrollmentStatus: string
  enrolledAt: Date
  batch: { id: string; name: string; startDate: string; graduationDate: string | null } | null
  freeze: FreezeInfo | null
  frozenUntil: string | null
  stage: MemberStage
  quiet: boolean
  daysSinceActivity: number
  lastActivityAt: Date | null
  lastCheckinAt: Date | null
  sessionsDone: number
  checkinsDone: number
  totalWeeks: number
  currentWeek: number
  openWeek: number
  /** The week the calendar says the member should be on. */
  expectedWeek: number
  graduated: boolean
  /** Legacy engagement status that today's coach screens still show. */
  engagement: EngagementResult
  /** The last real message from the coach. Welcome and pain-flag notices do not count. */
  lastCoachMessageAt: Date | null
  lastMemberMessageAt: Date | null
  /** When the member's oldest unanswered message was sent, or null when the coach is up to date. */
  waitingSince: Date | null
  /** Weeks the member has sent a check-in for. */
  checkinWeeks: number[]
  /** Finished sessions as "week:day". */
  doneKeys: string[]
  /** The last four weeks, ending at the week the calendar is on. */
  weeks: WeekCell[]
  openPainFlag: boolean
  flags: MemberFlags
}

const maxDate = (...dates: (Date | null)[]): Date | null =>
  dates.reduce<Date | null>((best, d) => (d && (!best || d > best) ? d : best), null)

const key = (programId: string, userId: string) => `${programId}:${userId}`

/**
 * Every member of the given programs with their stage, activity and message dates, using a handful
 * of set-based queries instead of one set per member.
 */
export async function loadRoster(programIds: string[], now: Date = new Date()): Promise<RosterMember[]> {
  if (programIds.length === 0) return []
  const today = nairobiToday(now)

  const sundayQuietKeys = await loadSundayQuietBoostKeys(programIds, today)

  const [enrollments, checkins, sessions, messages, painFlags] = await Promise.all([
    query(
      `SELECT pe.id, pe.user_id, pe.program, pe.status, pe.enrolled_at, pe.batch_id,
              u.name, u.gender,
              to_char(f.starts_on, 'YYYY-MM-DD') AS freeze_starts_on,
              to_char(f.ends_on, 'YYYY-MM-DD') AS freeze_ends_on
       FROM program_enrollments pe
       JOIN users u ON u.id = pe.user_id
       LEFT JOIN program_freezes f ON f.enrollment_id = pe.id
       WHERE pe.program = ANY($1::varchar[])
       ORDER BY pe.enrolled_at DESC`,
      [programIds]
    ),
    query(
      `SELECT user_id, program, COUNT(*)::int AS cnt, MAX(submitted_at) AS last_at,
              COALESCE(array_agg(week), '{}') AS weeks
       FROM program_checkins WHERE program = ANY($1::varchar[]) GROUP BY user_id, program`,
      [programIds]
    ),
    query(
      `SELECT user_id, program, COUNT(*) FILTER (WHERE completed_at IS NOT NULL)::int AS cnt,
              MAX(completed_at) AS last_at,
              COALESCE(array_agg(week::text || ':' || day::text) FILTER (WHERE completed_at IS NOT NULL), '{}') AS done_keys
       FROM program_session_progress WHERE program = ANY($1::varchar[]) GROUP BY user_id, program`,
      [programIds]
    ),
    query(
      `SELECT c.program_id, c.participant_id,
              MAX(m.created_at) FILTER (WHERE m.sender_id = c.participant_id) AS member_at,
              lr.at AS coach_at,
              MIN(m.created_at) FILTER (
                WHERE m.sender_id = c.participant_id AND (lr.at IS NULL OR m.created_at > lr.at)
              ) AS waiting_since
       FROM coach_conversations c
       JOIN coach_messages m ON m.conversation_id = c.id
       LEFT JOIN LATERAL (
         SELECT MAX(r.created_at) AS at FROM coach_messages r
         WHERE r.conversation_id = c.id AND r.sender_id <> c.participant_id AND r.kind = 'message'
       ) lr ON true
       WHERE c.program_id = ANY($1::varchar[])
       GROUP BY c.id, c.program_id, c.participant_id, lr.at`,
      [programIds]
    ),
    query(
      `SELECT DISTINCT program_id, participant_id FROM coach_pain_flags
       WHERE status = 'open' AND program_id = ANY($1::varchar[])`,
      [programIds]
    ),
  ])

  const checkinBy = new Map<string, { cnt: number; last: Date | null; weeks: number[] }>()
  for (const r of checkins.rows) {
    checkinBy.set(key(r.program, r.user_id), {
      cnt: Number(r.cnt),
      last: r.last_at ? new Date(r.last_at) : null,
      weeks: ((r.weeks ?? []) as (number | string)[]).map(Number),
    })
  }
  const sessionBy = new Map<string, { cnt: number; last: Date | null; done: Set<string> }>()
  for (const r of sessions.rows) {
    sessionBy.set(key(r.program, r.user_id), {
      cnt: Number(r.cnt),
      last: r.last_at ? new Date(r.last_at) : null,
      done: new Set<string>(r.done_keys ?? []),
    })
  }
  const messageBy = new Map<string, { member: Date | null; coach: Date | null; waiting: Date | null }>()
  for (const r of messages.rows) {
    messageBy.set(key(r.program_id, r.participant_id), {
      member: r.member_at ? new Date(r.member_at) : null,
      coach: r.coach_at ? new Date(r.coach_at) : null,
      waiting: r.waiting_since ? new Date(r.waiting_since) : null,
    })
  }
  const openPain = new Set<string>(
    painFlags.rows.map((r: { program_id: string; participant_id: string }) => key(r.program_id, r.participant_id))
  )

  const batchIds = [...new Set(enrollments.rows.map((r) => r.batch_id).filter(Boolean))] as string[]
  const batches = await loadBatches(batchIds)
  const totalWeeksBy = new Map<string, number>()
  const contentBy = new Map<string, ProgramContent | null>()
  for (const id of programIds) {
    const content = await getPublishedContent(id)
    contentBy.set(id, content)
    totalWeeksBy.set(id, content?.weeks?.length ?? 0)
  }

  return enrollments.rows.map((r): RosterMember => {
    const k = key(r.program, r.user_id)
    const totalWeeks = totalWeeksBy.get(r.program) ?? 0
    const checkin = checkinBy.get(k)
    const session = sessionBy.get(k)
    const message = messageBy.get(k)
    const batch: BatchInfo | null = r.batch_id ? (batches.get(r.batch_id) ?? null) : null
    const freeze: FreezeInfo | null = r.freeze_starts_on
      ? { startsOn: r.freeze_starts_on, endsOn: r.freeze_ends_on }
      : null
    const checkinsDone = checkin?.cnt ?? 0
    const currentWeek = currentWeekFrom(checkinsDone, totalWeeks)
    const graduated = totalWeeks > 0 && checkinsDone >= totalWeeks
    const lastActivityAt = maxDate(checkin?.last ?? null, session?.last ?? null)
    const state = batchProgressState({ currentWeek, totalWeeks, batch, freeze, today })
    const enrolledAt = new Date(r.enrolled_at)
    const weekOpens = batch ? effectiveWeekOpens(batch, freeze) : null
    const expectedWeek = weekOpens
      ? Math.max(1, Math.min(totalWeeks || 1, dateOpenWeek(weekOpens, today)))
      : totalWeeks <= 0
        ? 1
        : Math.min(totalWeeks, Math.floor(daysBetween(toNairobiDate(enrolledAt), today) / 7) + 1)
    const missedSessionCount = countMissedSessions(contentBy.get(r.program), {
      currentWeek,
      completed: [...(session?.done ?? [])].map((k) => {
        const [week, day] = k.split(':').map(Number)
        return { week, day, rounds_done: 0, done: true }
      }),
    })
    const result = computeStage({
      enrollmentStatus: r.status,
      enrolledAt,
      batchStartDate: batch?.startDate ?? null,
      graduationDate: batch ? effectiveGraduationDate(batch, freeze) : null,
      freeze,
      graduated,
      lastActivityAt,
      today,
    })
    const engagement = computeEngagementStatus({
      graduated,
      enrolledAt,
      lastActivityAt: lastActivityAt ?? enrolledAt,
      currentWeek,
      totalWeeks,
      missedSessionCount,
      completedSessionCount: session?.cnt ?? 0,
      now,
      stage: result.stage,
      expectedWeek,
      daysSinceActivity: result.daysSinceActivity,
    })
    const doneKeys = [...(session?.done ?? [])]
    const checkinWeeks = checkin?.weeks ?? []
    const weeks = buildWeekCompliance({
      content: contentBy.get(r.program),
      stage: result.stage,
      expectedWeek,
      openWeek: state.openWeek,
      totalWeeks,
      checkinWeeks,
      doneKeys,
    })
    const openPainFlag = openPain.has(k)
    const quiet = result.quiet || sundayQuietKeys.has(k)
    const flags = computeFlags({
      stage: result.stage,
      quiet,
      expectedWeek,
      currentWeek,
      weeks,
      hasOpenPainFlag: openPainFlag,
      waitingSince: message?.waiting ?? null,
      lastCoachMessageAt: message?.coach ?? null,
      enrolledAt,
      now,
    })
    return {
      userId: r.user_id,
      name: r.name,
      gender: parseGender(r.gender),
      programId: r.program,
      enrollmentId: r.id,
      enrollmentStatus: r.status,
      enrolledAt,
      batch: state.batch,
      freeze,
      frozenUntil: state.frozenUntil,
      stage: result.stage,
      quiet,
      daysSinceActivity: result.daysSinceActivity,
      lastActivityAt,
      lastCheckinAt: checkin?.last ?? null,
      sessionsDone: session?.cnt ?? 0,
      checkinsDone,
      totalWeeks,
      currentWeek,
      openWeek: state.openWeek,
      expectedWeek,
      graduated,
      engagement,
      lastCoachMessageAt: message?.coach ?? null,
      lastMemberMessageAt: message?.member ?? null,
      waitingSince: message?.waiting ?? null,
      checkinWeeks,
      doneKeys,
      weeks,
      openPainFlag,
      flags,
    }
  })
}

export interface RosterCounts {
  total: number
  byStage: Record<MemberStage, number>
  byGender: { woman: number; man: number; unknown: number }
  quiet: number
  /** Members who take one of the coach's places. */
  places: number
}

export function summarizeRoster(members: RosterMember[]): RosterCounts {
  const counts: RosterCounts = {
    total: members.length,
    byStage: { registered: 0, active: 0, frozen: 0, finished: 0, dropped: 0 },
    byGender: { woman: 0, man: 0, unknown: 0 },
    quiet: 0,
    places: 0,
  }
  for (const m of members) {
    counts.byStage[m.stage] += 1
    if (m.gender === 'woman') counts.byGender.woman += 1
    else if (m.gender === 'man') counts.byGender.man += 1
    else counts.byGender.unknown += 1
    if (m.quiet) counts.quiet += 1
    if (takesAPlace(m.stage)) counts.places += 1
  }
  return counts
}

export interface PlacesUsed {
  used: number
  limit: number
  byProgram: Record<string, number>
}

export function placesFromRoster(members: RosterMember[]): PlacesUsed {
  const byProgram: Record<string, number> = {}
  let used = 0
  for (const m of members) {
    if (!takesAPlace(m.stage)) continue
    used += 1
    byProgram[m.programId] = (byProgram[m.programId] ?? 0) + 1
  }
  return { used, limit: COACH_MEMBER_LIMIT, byProgram }
}

/** Places a coach has used across all their programs, out of the 70 limit. */
export async function countCoachPlaces(coachId: string): Promise<PlacesUsed> {
  const programIds = await getAssignedProgramIds(coachId)
  return placesFromRoster(await loadRoster(programIds))
}
