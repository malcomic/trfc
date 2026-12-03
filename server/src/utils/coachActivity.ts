import { query } from '../config/db.js'
import { ACTIVITY_CHART_WEEKS, SIGNIN_MIN_DAYS } from '../config/coaching.js'
import { loadActivityWeeks, loadLoggedSpan, type ActivityWeek } from './memberActivityLog.js'
import { addDays, daysBetween, parseDay } from './nairobiDate.js'

/** The Monday on or before a day. */
export function mondayOf(day: string): string {
  const date = parseDay(day)
  if (!date) throw new Error(`Invalid date: ${day}`)
  return addDays(day, -((date.getUTCDay() + 6) % 7))
}

/** The Mondays of the last `weeks` weeks, oldest first, ending with this week. */
export function weekStarts(today: string, weeks: number = ACTIVITY_CHART_WEEKS): string[] {
  const thisMonday = mondayOf(today)
  return Array.from({ length: weeks }, (_, i) => addDays(thisMonday, -7 * (weeks - 1 - i)))
}

export interface ActivityPoint {
  weekStart: string
  /** Sessions members finished that week. */
  workouts: number
  /** Distinct members who used the app. Meaningful only once sign-ins are shown. */
  signedInMembers: number
  /** Member-days: one per member per day they used the app. */
  activeDays: number
}

export interface ActivitySeries {
  weeks: ActivityPoint[]
  /** First day we have a sign-in log for, or null when there is none yet. */
  signInsSince: string | null
  /** True once the log covers enough days for the sign-ins line to mean something. */
  showSignIns: boolean
}

export function buildActivitySeries(
  starts: string[],
  workouts: Map<string, number>,
  signIns: ActivityWeek[],
  signInsSince: string | null,
  today: string
): ActivitySeries {
  const byWeek = new Map(signIns.map((w) => [w.weekStart, w]))
  return {
    weeks: starts.map((weekStart) => ({
      weekStart,
      workouts: workouts.get(weekStart) ?? 0,
      signedInMembers: byWeek.get(weekStart)?.members ?? 0,
      activeDays: byWeek.get(weekStart)?.activeDays ?? 0,
    })),
    signInsSince,
    showSignIns: !!signInsSince && daysBetween(signInsSince, today) >= SIGNIN_MIN_DAYS,
  }
}

/** Workouts, sign-ins and active days per week for a coach's members over the last eight Nairobi weeks. */
export async function loadActivitySeries(
  programIds: string[],
  userIds: string[],
  today: string
): Promise<ActivitySeries> {
  const starts = weekStarts(today)
  const from = starts[0]
  const to = addDays(starts[starts.length - 1], 6)
  const workouts = new Map<string, number>()

  if (programIds.length > 0 && userIds.length > 0) {
    const result = await query(
      `SELECT to_char(date_trunc('week', completed_at AT TIME ZONE 'Africa/Nairobi'), 'YYYY-MM-DD') AS week_start,
              COUNT(*)::int AS cnt
       FROM program_session_progress
       WHERE program = ANY($1::varchar[]) AND user_id = ANY($2::uuid[])
         AND completed_at IS NOT NULL
         AND completed_at >= ($3::date::timestamp AT TIME ZONE 'Africa/Nairobi')
       GROUP BY 1`,
      [programIds, userIds, from]
    )
    for (const r of result.rows as { week_start: string; cnt: number }[]) workouts.set(r.week_start, Number(r.cnt))
  }

  const [signIns, span] = await Promise.all([
    loadActivityWeeks(userIds, from, to),
    loadLoggedSpan(userIds, today),
  ])
  return buildActivitySeries(starts, workouts, signIns, span.firstDay, today)
}
