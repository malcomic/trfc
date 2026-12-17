import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { NEW_MEMBER_DAYS, NOT_MESSAGED_DAYS, REPLY_TARGET_HOURS } from '../config/coaching.js'
import { getAssignedProgramIds } from '../utils/coachAccess.js'
import { loadActivitySeries } from '../utils/coachActivity.js'
import { mondayOfNairobiWeek } from '../utils/coachGroups.js'
import { loadRoster, placesFromRoster, summarizeRoster, type RosterMember } from '../utils/coachRoster.js'
import { groupPostsProgress } from '../utils/coachWeek.js'
import { takesAPlace } from '../utils/memberStage.js'
import { nairobiToday } from '../utils/nairobiDate.js'
import { isPhaseEndingInput } from '../utils/phaseWarning.js'
import { dateOpenWeek, listProgramBatches } from '../utils/programBatches.js'
import { getPublishedContent } from '../utils/programCatalog.js'
import { loadReplySummary } from '../utils/replyTime.js'

const DAY_MS = 24 * 60 * 60 * 1000
const LIST_LIMIT = 20

const daysAgo = (date: Date, now: Date) => Math.floor((now.getTime() - date.getTime()) / DAY_MS)

/** True when the coach has not written to a member for NOT_MESSAGED_DAYS (or ever, since they joined). */
export function isNotMessagedLately(m: RosterMember, now: Date): boolean {
  if (m.stage !== 'active') return false
  const since = m.lastCoachMessageAt ?? m.enrolledAt
  return daysAgo(since, now) >= NOT_MESSAGED_DAYS
}

export function isNewThisWeek(m: RosterMember, now: Date): boolean {
  return takesAPlace(m.stage) && daysAgo(m.enrolledAt, now) < NEW_MEMBER_DAYS
}

/** Active members in the last PHASE_ENDING_WEEKS weeks of the program, or within 14 days of graduation. */
export function isPhaseEnding(m: RosterMember, today: string): boolean {
  return isPhaseEndingInput({
    stage: m.stage,
    graduated: m.graduated,
    totalWeeks: m.totalWeeks,
    expectedWeek: m.expectedWeek,
    graduationDate: m.batch?.graduationDate ?? null,
    today,
  })
}

/** Members whose oldest unanswered message has waited longer than the reply target, longest wait first. */
export function overdueReplies(members: RosterMember[], now: Date): RosterMember[] {
  const limit = REPLY_TARGET_HOURS * 60 * 60 * 1000
  return members
    .filter((m) => m.waitingSince && now.getTime() - m.waitingSince.getTime() > limit)
    .sort((a, b) => (a.waitingSince as Date).getTime() - (b.waitingSince as Date).getTime())
}

/** Check-ins from members who are active and in an open week, sent in the last 7 days. */
export function checkinCounts(members: RosterMember[], now: Date) {
  const due = members.filter((m) => m.stage === 'active' && m.openWeek >= 1 && !m.graduated)
  const done = due.filter((m) => m.lastCheckinAt && daysAgo(m.lastCheckinAt, now) < 7)
  return { due: due.length, done: done.length }
}

/** Members with an open pain / injury flag. */
export function painFlagMembers(members: RosterMember[]): RosterMember[] {
  return members.filter((m) => m.openPainFlag)
}

/** Primary program week for the home greeting subline. */
export async function loadOverviewHeadline(
  programIds: string[],
  programById: Map<string, { slug: string; name: string }>,
  today: string
): Promise<{ programName: string; openWeek: number; totalWeeks: number } | null> {
  for (const programId of programIds) {
    const content = await getPublishedContent(programId)
    const totalWeeks = content?.weeks?.length ?? 0
    const batches = (await listProgramBatches(programId)).filter((b) => b.status === 'scheduled')
    const current = [...batches].filter((b) => b.startDate <= today).pop()
    if (!current) continue
    const openWeek = dateOpenWeek(current.weekOpens, today)
    const programName = programById.get(programId)?.name ?? programId
    return { programName, openWeek, totalWeeks }
  }
  // No open batch: still show the first assigned program name if any.
  const first = programIds[0]
  if (!first) return null
  const content = await getPublishedContent(first)
  return {
    programName: programById.get(first)?.name ?? first,
    openWeek: 0,
    totalWeeks: content?.weeks?.length ?? 0,
  }
}

/** Numbers for the coach's home screen. */
export async function getOverview(req: Request, res: Response) {
  try {
    const now = new Date()
    const coachId = req.user!.id
    const programIds = await getAssignedProgramIds(coachId)
    const roster = await loadRoster(programIds, now)
    const programs = programIds.length
      ? await query(`SELECT id, slug, name FROM programs WHERE id = ANY($1::varchar[]) ORDER BY name ASC`, [
          programIds,
        ])
      : { rows: [] }
    const programById = new Map<string, { slug: string; name: string }>(
      programs.rows.map((p: { id: string; slug: string; name: string }) => [p.id, p])
    )
    // Prefer alphabetical program order for headline / posts scope consistency with week view.
    const orderedIds = programs.rows.map((p: { id: string }) => p.id)

    const item = (m: RosterMember, extra: Record<string, unknown> = {}) => ({
      participantId: m.userId,
      participantName: m.name,
      programId: m.programId,
      programSlug: programById.get(m.programId)?.slug ?? m.programId,
      programName: programById.get(m.programId)?.name ?? m.programId,
      stage: m.stage,
      gender: m.gender,
      ...extra,
    })

    const counts = summarizeRoster(roster)
    const places = placesFromRoster(roster)
    const today = nairobiToday(now)

    const weekStart = mondayOfNairobiWeek(now)
    const postsRow =
      programIds.length > 0
        ? await query(
            `SELECT COUNT(*)::int AS cnt
             FROM coach_group_messages m
             JOIN coach_groups g ON g.id = m.group_id
             WHERE g.program_id = ANY($1::varchar[])
               AND m.sender_id = $2
               AND m.removed_at IS NULL
               AND m.created_at >= $3`,
            [programIds, coachId, weekStart.toISOString()]
          )
        : { rows: [{ cnt: 0 }] }
    const posts = groupPostsProgress(Number(postsRow.rows[0]?.cnt ?? 0))
    const headline = await loadOverviewHeadline(orderedIds.length ? orderedIds : programIds, programById, today)

    res.json({
      places: { used: places.used, limit: places.limit, byProgram: places.byProgram },
      members: {
        total: counts.total,
        active: counts.byStage.active,
        byStage: counts.byStage,
        byGender: counts.byGender,
        quiet: counts.quiet,
      },
      replyTime: await loadReplySummary(coachId, now),
      activity: await loadActivitySeries(programIds, [...new Set(roster.map((m) => m.userId))], today),
      checkins: checkinCounts(roster, now),
      posts,
      headline,
      lists: {
        newThisWeek: roster
          .filter((m) => isNewThisWeek(m, now))
          .slice(0, LIST_LIMIT)
          .map((m) => item(m, { enrolledAt: m.enrolledAt })),
        quiet: roster
          .filter((m) => m.quiet)
          .sort((a, b) => b.daysSinceActivity - a.daysSinceActivity)
          .slice(0, LIST_LIMIT)
          .map((m) => item(m, { daysSinceActivity: m.daysSinceActivity })),
        phaseEnding: roster
          .filter((m) => isPhaseEnding(m, today))
          .slice(0, LIST_LIMIT)
          .map((m) =>
            item(m, {
              week: m.expectedWeek,
              totalWeeks: m.totalWeeks,
              graduationDate: m.batch?.graduationDate ?? null,
            })
          ),
        pain: painFlagMembers(roster)
          .slice(0, LIST_LIMIT)
          .map((m) => item(m, { openPainFlag: true })),
        overdueReplies: overdueReplies(roster, now)
          .slice(0, LIST_LIMIT)
          .map((m) =>
            item(m, {
              waitingSince: m.waitingSince,
              hoursWaiting: Math.floor((now.getTime() - (m.waitingSince as Date).getTime()) / (60 * 60 * 1000)),
            })
          ),
        notMessaged: roster
          .filter((m) => isNotMessagedLately(m, now))
          .slice(0, LIST_LIMIT)
          .map((m) =>
            item(m, { daysSinceCoachMessage: daysAgo(m.lastCoachMessageAt ?? m.enrolledAt, now) })
          ),
      },
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Could not load your overview' })
  }
}
