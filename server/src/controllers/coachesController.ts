import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { assertAssigned, assertParticipantInProgram, CoachAccessError, getAssignedProgramIds } from '../utils/coachAccess.js'
import {
  computeEngagementStatus,
  engagementPayload,
  loadLastActivityByUser,
} from '../utils/coachEngagement.js'
import { loadRoster, placesFromRoster, summarizeRoster } from '../utils/coachRoster.js'
import { loadUnreviewedCounts } from '../utils/coachUnreviewed.js'
import { deriveBadges } from '../utils/memberBadges.js'
import { describeFinder } from '../utils/memberFinder.js'
import { loadFreezeStatus, loadProfileFacts } from '../utils/memberProfile.js'
import { computeTags, MEMBER_TAG_LABELS } from '../utils/memberTags.js'
import { phaseWarning } from '../utils/phaseWarning.js'
import { listPainFlagsForMember } from '../utils/painFlags.js'
import { nairobiToday } from '../utils/nairobiDate.js'
import {
  dateOpenWeek,
  listProgramBatches,
  nextWeekOpensOn,
  type BatchInfo,
} from '../utils/programBatches.js'
import { getPublishedContent } from '../utils/programCatalog.js'
import { loadProgress } from '../utils/programProgress.js'
import { ensureProgramGroups } from '../utils/coachGroups.js'
import { getProgramNote } from '../utils/programReports.js'
import { ensureSundayOccurrence, getSundaySettings } from '../utils/sundayCheckin.js'

function coachId(req: Request): string {
  return req.user!.id
}

function handleAccess(res: Response, error: unknown) {
  if (error instanceof CoachAccessError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

export async function getCoachMe(req: Request, res: Response) {
  try {
    const id = coachId(req)
    const [profile, programs] = await Promise.all([
      query(
        `SELECT u.id, u.name, u.email, u.phone, c.status, c.activated_at, c.application_id
         FROM users u
         JOIN coaches c ON c.user_id = u.id
         WHERE u.id = $1`,
        [id]
      ),
      getAssignedProgramIds(id),
    ])
    const row = profile.rows[0]
    if (!row) return res.status(404).json({ error: 'Coach profile not found' })
    res.json({
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      activatedAt: row.activated_at,
      applicationId: row.application_id,
      assignedProgramCount: programs.length,
      assignedProgramIds: programs,
    })
  } catch (error) {
    handleAccess(res, error)
  }
}

export async function listMyPrograms(req: Request, res: Response) {
  try {
    const id = coachId(req)
    const result = await query(
      `SELECT p.id, p.slug, p.name, p.status, a.assigned_at,
              (SELECT COUNT(*)::int FROM program_enrollments pe
               WHERE pe.program = p.id AND pe.status = 'active') AS enrolled_count
       FROM coach_program_assignments a
       JOIN programs p ON p.id = a.program_id
       WHERE a.coach_id = $1
       ORDER BY p.sort_order, p.name`,
      [id]
    )
    const programIds = result.rows.map((r) => r.id as string)
    const roster = await loadRoster(programIds)
    const places = placesFromRoster(roster)
    const today = nairobiToday()
    const batchesByProgram = new Map<string, BatchInfo[]>()
    for (const programId of programIds) {
      batchesByProgram.set(programId, (await listProgramBatches(programId)).filter((b) => b.status === 'scheduled'))
    }
    const pick = (b: BatchInfo | undefined) => {
      if (!b) return null
      const openWeek = dateOpenWeek(b.weekOpens, today)
      return {
        id: b.id,
        name: b.name,
        startDate: b.startDate,
        enrolClosesOn: b.enrolClosesOn,
        graduationDate: b.graduationDate,
        openWeek,
        nextWeekOpensOn: nextWeekOpensOn(b.weekOpens, today),
        weekOpens: b.weekOpens,
      }
    }
    res.json({
      places: { used: places.used, limit: places.limit },
      programs: result.rows.map((r) => {
        const batches = batchesByProgram.get(r.id) ?? []
        const started = batches.filter((b) => b.startDate <= today)
        const currentBatch = started[started.length - 1]
        const programRoster = roster.filter((m) => m.programId === r.id)
        const counts = summarizeRoster(programRoster)
        return {
          id: r.id,
          slug: r.slug,
          name: r.name,
          status: r.status,
          assignedAt: r.assigned_at,
          enrolledCount: r.enrolled_count,
          placesUsed: places.byProgram[r.id] ?? 0,
          counts: { byGender: counts.byGender, quiet: counts.quiet, byStage: counts.byStage },
          currentBatch: pick(currentBatch),
          nextBatch: pick(batches.find((b) => b.startDate > today)),
        }
      }),
    })
  } catch (error) {
    handleAccess(res, error)
  }
}

export async function getMyProgram(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const content = await getPublishedContent(program.id)
    const everyone = await loadRoster(await getAssignedProgramIds(coachId(req)))
    const roster = everyone.filter((m) => m.programId === program.id)
    const places = placesFromRoster(everyone)

    const totalWeeks = content?.weeks?.length ?? 0
    const coach = coachId(req)
    const unreviewedByUser = await loadUnreviewedCounts([program.id], coach)

    const participants = roster.map((m) => ({
      id: m.userId,
      name: m.name,
      gender: m.gender,
      enrolledAt: m.enrolledAt,
      status: m.enrollmentStatus,
      stage: m.stage,
      quiet: m.quiet,
      batch: m.batch,
      frozenUntil: m.frozenUntil,
      currentWeek: m.currentWeek,
      totalWeeks: m.totalWeeks,
      sessionsDone: m.sessionsDone,
      checkinsDone: m.checkinsDone,
      graduated: m.graduated,
      unreviewedCount: unreviewedByUser.get(`${program.id}:${m.userId}`) ?? 0,
      openPainFlag: m.openPainFlag,
      flags: { red: m.flags.red, orange: m.flags.orange, reasons: m.flags.flags },
      weeks: m.weeks,
      lastCoachMessageAt: m.lastCoachMessageAt,
      lastMemberMessageAt: m.lastMemberMessageAt,
      ...engagementPayload(m.engagement, m.lastActivityAt ?? m.enrolledAt),
    }))
    const counts = summarizeRoster(roster)
    const today = nairobiToday()
    const batches = (await listProgramBatches(program.id)).filter((b) => b.status === 'scheduled')
    const started = batches.filter((b) => b.startDate <= today)
    const currentBatch = started[started.length - 1]
    const nextBatch = batches.find((b) => b.startDate > today)
    const batchSummary = (b: BatchInfo | undefined) => {
      if (!b) return null
      const openWeek = dateOpenWeek(b.weekOpens, today)
      return {
        id: b.id,
        name: b.name,
        startDate: b.startDate,
        enrolClosesOn: b.enrolClosesOn,
        graduationDate: b.graduationDate,
        openWeek,
        nextWeekOpensOn: nextWeekOpensOn(b.weekOpens, today),
        weekOpens: b.weekOpens,
      }
    }

    await ensureProgramGroups(program.id)
    const groupRows = await query(
      `SELECT id, gender FROM coach_groups WHERE program_id = $1 AND archived_at IS NULL ORDER BY gender`,
      [program.id]
    )
    const [note, sundaySettings, nextSunday] = await Promise.all([
      getProgramNote(coach, program.id),
      getSundaySettings(program.id),
      ensureSundayOccurrence(program.id),
    ])

    const weeksPreview =
      content?.weeks?.map((w, i) => ({
        week: i + 1,
        title: w.title || `Week ${i + 1}`,
        dayCount: Array.isArray(w.days) ? w.days.length : 0,
      })) ?? []

    res.json({
      id: program.id,
      slug: program.slug,
      name: program.name,
      status: program.status,
      description: content?.card?.blurb ?? content?.page?.tagline ?? null,
      objectives: content?.page?.forYou ?? [],
      durationLabel: content?.page?.startsLabel ?? null,
      totalWeeks,
      enrolledCount: participants.length,
      counts: { byStage: counts.byStage, byGender: counts.byGender, quiet: counts.quiet },
      places: { used: places.used, limit: places.limit, inThisProgram: places.byProgram[program.id] ?? 0 },
      currentBatch: batchSummary(currentBatch),
      nextBatch: batchSummary(nextBatch),
      groups: groupRows.rows.map((g) => ({ id: g.id as string, gender: g.gender as string })),
      weeksPreview,
      note: { body: note.body, updatedAt: note.updatedAt },
      sunday: {
        zoomLinkSet: Boolean(sundaySettings.zoomLink),
        enabled: sundaySettings.enabled,
        nextOccurrence: nextSunday,
      },
      participants,
    })
  } catch (error) {
    handleAccess(res, error)
  }
}

export async function getMyParticipant(req: Request, res: Response) {
  try {
    const { program, enrollment } = await assertParticipantInProgram(
      coachId(req),
      req.params.userId,
      req.params.program
    )
    const user = await query(`SELECT id, name FROM users WHERE id = $1`, [req.params.userId])
    if (!user.rows[0]) return res.status(404).json({ error: 'Participant not found' })

    const content = await getPublishedContent(program.id)
    const totalWeeks = content?.weeks?.length ?? 0
    const progress = await loadProgress(req.params.userId, program.id, totalWeeks)

    const coach = coachId(req)
    const [checkins, reviews, feedback] = await Promise.all([
      query(
        `SELECT week, answers, submitted_at
         FROM program_checkins
         WHERE user_id = $1 AND program = $2
         ORDER BY week`,
        [req.params.userId, program.id]
      ),
      query(
        `SELECT id, activity_type, week, day, review_status, note, reviewed_at, updated_at
         FROM coach_activity_reviews
         WHERE coach_id = $1 AND participant_id = $2 AND program_id = $3
         ORDER BY reviewed_at DESC`,
        [coach, req.params.userId, program.id]
      ),
      query(
        `SELECT id, body, related_review_id, created_at
         FROM coach_feedback
         WHERE coach_id = $1 AND participant_id = $2 AND program_id = $3
         ORDER BY created_at DESC`,
        [coach, req.params.userId, program.id]
      ),
    ])

    const reviewByKey = new Map<string, { status: string; note: string | null; id: string }>()
    for (const r of reviews.rows) {
      const key =
        r.activity_type === 'session' ? `session:${r.week}:${r.day}` : `checkin:${r.week}`
      reviewByKey.set(key, { status: r.review_status, note: r.note, id: r.id })
    }

    // Derive pending/missed at a high level from plan weeks vs completed sessions.
    const planDays: { week: number; day: number }[] = []
    for (const week of content?.weeks ?? []) {
      for (const day of week.days ?? []) {
        planDays.push({ week: week.week, day: day.day })
      }
    }
    const completedKeys = new Set(progress.completed.filter((c) => c.done).map((c) => `${c.week}:${c.day}`))
    const pending: { week: number; day: number }[] = []
    const missed: { week: number; day: number }[] = []
    for (const d of planDays) {
      if (completedKeys.has(`${d.week}:${d.day}`)) continue
      if (d.week < progress.currentWeek) missed.push(d)
      else if (d.week === progress.currentWeek) pending.push(d)
    }

    const completedActivities = progress.completed
      .filter((c) => c.done)
      .map((c) => {
        const review = reviewByKey.get(`session:${c.week}:${c.day}`)
        return {
          week: c.week,
          day: c.day,
          rounds_done: c.rounds_done,
          done: c.done,
          reviewStatus: review?.status ?? null,
          reviewNote: review?.note ?? null,
          reviewId: review?.id ?? null,
        }
      })

    const lastByUser = await loadLastActivityByUser(program.id, [req.params.userId])
    const lastActivityAt = lastByUser.get(req.params.userId) ?? new Date(enrollment.enrolled_at)
    const rosterMember = (await loadRoster([program.id])).find((m) => m.userId === req.params.userId)
    const engagement =
      rosterMember?.engagement ??
      computeEngagementStatus({
        graduated: progress.graduated || enrollment.status === 'completed',
        enrolledAt: new Date(enrollment.enrolled_at),
        lastActivityAt,
        currentWeek: progress.currentWeek,
        totalWeeks: progress.totalWeeks,
        missedSessionCount: missed.length,
        completedSessionCount: completedActivities.length,
      })

    const graduated = progress.graduated || enrollment.status === 'completed'
    const facts = await loadProfileFacts(req.params.userId, program.id)
    const freezeStatus = await loadFreezeStatus(req.params.userId, program.id, graduated)
    const tags = rosterMember
      ? computeTags({
          stage: rosterMember.stage,
          flags: rosterMember.flags.flags,
          hasOtherActiveProgram: facts.hasOtherActiveProgram,
          lastCoachMessageAt: rosterMember.lastCoachMessageAt,
          lastMemberMessageAt: rosterMember.lastMemberMessageAt,
        }).map((code) => ({ code, label: MEMBER_TAG_LABELS[code] }))
      : []
    const warning = rosterMember
      ? phaseWarning({
          stage: rosterMember.stage,
          graduated,
          totalWeeks: rosterMember.totalWeeks,
          expectedWeek: rosterMember.expectedWeek,
          graduationDate: rosterMember.batch?.graduationDate ?? null,
          today: nairobiToday(),
          hasOtherActiveProgram: facts.hasOtherActiveProgram,
        })
      : null

    res.json({
      id: user.rows[0].id,
      name: user.rows[0].name,
      profile: {
        accessTier: facts.accessTier,
        totalWorkouts: facts.totalWorkouts,
        lastSignedInAt: facts.lastSignedInAt,
        lastMessageSentAt: rosterMember?.lastCoachMessageAt?.toISOString() ?? null,
        lastMessageReceivedAt: rosterMember?.lastMemberMessageAt?.toISOString() ?? null,
        badges: deriveBadges({
          content,
          doneKeys: rosterMember?.doneKeys ?? [...completedKeys],
          checkinWeeks: rosterMember?.checkinWeeks ?? checkins.rows.map((c) => Number(c.week)),
          totalWeeks,
        }),
      },
      tags,
      phaseWarning: warning,
      freezeStatus,
      finder: describeFinder(enrollment.quiz_answers),
      gender: rosterMember?.gender ?? null,
      stage: rosterMember?.stage ?? null,
      quiet: rosterMember?.quiet ?? false,
      batch: rosterMember?.batch ?? null,
      weeks: rosterMember?.weeks ?? [],
      flags: rosterMember
        ? { red: rosterMember.flags.red, orange: rosterMember.flags.orange, reasons: rosterMember.flags.flags }
        : { red: 0, orange: 0, reasons: [] },
      painFlags: await listPainFlagsForMember(program.id, req.params.userId),
      freeze: rosterMember?.freeze ?? null,
      frozenUntil: rosterMember?.frozenUntil ?? null,
      program: { id: program.id, slug: program.slug, name: program.name },
      enrolledAt: enrollment.enrolled_at,
      enrollmentStatus: enrollment.status,
      ...engagementPayload(engagement, lastActivityAt),
      progress,
      completedActivities,
      pendingActivities: pending,
      missedActivities: missed,
      checkins: checkins.rows.map((c) => {
        const review = reviewByKey.get(`checkin:${c.week}`)
        return {
          week: Number(c.week),
          answers: c.answers,
          submittedAt: c.submitted_at,
          reviewStatus: review?.status ?? null,
          reviewNote: review?.note ?? null,
          reviewId: review?.id ?? null,
        }
      }),
      reviews: reviews.rows.map((r) => ({
        id: r.id,
        activityType: r.activity_type,
        week: Number(r.week),
        day: r.day == null ? null : Number(r.day),
        status: r.review_status,
        note: r.note ?? null,
        reviewedAt: r.reviewed_at,
        updatedAt: r.updated_at,
      })),
      feedback: feedback.rows.map((f) => ({
        id: f.id,
        body: f.body,
        relatedReviewId: f.related_review_id ?? null,
        createdAt: f.created_at,
      })),
    })
  } catch (error) {
    handleAccess(res, error)
  }
}
