import { query } from '../config/db.js'
import { COACH_MEMBER_LIMIT } from '../config/coaching.js'
import { getAssignedCoach } from './coachAccess.js'
import { countCoachPlaces } from './coachRoster.js'
import { GenderRequiredError, resolveMemberGender, type Gender } from './gender.js'
import { nairobiToday } from './nairobiDate.js'
import { getBatchFill, resolveJoinBatch, type BatchInfo } from './programBatches.js'

export type JoinErrorCode = 'GENDER_REQUIRED' | 'ENROLMENT_CLOSED' | 'COACH_FULL' | 'BATCH_FULL'

export class JoinError extends Error {
  constructor(
    public code: JoinErrorCode,
    message: string,
    public status: number,
    public extra: Record<string, unknown> = {}
  ) {
    super(message)
  }
}

export interface JoinPlan {
  gender: Gender | null
  /** The batch the member lands in, or null for rolling enrolment. */
  batch: BatchInfo | null
  /** True when the member is already enrolled, so nothing changes. */
  alreadyEnrolled: boolean
}

export function batchSummary(batch: BatchInfo | null) {
  return batch
    ? { id: batch.id, name: batch.name, startDate: batch.startDate, enrolClosesOn: batch.enrolClosesOn }
    : null
}

/**
 * Everything that must be true before someone joins a program: a known gender, an open batch
 * (when the program has batches) and a free place with the coach. Existing members pass straight through.
 * Throws JoinError, or GenderRequiredError which carries the same code.
 */
export async function planJoin(input: {
  userId: string
  programId: string
  gender?: unknown
  quizAnswers?: unknown
  today?: string
}): Promise<JoinPlan> {
  const { userId, programId } = input
  const today = input.today ?? nairobiToday()

  const existing = await query(
    `SELECT e.status, e.batch_id FROM program_enrollments e WHERE e.user_id = $1 AND e.program = $2`,
    [userId, programId]
  )
  if (existing.rows[0]?.status === 'active') {
    return { gender: null, batch: null, alreadyEnrolled: true }
  }

  const gender = await resolveMemberGender(userId, input.gender, input.quizAnswers)
  if (!gender) throw new GenderRequiredError()

  const join = await resolveJoinBatch(programId, today)
  if (join.mode === 'closed') {
    throw new JoinError('ENROLMENT_CLOSED', 'Enrolment for this program is closed right now.', 409, {
      nextBatch: batchSummary(join.next),
    })
  }

  if (join.mode === 'batch') {
    const fill = await getBatchFill(join.batch)
    if (fill.full) {
      throw new JoinError('BATCH_FULL', 'This batch is full right now.', 409, { fill })
    }
  }

  const coach = await getAssignedCoach(programId)
  if (coach) {
    const places = await countCoachPlaces(coach.userId)
    if (places.used >= COACH_MEMBER_LIMIT) {
      throw new JoinError('COACH_FULL', 'This program is full right now. Please check back soon.', 409)
    }
  }

  return { gender, batch: join.mode === 'batch' ? join.batch : null, alreadyEnrolled: false }
}

/** Sends the response for a join failure; returns false when the error is not one of ours. */
export function sendJoinError(
  res: { status: (code: number) => { json: (body: unknown) => unknown } },
  error: unknown
): boolean {
  if (error instanceof GenderRequiredError) {
    res.status(error.status).json({ error: error.message, code: error.code })
    return true
  }
  if (error instanceof JoinError) {
    res.status(error.status).json({ error: error.message, code: error.code, ...error.extra })
    return true
  }
  return false
}
