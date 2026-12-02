import { query } from '../config/db.js'
import { FREEZE_DAYS } from '../config/coaching.js'
import { addDays, nairobiToday } from './nairobiDate.js'
import { loadEnrollmentState, type EnrollmentState, type FreezeInfo } from './programBatches.js'

export type FreezeBlock = 'not_enrolled' | 'finished' | 'already_used' | 'not_started'

export type FreezeEligibility = { ok: true } | { ok: false; reason: FreezeBlock; message: string }

const MESSAGES: Record<FreezeBlock, string> = {
  not_enrolled: 'Join this program first',
  finished: 'You have finished this program',
  already_used: 'You have already used your freeze for this program',
  not_started: 'You can freeze once your batch has started',
}

function block(reason: FreezeBlock): FreezeEligibility {
  return { ok: false, reason, message: MESSAGES[reason] }
}

export function isFrozenNow(freeze: FreezeInfo | null | undefined, today: string): boolean {
  return !!freeze && freeze.startsOn <= today && today < freeze.endsOn
}

/** A member may freeze their own program once, for one whole week. Coaches cannot freeze for them. */
export function freezeEligibility(
  state: Pick<EnrollmentState, 'status' | 'batch' | 'freeze'> | null,
  graduated: boolean,
  today: string
): FreezeEligibility {
  if (!state || state.status === 'dropped') return block('not_enrolled')
  if (state.status === 'completed' || graduated) return block('finished')
  if (state.freeze) return block('already_used')
  if (state.batch && today < state.batch.startDate) return block('not_started')
  return { ok: true }
}

export function freezeWindow(today: string): FreezeInfo {
  return { startsOn: today, endsOn: addDays(today, FREEZE_DAYS) }
}

export class FreezeError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

/** Starts the freeze today. The unique key on the enrolment stops a second freeze, even in a race. */
export async function createFreeze(
  userId: string,
  programId: string,
  graduated: boolean,
  today: string = nairobiToday()
): Promise<FreezeInfo> {
  const state = await loadEnrollmentState(userId, programId)
  const check = freezeEligibility(state, graduated, today)
  if (!check.ok) throw new FreezeError(check.message, check.reason === 'not_enrolled' ? 403 : 409)
  const window = freezeWindow(today)
  const inserted = await query(
    `INSERT INTO program_freezes (enrollment_id, user_id, program, starts_on, ends_on)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (enrollment_id) DO NOTHING
     RETURNING id`,
    [(state as EnrollmentState).enrollmentId, userId, programId, window.startsOn, window.endsOn]
  )
  if (!inserted.rows[0]) throw new FreezeError(MESSAGES.already_used, 409)
  return window
}
