import { Request, Response } from 'express'
import { COACH_WEEKLY_POSTS_TARGET, NEW_MEMBER_DAYS } from '../config/coaching.js'
import { query } from '../config/db.js'
import { getAssignedProgramIds } from '../utils/coachAccess.js'
import { mondayOfNairobiWeek } from '../utils/coachGroups.js'
import { loadRoster } from '../utils/coachRoster.js'
import { loadUnreviewedCounts } from '../utils/coachUnreviewed.js'
import {
  groupPostsProgress,
  isFinishMember,
  isHalfwayMember,
  journeyStageFromOpenWeek,
  JOURNEY_STAGE_LABELS,
  JOURNEY_STAGES,
} from '../utils/coachWeek.js'
import { nairobiToday } from '../utils/nairobiDate.js'
import { dateOpenWeek, listProgramBatches } from '../utils/programBatches.js'
import { getPublishedContent } from '../utils/programCatalog.js'
import { ensureSundayOccurrence, getSundaySettings, upcomingSundayDate } from '../utils/sundayCheckin.js'
import { takesAPlace } from '../utils/memberStage.js'

function coachId(req: Request): string {
  return req.user!.id
}

function daysAgo(from: Date, now: Date): number {
  return Math.floor((now.getTime() - from.getTime()) / (24 * 60 * 60 * 1000))
}

export async function getMyWeek(req: Request, res: Response) {
  try {
    const id = coachId(req)
    const now = new Date()
    const today = nairobiToday(now)
    const programIds = await getAssignedProgramIds(id)
    const roster = await loadRoster(programIds, now)
    const unreviewed = await loadUnreviewedCounts(programIds, id)
    let unreviewedCount = 0
    for (const n of unreviewed.values()) unreviewedCount += n

    const active = roster.filter((m) => takesAPlace(m.stage) || m.stage === 'active')
    const newMembers = active.filter((m) => daysAgo(m.enrolledAt, now) < NEW_MEMBER_DAYS)
    const quiet = active.filter((m) => m.quiet)
    const halfway = active.filter((m) => isHalfwayMember(m.currentWeek, m.totalWeeks))
    const finish = active.filter((m) => isFinishMember(m.currentWeek, m.totalWeeks, m.graduated))

    const weekStart = mondayOfNairobiWeek(now)
    const postsRow = await query(
      `SELECT COUNT(*)::int AS cnt
       FROM coach_group_messages m
       JOIN coach_groups g ON g.id = m.group_id
       WHERE g.program_id = ANY($1::varchar[])
         AND m.sender_id = $2
         AND m.removed_at IS NULL
         AND m.created_at >= $3`,
      [programIds, id, weekStart.toISOString()]
    )
    const postsThisWeek = Number(postsRow.rows[0]?.cnt ?? 0)
    const posts = groupPostsProgress(postsThisWeek)

    const postLog = await query(
      `SELECT m.created_at, g.gender, p.name AS program_name, p.slug AS program_slug, left(m.body, 80) AS preview
       FROM coach_group_messages m
       JOIN coach_groups g ON g.id = m.group_id
       JOIN programs p ON p.id = g.program_id
       WHERE g.program_id = ANY($1::varchar[])
         AND m.sender_id = $2
         AND m.removed_at IS NULL
         AND m.created_at >= $3
       ORDER BY m.created_at DESC
       LIMIT 20`,
      [programIds, id, weekStart.toISOString()]
    )

    // Sunday: first assigned program with settings / next occurrence summary
    let sunday: {
      programSlug: string | null
      callDate: string
      zoomLinkSet: boolean
      heldThisWeek: boolean
      href: string
    } = {
      programSlug: null,
      callDate: upcomingSundayDate(today),
      zoomLinkSet: false,
      heldThisWeek: false,
      href: '/dashboard/coach/schedule',
    }
    if (programIds[0]) {
      const settings = await getSundaySettings(programIds[0])
      const occ = await ensureSundayOccurrence(programIds[0])
      const program = await query(`SELECT slug FROM programs WHERE id = $1`, [programIds[0]])
      const slug = (program.rows[0]?.slug as string) || programIds[0]
      sunday = {
        programSlug: slug,
        callDate: occ?.callDate ?? upcomingSundayDate(today),
        zoomLinkSet: Boolean(settings.zoomLink),
        heldThisWeek: Boolean(occ?.heldAt),
        href: `/dashboard/coach/schedule?program=${encodeURIComponent(slug)}`,
      }
    }

    // Journey strip from the largest current batch across assigned programs
    let journey = {
      stage: journeyStageFromOpenWeek(0, 1) as ReturnType<typeof journeyStageFromOpenWeek>,
      openWeek: 0,
      totalWeeks: 0,
      programName: null as string | null,
      stages: JOURNEY_STAGES.map((s) => ({ id: s, label: JOURNEY_STAGE_LABELS[s] })),
    }
    for (const programId of programIds) {
      const content = await getPublishedContent(programId)
      const totalWeeks = content?.weeks?.length ?? 0
      const batches = (await listProgramBatches(programId)).filter((b) => b.status === 'scheduled')
      const current = [...batches].filter((b) => b.startDate <= today).pop()
      if (!current) continue
      const openWeek = dateOpenWeek(current.weekOpens, today)
      const prog = await query(`SELECT name FROM programs WHERE id = $1`, [programId])
      journey = {
        stage: journeyStageFromOpenWeek(openWeek, totalWeeks || 1),
        openWeek,
        totalWeeks,
        programName: (prog.rows[0]?.name as string) || programId,
        stages: JOURNEY_STAGES.map((s) => ({ id: s, label: JOURNEY_STAGE_LABELS[s] })),
      }
      break
    }

    const tasks = [
      {
        id: 'welcome',
        label: 'New members to welcome',
        count: newMembers.length,
        href: '/dashboard/coach/members',
        detail: `${NEW_MEMBER_DAYS}-day window`,
      },
      {
        id: 'reviews',
        label: 'Check-ins to review',
        count: unreviewedCount,
        href: '/dashboard/coach',
        detail: 'Reply within 6 hours',
      },
      {
        id: 'quiet',
        label: 'Quiet members',
        count: quiet.length,
        href: '/dashboard/coach/members',
        detail: 'Reach out with one question',
      },
      {
        id: 'sunday',
        label: 'Sunday check-in',
        count: sunday.zoomLinkSet ? (sunday.heldThisWeek ? 0 : 1) : 1,
        href: sunday.href,
        detail: sunday.zoomLinkSet
          ? `Next ${sunday.callDate}${sunday.heldThisWeek ? ' · marked held' : ''}`
          : 'Set Zoom link',
      },
      {
        id: 'posts',
        label: 'Group posts this week',
        count: posts.count,
        href: '/dashboard/coach/groups',
        detail: `${posts.count} of ${posts.target}${posts.met ? ' · done' : ` · ${posts.remaining} left`}`,
      },
      {
        id: 'halfway',
        label: 'Halfway reviews',
        count: halfway.length,
        href: '/dashboard/coach/members',
        detail: 'Photos, weigh-ins, goal reset',
      },
      {
        id: 'finish',
        label: 'Finish conversations',
        count: finish.length,
        href: '/dashboard/coach/members',
        detail: 'Last weeks · graduation · next program',
      },
    ]

    res.json({
      weekStarting: weekStart.toISOString().slice(0, 10),
      journey,
      tasks,
      posts: {
        ...posts,
        target: COACH_WEEKLY_POSTS_TARGET,
        log: postLog.rows.map((r) => ({
          at: r.created_at,
          gender: r.gender,
          programName: r.program_name,
          programSlug: r.program_slug,
          preview: r.preview,
        })),
      },
      sunday,
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load My week' })
  }
}
