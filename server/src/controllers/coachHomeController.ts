import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { assertParticipantInProgram, CoachAccessError, getAssignedProgramIds } from '../utils/coachAccess.js'
import {
  CoachMessagingError,
  getOrCreateConversation,
  normalizeMessageBody,
  postMessage,
} from '../utils/coachMessaging.js'
import { loadRoster, placesFromRoster } from '../utils/coachRoster.js'
import { loadUnreviewedCounts } from '../utils/coachUnreviewed.js'
import { loadWins, markWinReplied, parseWinKey } from '../utils/coachWins.js'

function handleError(res: Response, error: unknown) {
  if (error instanceof CoachAccessError || error instanceof CoachMessagingError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

/** Wins from the last two weeks the coach has not replied to yet. */
export async function getWins(req: Request, res: Response) {
  try {
    const coachId = req.user!.id
    const wins = await loadWins(await getAssignedProgramIds(coachId), coachId)
    res.json({
      wins: wins.map((w) => ({
        key: w.key,
        type: w.type,
        participantId: w.userId,
        participantName: w.userName,
        programId: w.programId,
        programName: w.programName,
        week: w.week,
        streak: w.streak,
        at: w.at,
      })),
    })
  } catch (error) {
    handleError(res, error)
  }
}

/** Sends a normal 1:1 message about a win and removes the win from the feed. A win can be answered once. */
export async function replyToWin(req: Request, res: Response) {
  try {
    const coachId = req.user!.id
    const { winKey, participantId, programId } = req.body ?? {}
    const parsed = parseWinKey(winKey)
    if (!parsed || parsed.userId !== participantId || parsed.programId !== programId) {
      return res.status(400).json({ error: 'That win is not valid' })
    }
    const body = normalizeMessageBody(req.body?.body)
    const { program, enrollment } = await assertParticipantInProgram(coachId, parsed.userId, parsed.programId)

    const already = await query(`SELECT 1 FROM coach_win_replies WHERE coach_id = $1 AND win_key = $2`, [coachId, winKey])
    if (already.rows.length > 0) return res.status(409).json({ error: 'You already replied to this win' })

    const conversation = await getOrCreateConversation(program.id, enrollment.user_id)
    const message = await postMessage({ conversationId: conversation.id, senderId: coachId, body })
    await markWinReplied(coachId, winKey)
    res.status(201).json({ message, winKey })
  } catch (error) {
    handleError(res, error)
  }
}

/** Every member across the coach's programs, with compliance, flags and message dates. No payment details. */
export async function getMembers(req: Request, res: Response) {
  try {
    const coachId = req.user!.id
    const now = new Date()
    const programIds = await getAssignedProgramIds(coachId)
    const [roster, unreviewed, programs] = await Promise.all([
      loadRoster(programIds, now),
      loadUnreviewedCounts(programIds, coachId),
      programIds.length
        ? query(`SELECT id, slug, name FROM programs WHERE id = ANY($1::varchar[])`, [programIds])
        : Promise.resolve({ rows: [] as { id: string; slug: string; name: string }[] }),
    ])
    const programById = new Map<string, { id: string; slug: string; name: string }>(
      programs.rows.map((p: { id: string; slug: string; name: string }) => [p.id, p])
    )
    const places = placesFromRoster(roster)

    res.json({
      places: { used: places.used, limit: places.limit },
      programs: programIds.map((id) => programById.get(id)).filter(Boolean),
      members: roster.map((m) => ({
        participantId: m.userId,
        participantName: m.name,
        gender: m.gender,
        programId: m.programId,
        programSlug: programById.get(m.programId)?.slug ?? m.programId,
        programName: programById.get(m.programId)?.name ?? m.programId,
        enrolledAt: m.enrolledAt,
        stage: m.stage,
        quiet: m.quiet,
        batch: m.batch,
        frozenUntil: m.frozenUntil,
        currentWeek: m.currentWeek,
        expectedWeek: m.expectedWeek,
        totalWeeks: m.totalWeeks,
        weeks: m.weeks,
        flags: { red: m.flags.red, orange: m.flags.orange, reasons: m.flags.flags },
        openPainFlag: m.openPainFlag,
        daysSinceActivity: m.daysSinceActivity,
        lastActivityAt: m.lastActivityAt,
        lastCoachMessageAt: m.lastCoachMessageAt,
        lastMemberMessageAt: m.lastMemberMessageAt,
        waitingSince: m.waitingSince,
        unreviewedCount: unreviewed.get(`${m.programId}:${m.userId}`) ?? 0,
      })),
    })
  } catch (error) {
    handleError(res, error)
  }
}
