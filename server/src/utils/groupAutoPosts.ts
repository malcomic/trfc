import { query } from '../config/db.js'
import { STREAK_WEEKS } from '../config/coaching.js'
import { plannedDays } from './coachCompliance.js'
import {
  createGroupMessage,
  normalizeAutoPostSettings,
  type AutoPostWinType,
  type GroupMessageItem,
} from './coachGroups.js'
import { broadcastGroupEvent } from './groupWsHub.js'
import { getPublishedContent } from './programCatalog.js'

export function formatAutoWinText(input: {
  winType: AutoPostWinType
  memberName: string
  week?: number
  streak?: number
}): string {
  const first = input.memberName.trim().split(/\s+/)[0] || 'A member'
  switch (input.winType) {
    case 'first_session':
      return `${first} just finished their first workout! Give them a cheer.`
    case 'full_week':
      return `${first} completed every planned workout in Week ${input.week ?? ''}!`.trim()
    case 'streak':
      return `${first} hit a ${input.streak ?? STREAK_WEEKS}-week check-in streak!`
    case 'finished':
      return `${first} finished the whole program! Huge milestone.`
  }
}

export function buildWinKey(winType: AutoPostWinType, userId: string, week?: number): string {
  return week !== undefined ? `${winType}:${userId}:${week}` : `${winType}:${userId}`
}

async function postIfEnabled(input: {
  userId: string
  programId: string
  winType: AutoPostWinType
  week?: number
  streak?: number
}): Promise<GroupMessageItem | null> {
  const userRow = await query(`SELECT name, gender FROM users WHERE id = $1`, [input.userId])
  const user = userRow.rows[0]
  if (!user?.gender) return null

  const groupRow = await query(
    `SELECT id, auto_post_settings, archived_at FROM coach_groups WHERE program_id = $1 AND gender = $2`,
    [input.programId, user.gender]
  )
  const group = groupRow.rows[0]
  if (!group || group.archived_at) return null

  const settings = normalizeAutoPostSettings(group.auto_post_settings)
  if (!settings[input.winType]) return null

  const winKey = buildWinKey(input.winType, input.userId, input.week)
  const existing = await query(
    `SELECT 1 FROM coach_group_messages WHERE group_id = $1 AND kind = 'auto_win' AND meta->>'winKey' = $2 LIMIT 1`,
    [group.id, winKey]
  )
  if (existing.rows.length > 0) return null

  const body = formatAutoWinText({
    winType: input.winType,
    memberName: user.name || 'A member',
    week: input.week,
    streak: input.streak,
  })
  const message = await createGroupMessage({
    groupId: group.id,
    senderId: null,
    kind: 'auto_win',
    body,
    meta: {
      winKey,
      winType: input.winType,
      userId: input.userId,
      week: input.week ?? null,
      streak: input.streak ?? null,
    },
  })
  broadcastGroupEvent(group.id, { type: 'message:new', message })
  return message
}

/** Called best-effort after a member marks a workout session done. */
export async function maybePostSessionWins(userId: string, programId: string, week: number): Promise<void> {
  try {
    const doneRows = await query(
      `SELECT week, day FROM program_session_progress
       WHERE user_id = $1 AND program = $2 AND completed_at IS NOT NULL`,
      [userId, programId]
    )
    const done = doneRows.rows as { week: number; day: number }[]
    if (done.length === 1) {
      await postIfEnabled({ userId, programId, winType: 'first_session' })
    }
    const content = await getPublishedContent(programId)
    const planned = plannedDays(content, week)
    if (planned.length > 0) {
      const doneDays = new Set(done.filter((d) => Number(d.week) === week).map((d) => Number(d.day)))
      if (planned.every((day) => doneDays.has(day))) {
        await postIfEnabled({ userId, programId, winType: 'full_week', week })
      }
    }
  } catch (error) {
    console.error('Group session auto-post failed:', error)
  }
}

/** Called best-effort after a member submits a weekly check-in. */
export async function maybePostCheckinWins(
  userId: string,
  programId: string,
  week: number,
  totalWeeks: number,
  graduated: boolean
): Promise<void> {
  try {
    if (graduated) {
      await postIfEnabled({ userId, programId, winType: 'finished' })
      return
    }
    const rows = await query(`SELECT week FROM program_checkins WHERE user_id = $1 AND program = $2`, [userId, programId])
    const weeks = new Set<number>(rows.rows.map((r: any) => Number(r.week)))
    let run = 0
    for (let w = week; weeks.has(w); w -= 1) run += 1
    if (run >= STREAK_WEEKS && totalWeeks >= STREAK_WEEKS) {
      await postIfEnabled({ userId, programId, winType: 'streak', week, streak: run })
    }
  } catch (error) {
    console.error('Group check-in auto-post failed:', error)
  }
}

async function postToBothGenderGroups(
  programId: string,
  body: string,
  meta: Record<string, unknown>
): Promise<number> {
  const groups = await query(
    `SELECT id FROM coach_groups WHERE program_id = $1 AND archived_at IS NULL`,
    [programId]
  )
  let posted = 0
  for (const g of groups.rows as { id: string }[]) {
    const message = await createGroupMessage({
      groupId: g.id,
      senderId: null,
      kind: 'text',
      body,
      meta,
    })
    broadcastGroupEvent(g.id, { type: 'message:new', message })
    posted += 1
  }
  return posted
}

/** Reminder in both gender group chats for a Sunday occurrence. Deduped by caller via claimSundayReminder. */
export async function postSundayReminder(input: {
  programId: string
  occurrenceId: string
  stage: 'saturday_eve' | 'hour_before'
  callWhen: string
  zoomLink: string
}): Promise<number> {
  const body =
    input.stage === 'saturday_eve'
      ? `Sunday check-in reminder: we meet tomorrow at ${input.callWhen}. Join here: ${input.zoomLink}`
      : `Sunday check-in starts in one hour (${input.callWhen}). Join here: ${input.zoomLink}`
  try {
    return await postToBothGenderGroups(input.programId, body, {
      sundayReminder: input.stage,
      occurrenceId: input.occurrenceId,
    })
  } catch (error) {
    console.error('Sunday reminder group post failed:', error)
    return 0
  }
}

/** Recap + optional recording for members who missed. Posted to both gender groups. */
export async function postSundayRecap(input: {
  programId: string
  occurrenceId: string
  message: string
  recordingUrl: string | null
}): Promise<number> {
  const parts = [`Sunday check-in recap: ${input.message.trim()}`]
  if (input.recordingUrl) parts.push(`Recording: ${input.recordingUrl}`)
  try {
    return await postToBothGenderGroups(input.programId, parts.join('\n'), {
      sundayRecap: true,
      occurrenceId: input.occurrenceId,
    })
  } catch (error) {
    console.error('Sunday recap group post failed:', error)
    return 0
  }
}
