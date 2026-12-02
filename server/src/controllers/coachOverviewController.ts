import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { NEW_MEMBER_DAYS, NOT_MESSAGED_DAYS } from '../config/coaching.js'
import { getAssignedProgramIds } from '../utils/coachAccess.js'
import { loadRoster, placesFromRoster, summarizeRoster, type RosterMember } from '../utils/coachRoster.js'
import { takesAPlace } from '../utils/memberStage.js'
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

/** Check-ins from members who are active and in an open week, sent in the last 7 days. */
export function checkinCounts(members: RosterMember[], now: Date) {
  const due = members.filter((m) => m.stage === 'active' && m.openWeek >= 1 && !m.graduated)
  const done = due.filter((m) => m.lastCheckinAt && daysAgo(m.lastCheckinAt, now) < 7)
  return { due: due.length, done: done.length }
}

/** Numbers for the coach's home screen. */
export async function getOverview(req: Request, res: Response) {
  try {
    const now = new Date()
    const coachId = req.user!.id
    const programIds = await getAssignedProgramIds(coachId)
    const roster = await loadRoster(programIds, now)
    const programs = programIds.length
      ? await query(`SELECT id, slug, name FROM programs WHERE id = ANY($1::varchar[])`, [programIds])
      : { rows: [] }
    const programById = new Map<string, { slug: string; name: string }>(
      programs.rows.map((p: { id: string; slug: string; name: string }) => [p.id, p])
    )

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
      checkins: checkinCounts(roster, now),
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
