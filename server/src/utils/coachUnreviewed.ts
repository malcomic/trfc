import { query } from '../config/db.js'

/**
 * Finished sessions and check-ins this coach has not reviewed yet, counted per member.
 * Keys are "programId:userId".
 */
export async function loadUnreviewedCounts(programIds: string[], coachId: string): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  if (programIds.length === 0) return counts
  const result = await query(
    `SELECT program, participant_id, COUNT(*)::int AS cnt FROM (
       SELECT psp.program, psp.user_id AS participant_id
       FROM program_session_progress psp
       WHERE psp.program = ANY($1::varchar[]) AND psp.completed_at IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM coach_activity_reviews r
           WHERE r.coach_id = $2 AND r.participant_id = psp.user_id AND r.program_id = psp.program
             AND r.activity_type = 'session' AND r.week = psp.week AND r.day = psp.day
         )
       UNION ALL
       SELECT pc.program, pc.user_id AS participant_id
       FROM program_checkins pc
       WHERE pc.program = ANY($1::varchar[])
         AND NOT EXISTS (
           SELECT 1 FROM coach_activity_reviews r
           WHERE r.coach_id = $2 AND r.participant_id = pc.user_id AND r.program_id = pc.program
             AND r.activity_type = 'checkin' AND r.week = pc.week
         )
     ) x
     GROUP BY program, participant_id`,
    [programIds, coachId]
  )
  for (const r of result.rows as { program: string; participant_id: string; cnt: number }[]) {
    counts.set(`${r.program}:${r.participant_id}`, Number(r.cnt))
  }
  return counts
}
