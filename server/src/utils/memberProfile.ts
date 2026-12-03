import { query } from '../config/db.js'
import { nairobiToday } from './nairobiDate.js'
import { loadEnrollmentState } from './programBatches.js'
import { freezeEligibility, isFrozenNow } from './programFreeze.js'
import { getTotalWeeks } from './programProgress.js'

export interface ProfileFacts {
  accessTier: string | null
  lastSignedInAt: string | null
  /** Finished sessions across every program. */
  totalWorkouts: number
  /** True when the member holds a place in another program they have not finished. */
  hasOtherActiveProgram: boolean
}

/** Account facts for the member page that the roster does not carry. */
export async function loadProfileFacts(userId: string, programId: string): Promise<ProfileFacts> {
  const [user, workouts, others] = await Promise.all([
    query(`SELECT access_tier, last_active_at FROM users WHERE id = $1`, [userId]),
    query(`SELECT COUNT(*)::int AS cnt FROM program_session_progress WHERE user_id = $1 AND completed_at IS NOT NULL`, [userId]),
    query(
      `SELECT pe.program,
              (SELECT COUNT(*)::int FROM program_checkins c WHERE c.user_id = pe.user_id AND c.program = pe.program) AS checkins
       FROM program_enrollments pe
       WHERE pe.user_id = $1 AND pe.program <> $2 AND pe.status = 'active'`,
      [userId, programId]
    ),
  ])

  let hasOtherActiveProgram = false
  for (const row of others.rows as { program: string; checkins: number }[]) {
    const total = await getTotalWeeks(row.program)
    if (total <= 0 || Number(row.checkins) < total) {
      hasOtherActiveProgram = true
      break
    }
  }

  const last = user.rows[0]?.last_active_at
  return {
    accessTier: user.rows[0]?.access_tier ?? null,
    lastSignedInAt: last ? new Date(last).toISOString() : null,
    totalWorkouts: Number(workouts.rows[0]?.cnt ?? 0),
    hasOtherActiveProgram,
  }
}

export interface FreezeStatus {
  used: boolean
  startsOn: string | null
  endsOn: string | null
  frozenNow: boolean
  /** The member could still use their one freeze. */
  available: boolean
}

/** The member's one freeze for this program, read only for the coach. */
export async function loadFreezeStatus(userId: string, programId: string, graduated: boolean): Promise<FreezeStatus> {
  const today = nairobiToday()
  const state = await loadEnrollmentState(userId, programId)
  const freeze = state?.freeze ?? null
  return {
    used: !!freeze,
    startsOn: freeze?.startsOn ?? null,
    endsOn: freeze?.endsOn ?? null,
    frozenNow: isFrozenNow(freeze, today),
    available: freezeEligibility(state, graduated, today).ok,
  }
}
