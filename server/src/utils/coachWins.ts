import { query } from '../config/db.js'
import { STREAK_WEEKS, WINS_LIMIT, WIN_WINDOW_DAYS } from '../config/coaching.js'
import { plannedDays } from './coachCompliance.js'
import { getPublishedContent } from './programCatalog.js'
import type { ProgramContent } from '../types/programContent.js'

export type WinType = 'joined' | 'first_session' | 'checkin' | 'full_week' | 'streak' | 'finished'

export interface Win {
  /** Stable id, so replying to a win removes exactly that win. */
  key: string
  type: WinType
  userId: string
  userName: string
  programId: string
  programName: string
  week: number | null
  /** Check-ins in a row, for a streak win. */
  streak: number | null
  at: Date
}

export interface WinMember {
  userId: string
  userName: string
  programId: string
  programName: string
  enrolledAt: Date
  totalWeeks: number
  checkins: { week: number; at: Date }[]
  sessions: { week: number; day: number; at: Date }[]
  content: ProgramContent | null | undefined
}

const DAY_MS = 24 * 60 * 60 * 1000
const memberKey = (m: WinMember) => `${m.programId}:${m.userId}`

/** How many check-in weeks in a row end at the given week. */
function runEndingAt(weeks: Set<number>, week: number): number {
  let run = 0
  for (let w = week; weeks.has(w); w -= 1) run += 1
  return run
}

/**
 * Wins worth a message from the coach, built only from events we already store: joining, a first
 * session, a check-in, a full week of sessions, a check-in streak and finishing the program.
 */
export function buildWins(
  members: WinMember[],
  now: Date,
  replied: ReadonlySet<string> = new Set(),
  limit: number = WINS_LIMIT
): Win[] {
  const since = now.getTime() - WIN_WINDOW_DAYS * DAY_MS
  const wins: Win[] = []
  const push = (m: WinMember, type: WinType, at: Date, extra: { week?: number; streak?: number } = {}) => {
    if (at.getTime() < since || at.getTime() > now.getTime()) return
    const base = `${type}:${memberKey(m)}`
    const key = extra.week !== undefined ? `${base}:${extra.week}` : base
    if (replied.has(key)) return
    wins.push({
      key,
      type,
      userId: m.userId,
      userName: m.userName,
      programId: m.programId,
      programName: m.programName,
      week: extra.week ?? null,
      streak: extra.streak ?? null,
      at,
    })
  }

  for (const m of members) {
    push(m, 'joined', m.enrolledAt)

    const firstSession = m.sessions.reduce<Date | null>((best, s) => (!best || s.at < best ? s.at : best), null)
    if (firstSession) push(m, 'first_session', firstSession)

    const checkinWeeks = new Set(m.checkins.map((c) => c.week))
    for (const c of [...m.checkins].sort((a, b) => a.week - b.week)) {
      const run = runEndingAt(checkinWeeks, c.week)
      if (run >= STREAK_WEEKS) push(m, 'streak', c.at, { week: c.week, streak: run })
      else push(m, 'checkin', c.at, { week: c.week })
    }

    const doneByWeek = new Map<number, { days: Set<number>; last: Date }>()
    for (const s of m.sessions) {
      const entry = doneByWeek.get(s.week) ?? { days: new Set<number>(), last: s.at }
      entry.days.add(s.day)
      if (s.at > entry.last) entry.last = s.at
      doneByWeek.set(s.week, entry)
    }
    for (const [week, entry] of doneByWeek) {
      const planned = plannedDays(m.content, week)
      if (planned.length > 0 && planned.every((d) => entry.days.has(d))) {
        push(m, 'full_week', entry.last, { week })
      }
    }

    if (m.totalWeeks > 0 && checkinWeeks.size >= m.totalWeeks) {
      const finishedAt = m.checkins.reduce<Date | null>((best, c) => (!best || c.at > best ? c.at : best), null)
      if (finishedAt) push(m, 'finished', finishedAt)
    }
  }

  return wins.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit)
}

/** Wins from this coach's members in the last WIN_WINDOW_DAYS days that they have not replied to. */
export async function loadWins(programIds: string[], coachId: string, now: Date = new Date()): Promise<Win[]> {
  if (programIds.length === 0) return []
  const [enrollments, checkins, sessions, replies, programs] = await Promise.all([
    query(
      `SELECT pe.user_id, pe.program, pe.enrolled_at, u.name
       FROM program_enrollments pe JOIN users u ON u.id = pe.user_id
       WHERE pe.program = ANY($1::varchar[]) AND pe.status IN ('active', 'completed')`,
      [programIds]
    ),
    query(
      `SELECT user_id, program, week, submitted_at FROM program_checkins WHERE program = ANY($1::varchar[])`,
      [programIds]
    ),
    query(
      `SELECT user_id, program, week, day, completed_at FROM program_session_progress
       WHERE program = ANY($1::varchar[]) AND completed_at IS NOT NULL`,
      [programIds]
    ),
    query(`SELECT win_key FROM coach_win_replies WHERE coach_id = $1`, [coachId]),
    query(`SELECT id, name FROM programs WHERE id = ANY($1::varchar[])`, [programIds]),
  ])

  const programName = new Map<string, string>(programs.rows.map((r: { id: string; name: string }) => [r.id, r.name]))
  const contentBy = new Map<string, ProgramContent | null>()
  for (const id of programIds) contentBy.set(id, await getPublishedContent(id))

  const members = new Map<string, WinMember>()
  for (const r of enrollments.rows) {
    const content = contentBy.get(r.program)
    members.set(`${r.program}:${r.user_id}`, {
      userId: r.user_id,
      userName: r.name,
      programId: r.program,
      programName: programName.get(r.program) ?? r.program,
      enrolledAt: new Date(r.enrolled_at),
      totalWeeks: content?.weeks?.length ?? 0,
      checkins: [],
      sessions: [],
      content,
    })
  }
  for (const r of checkins.rows) {
    members.get(`${r.program}:${r.user_id}`)?.checkins.push({ week: Number(r.week), at: new Date(r.submitted_at) })
  }
  for (const r of sessions.rows) {
    members
      .get(`${r.program}:${r.user_id}`)
      ?.sessions.push({ week: Number(r.week), day: Number(r.day), at: new Date(r.completed_at) })
  }

  const replied = new Set<string>(replies.rows.map((r: { win_key: string }) => r.win_key))
  return buildWins([...members.values()], now, replied)
}

/** Marks a win as answered so it leaves the coach's feed. */
export async function markWinReplied(coachId: string, winKey: string): Promise<void> {
  await query(
    `INSERT INTO coach_win_replies (coach_id, win_key) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [coachId, winKey.slice(0, 160)]
  )
}

/** A win key has the form "type:programId:userId" with an optional ":week" on the end. */
export function parseWinKey(key: unknown): { type: WinType; programId: string; userId: string; week: number | null } | null {
  if (typeof key !== 'string' || key.length > 160) return null
  const parts = key.split(':')
  const [type, programId, userId, week] = parts
  const types: WinType[] = ['joined', 'first_session', 'checkin', 'full_week', 'streak', 'finished']
  if (!types.includes(type as WinType) || !programId || !userId || parts.length > 4 || parts.length < 3) return null
  if (week !== undefined && !/^\d+$/.test(week)) return null
  return { type: type as WinType, programId, userId, week: week !== undefined ? Number(week) : null }
}
