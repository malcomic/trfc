import { query } from '../config/db.js'
import { nairobiToday } from './nairobiDate.js'

// Per-process memo: one write per member per day. The primary key covers other processes.
const lastLogged = new Map<string, string>()

/** Records that a member used the app today (Nairobi time). Never throws. */
export async function logActivityDay(userId: string | undefined, now: Date = new Date()): Promise<void> {
  if (!userId) return
  const day = nairobiToday(now)
  if (lastLogged.get(userId) === day) return
  lastLogged.set(userId, day)
  try {
    await query(`INSERT INTO member_activity_days (user_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, day])
  } catch (error) {
    lastLogged.delete(userId)
    console.error(`Failed to log activity day for user ${userId}:`, error)
  }
}

export function resetActivityLogCache() {
  lastLogged.clear()
}

export interface ActivityWeek {
  /** Monday of the week, 'YYYY-MM-DD'. */
  weekStart: string
  /** Distinct members who used the app that week. */
  members: number
  /** Member-days in the week (one per member per day). */
  activeDays: number
}

/** Days we have been logging for the given members, oldest first. Used to decide whether to show the sign-ins line. */
export async function loadLoggedSpan(userIds: string[], today: string): Promise<{ firstDay: string | null }> {
  if (userIds.length === 0) return { firstDay: null }
  const result = await query(
    `SELECT to_char(MIN(day), 'YYYY-MM-DD') AS first_day FROM member_activity_days WHERE user_id = ANY($1::uuid[]) AND day <= $2`,
    [userIds, today]
  )
  return { firstDay: (result.rows[0]?.first_day as string | null) ?? null }
}

/** Sign-ins per Monday-based week for the given members between two days (inclusive). */
export async function loadActivityWeeks(userIds: string[], from: string, to: string): Promise<ActivityWeek[]> {
  if (userIds.length === 0) return []
  const result = await query(
    `SELECT to_char(date_trunc('week', day::timestamp), 'YYYY-MM-DD') AS week_start,
            COUNT(DISTINCT user_id)::int AS members,
            COUNT(*)::int AS active_days
     FROM member_activity_days
     WHERE user_id = ANY($1::uuid[]) AND day BETWEEN $2 AND $3
     GROUP BY 1 ORDER BY 1`,
    [userIds, from, to]
  )
  return result.rows.map((r: { week_start: string; members: number; active_days: number }) => ({
    weekStart: r.week_start,
    members: Number(r.members),
    activeDays: Number(r.active_days),
  }))
}
