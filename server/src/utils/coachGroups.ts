import { query } from '../config/db.js'
import {
  COACH_WEEKLY_POSTS_TARGET,
  GROUP_MESSAGE_MAX_LENGTH,
  GROUP_QUIET_DAYS,
  GROUP_REACTIONS,
  type GroupReaction,
} from '../config/coaching.js'
import type { ProgramContent } from '../types/programContent.js'
import { getAssignedProgramIds } from './coachAccess.js'
import { loadRoster, type RosterMember } from './coachRoster.js'
import type { MemberStage } from './memberStage.js'
import { getPublishedContent } from './programCatalog.js'
import { UUID_PATTERN } from './progressEntry.js'

export type GroupGender = 'woman' | 'man'
export type PostingMode = 'everyone' | 'coaches_only'
export type GroupMessageKind = 'text' | 'week_sheet' | 'auto_win'
export type AutoPostWinType = 'first_session' | 'full_week' | 'streak' | 'finished'

export type AutoPostSettings = Record<AutoPostWinType, boolean>

export const DEFAULT_AUTO_POST_SETTINGS: AutoPostSettings = {
  first_session: true,
  full_week: true,
  streak: true,
  finished: true,
}

export class GroupError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export interface GroupRecord {
  id: string
  programId: string
  programSlug: string
  programName: string
  gender: GroupGender
  postingMode: PostingMode
  autoPostSettings: AutoPostSettings
  pinnedMessageId: string | null
  archivedAt: string | null
}

export interface ReactionSummary {
  emoji: GroupReaction
  count: number
  mine: boolean
}

export interface GroupMessageItem {
  id: string
  groupId: string
  senderId: string | null
  senderName: string | null
  senderRole: string | null
  kind: GroupMessageKind
  body: string
  meta: Record<string, unknown> | null
  removed: boolean
  createdAt: string
  reactions: ReactionSummary[]
}

export interface GroupQuietMember {
  userId: string
  name: string
  programSlug: string
  daysQuiet: number | null
}

export interface GroupStats {
  totalMembers: number
  activeMembers: number
  activeInGroupThisWeek: number
  quietMembers: GroupQuietMember[]
  coachPostsThisWeek: number
  coachWeeklyTarget: number
}

// ---------- Pure rules ----------

export function normalizeAutoPostSettings(raw: unknown): AutoPostSettings {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  return {
    first_session: typeof obj.first_session === 'boolean' ? obj.first_session : DEFAULT_AUTO_POST_SETTINGS.first_session,
    full_week: typeof obj.full_week === 'boolean' ? obj.full_week : DEFAULT_AUTO_POST_SETTINGS.full_week,
    streak: typeof obj.streak === 'boolean' ? obj.streak : DEFAULT_AUTO_POST_SETTINGS.streak,
    finished: typeof obj.finished === 'boolean' ? obj.finished : DEFAULT_AUTO_POST_SETTINGS.finished,
  }
}

export function validateGroupMessageBody(body: unknown): string {
  if (typeof body !== 'string' || !body.trim()) throw new GroupError('Write a message first', 400)
  const text = body.trim()
  if (text.length > GROUP_MESSAGE_MAX_LENGTH) {
    throw new GroupError(`Message must be ${GROUP_MESSAGE_MAX_LENGTH} characters or shorter`, 400)
  }
  return text
}

export function validateReactionEmoji(emoji: unknown): GroupReaction {
  if (typeof emoji !== 'string' || !(GROUP_REACTIONS as readonly string[]).includes(emoji)) {
    throw new GroupError('Unsupported reaction', 400)
  }
  return emoji as GroupReaction
}

export function canPostInGroup(input: {
  role: 'coach' | 'member'
  stage?: MemberStage | null
  postingMode: PostingMode
  archivedAt: string | null
}): { allowed: boolean; reason?: string } {
  if (input.archivedAt) return { allowed: false, reason: 'This group is archived and read only.' }
  if (input.role === 'coach') return { allowed: true }
  if (input.postingMode === 'coaches_only') return { allowed: false, reason: 'Only coaches can post in this group right now.' }
  if (input.stage === 'frozen') return { allowed: false, reason: 'Your program is frozen. You can keep reading while frozen.' }
  if (input.stage === 'finished') return { allowed: false, reason: 'You have finished this program. You can keep reading the group.' }
  if (input.stage === 'dropped') return { allowed: false, reason: 'You are no longer active in this group.' }
  return { allowed: true }
}

/** Start of the current Monday–Sunday week in Nairobi time (EAT, UTC+3). */
export function mondayOfNairobiWeek(now: Date = new Date()): Date {
  const eatMs = now.getTime() + 3 * 60 * 60 * 1000
  const eat = new Date(eatMs)
  const dow = (eat.getUTCDay() + 6) % 7 // 0 = Monday .. 6 = Sunday
  const mondayUtc = Date.UTC(eat.getUTCFullYear(), eat.getUTCMonth(), eat.getUTCDate() - dow, 0, 0, 0)
  return new Date(mondayUtc - 3 * 60 * 60 * 1000)
}

/** Builds the structured metadata and plain-text body for a "post this week's sheet" message. */
export function buildWeekSheetPayload(content: ProgramContent | null | undefined, week: number): {
  body: string
  meta: { week: number; title: string; summary: string; days: number }
} {
  if (!Number.isInteger(week) || week < 1) throw new GroupError('Week must be a positive whole number', 400)
  const found = content?.weeks?.find((w) => w.week === week)
  if (!found) throw new GroupError(`Week ${week} was not found in this program`, 404)
  const workoutDays = (found.days ?? []).filter((d) => d.kind !== 'rest').length
  const title = found.title?.trim() || `Week ${week}`
  const summary = `${workoutDays} planned workout${workoutDays === 1 ? '' : 's'} this week.`
  const body = `Week ${week} sheet: ${title}\n${summary}`
  return { body, meta: { week, title, summary, days: workoutDays } }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Pure calculation for the coach right-hand panel. */
export function computeGroupStats(input: {
  members: Pick<RosterMember, 'userId' | 'name' | 'stage' | 'enrolledAt'>[]
  programSlug: string
  lastGroupActivityByUser: Map<string, Date>
  activeThisWeekUserIds: Set<string>
  coachPostsThisWeek: number
  now?: Date
}): GroupStats {
  const now = input.now ?? new Date()
  const activeMembers = input.members.filter((m) => m.stage === 'active' || m.stage === 'registered')
  const quietMembers: GroupQuietMember[] = []

  for (const m of activeMembers) {
    const last = input.lastGroupActivityByUser.get(m.userId) ?? null
    const reference = last ?? m.enrolledAt
    const daysQuiet = Math.floor((now.getTime() - reference.getTime()) / DAY_MS)
    if (daysQuiet >= GROUP_QUIET_DAYS) {
      quietMembers.push({
        userId: m.userId,
        name: m.name,
        programSlug: input.programSlug,
        daysQuiet: last ? daysQuiet : null,
      })
    }
  }
  quietMembers.sort((a, b) => (b.daysQuiet ?? 9999) - (a.daysQuiet ?? 9999))

  const activeSet = new Set(activeMembers.map((m) => m.userId))
  let activeInGroupThisWeek = 0
  for (const id of input.activeThisWeekUserIds) {
    if (activeSet.has(id)) activeInGroupThisWeek += 1
  }

  return {
    totalMembers: input.members.length,
    activeMembers: activeMembers.length,
    activeInGroupThisWeek,
    quietMembers,
    coachPostsThisWeek: input.coachPostsThisWeek,
    coachWeeklyTarget: COACH_WEEKLY_POSTS_TARGET,
  }
}

// ---------- DB helpers ----------

function mapGroupRow(r: any): GroupRecord {
  return {
    id: r.id,
    programId: r.program_id,
    programSlug: r.program_slug,
    programName: r.program_name,
    gender: r.gender,
    postingMode: r.posting_mode,
    autoPostSettings: normalizeAutoPostSettings(r.auto_post_settings),
    pinnedMessageId: r.pinned_message_id ?? null,
    archivedAt: r.archived_at ? new Date(r.archived_at).toISOString() : null,
  }
}

/** Creates both women's and men's groups for a program if they do not exist yet. */
export async function ensureProgramGroups(programId: string): Promise<void> {
  await query(
    `INSERT INTO coach_groups (program_id, gender)
     VALUES ($1, 'woman'), ($1, 'man')
     ON CONFLICT (program_id, gender) DO NOTHING`,
    [programId]
  )
}

export async function getGroupById(groupId: string): Promise<GroupRecord | null> {
  if (!UUID_PATTERN.test(groupId)) return null
  const result = await query(
    `SELECT g.*, p.slug AS program_slug, p.name AS program_name
     FROM coach_groups g
     JOIN programs p ON p.id = g.program_id
     WHERE g.id = $1`,
    [groupId]
  )
  return result.rows[0] ? mapGroupRow(result.rows[0]) : null
}

export async function assertCoachGroupAccess(coachId: string, groupId: string): Promise<GroupRecord> {
  const group = await getGroupById(groupId)
  if (!group) throw new GroupError('Group not found', 404)
  const assigned = await query(
    `SELECT 1 FROM coach_program_assignments WHERE coach_id = $1 AND program_id = $2`,
    [coachId, group.programId]
  )
  if (assigned.rows.length === 0) throw new GroupError('You are not assigned to this group', 403)
  return group
}

export async function assertMemberGroupAccess(
  userId: string,
  groupId: string
): Promise<{ group: GroupRecord; stage: MemberStage }> {
  const group = await getGroupById(groupId)
  if (!group) throw new GroupError('Group not found', 404)
  const userRow = await query(`SELECT gender FROM users WHERE id = $1`, [userId])
  const gender = userRow.rows[0]?.gender as GroupGender | null | undefined
  if (!gender || gender !== group.gender) throw new GroupError('You are not in this group', 403)

  const roster = await loadRoster([group.programId])
  const member = roster.find((m) => m.userId === userId)
  if (!member || member.stage === 'dropped') throw new GroupError('You are not in this group', 403)
  return { group, stage: member.stage }
}

export async function findMemberGroupForProgram(
  userId: string,
  programKey: string
): Promise<{ group: GroupRecord | null; stage: MemberStage | null; needsGender: boolean }> {
  const userRow = await query(`SELECT gender FROM users WHERE id = $1`, [userId])
  const gender = (userRow.rows[0]?.gender ?? null) as GroupGender | null

  const prog = await query(`SELECT id FROM programs WHERE id = $1 OR slug = $1 LIMIT 1`, [programKey])
  const programId = prog.rows[0]?.id as string | undefined
  if (!programId) throw new GroupError('Program not found', 404)

  const roster = await loadRoster([programId])
  const member = roster.find((m) => m.userId === userId)
  if (!member || member.stage === 'dropped') throw new GroupError('You are not enrolled in this program', 403)
  if (!gender) return { group: null, stage: member.stage, needsGender: true }

  await ensureProgramGroups(programId)
  const found = await query(
    `SELECT g.*, p.slug AS program_slug, p.name AS program_name
     FROM coach_groups g
     JOIN programs p ON p.id = g.program_id
     WHERE g.program_id = $1 AND g.gender = $2`,
    [programId, gender]
  )
  return { group: found.rows[0] ? mapGroupRow(found.rows[0]) : null, stage: member.stage, needsGender: false }
}

async function loadReactionsByMessage(
  messageIds: string[],
  viewerId: string
): Promise<Map<string, ReactionSummary[]>> {
  const map = new Map<string, ReactionSummary[]>()
  if (messageIds.length === 0) return map
  const rows = await query(
    `SELECT message_id, emoji, COUNT(*)::int AS cnt, BOOL_OR(user_id = $2) AS mine
     FROM coach_group_reactions
     WHERE message_id = ANY($1::uuid[])
     GROUP BY message_id, emoji`,
    [messageIds, viewerId]
  )
  for (const r of rows.rows) {
    const list = map.get(r.message_id) ?? []
    list.push({ emoji: r.emoji as GroupReaction, count: Number(r.cnt), mine: Boolean(r.mine) })
    map.set(r.message_id, list)
  }
  return map
}

function mapMessageRow(r: any, reactions: ReactionSummary[]): GroupMessageItem {
  const removed = Boolean(r.removed_at)
  return {
    id: r.id,
    groupId: r.group_id,
    senderId: removed ? null : (r.sender_id ?? null),
    senderName: removed ? null : (r.sender_name ?? null),
    senderRole: removed ? null : (r.sender_role ?? null),
    kind: r.kind,
    body: removed ? 'Message removed by coach' : r.body,
    meta: removed ? null : (r.meta ?? null),
    removed,
    createdAt: new Date(r.created_at).toISOString(),
    reactions: removed ? [] : reactions,
  }
}

export async function loadSingleMessage(messageId: string, viewerId: string): Promise<GroupMessageItem | null> {
  const res = await query(
    `SELECT m.*, u.name AS sender_name, u.role AS sender_role
     FROM coach_group_messages m
     LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.id = $1`,
    [messageId]
  )
  if (!res.rows[0]) return null
  const reactions = await loadReactionsByMessage([messageId], viewerId)
  return mapMessageRow(res.rows[0], reactions.get(messageId) ?? [])
}

export async function loadGroupMessages(
  groupId: string,
  viewerId: string,
  opts: { before?: string; limit?: number } = {}
): Promise<GroupMessageItem[]> {
  const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 100)
  const params: unknown[] = [groupId, limit]
  let where = `m.group_id = $1`
  if (opts.before) {
    const dt = new Date(opts.before)
    if (!Number.isNaN(dt.getTime())) {
      params.push(dt.toISOString())
      where += ` AND m.created_at < $3`
    }
  }
  const rows = await query(
    `SELECT m.*, u.name AS sender_name, u.role AS sender_role
     FROM coach_group_messages m
     LEFT JOIN users u ON u.id = m.sender_id
     WHERE ${where}
     ORDER BY m.created_at DESC
     LIMIT $2`,
    params
  )
  const list = rows.rows.reverse()
  const reactions = await loadReactionsByMessage(
    list.map((r: any) => r.id),
    viewerId
  )
  return list.map((r: any) => mapMessageRow(r, reactions.get(r.id) ?? []))
}

export async function markGroupRead(groupId: string, userId: string): Promise<void> {
  await query(
    `INSERT INTO coach_group_reads (group_id, user_id, last_read_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (group_id, user_id) DO UPDATE SET last_read_at = NOW()`,
    [groupId, userId]
  )
}

export async function createGroupMessage(input: {
  groupId: string
  senderId: string | null
  kind: GroupMessageKind
  body: string
  meta?: Record<string, unknown> | null
}): Promise<GroupMessageItem> {
  const res = await query(
    `INSERT INTO coach_group_messages (group_id, sender_id, kind, body, meta)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [input.groupId, input.senderId, input.kind, input.body, input.meta ? JSON.stringify(input.meta) : null]
  )
  const msg = await loadSingleMessage(res.rows[0].id, input.senderId ?? '')
  return msg!
}

export async function pinGroupMessage(groupId: string, messageId: string | null): Promise<GroupMessageItem | null> {
  if (messageId !== null) {
    if (!UUID_PATTERN.test(messageId)) throw new GroupError('Message not found', 404)
    const found = await query(
      `SELECT id FROM coach_group_messages WHERE id = $1 AND group_id = $2 AND removed_at IS NULL`,
      [messageId, groupId]
    )
    if (!found.rows[0]) throw new GroupError('Message not found', 404)
  }
  await query(`UPDATE coach_groups SET pinned_message_id = $2, updated_at = NOW() WHERE id = $1`, [groupId, messageId])
  return messageId ? loadSingleMessage(messageId, '') : null
}

export async function removeGroupMessage(groupId: string, messageId: string, removedBy: string): Promise<void> {
  if (!UUID_PATTERN.test(messageId)) throw new GroupError('Message not found', 404)
  const updated = await query(
    `UPDATE coach_group_messages SET removed_at = NOW(), removed_by = $3
     WHERE id = $1 AND group_id = $2 AND removed_at IS NULL
     RETURNING id`,
    [messageId, groupId, removedBy]
  )
  if (!updated.rows[0]) throw new GroupError('Message not found', 404)
  await query(
    `UPDATE coach_groups SET pinned_message_id = NULL, updated_at = NOW() WHERE id = $1 AND pinned_message_id = $2`,
    [groupId, messageId]
  )
}

export async function updateGroupSettings(
  groupId: string,
  input: { postingMode?: PostingMode; autoPostSettings?: Partial<AutoPostSettings> }
): Promise<GroupRecord> {
  const existing = await getGroupById(groupId)
  if (!existing) throw new GroupError('Group not found', 404)
  const postingMode: PostingMode =
    input.postingMode === 'everyone' || input.postingMode === 'coaches_only' ? input.postingMode : existing.postingMode
  const autoPostSettings = normalizeAutoPostSettings({ ...existing.autoPostSettings, ...(input.autoPostSettings ?? {}) })
  await query(
    `UPDATE coach_groups SET posting_mode = $2, auto_post_settings = $3, updated_at = NOW() WHERE id = $1`,
    [groupId, postingMode, JSON.stringify(autoPostSettings)]
  )
  return (await getGroupById(groupId))!
}

export async function toggleGroupReaction(
  groupId: string,
  messageId: string,
  userId: string,
  emojiInput: unknown
): Promise<{ messageId: string; reactions: ReactionSummary[] }> {
  if (!UUID_PATTERN.test(messageId)) throw new GroupError('Message not found', 404)
  const emoji = validateReactionEmoji(emojiInput)
  const exists = await query(
    `SELECT id FROM coach_group_messages WHERE id = $1 AND group_id = $2 AND removed_at IS NULL`,
    [messageId, groupId]
  )
  if (!exists.rows[0]) throw new GroupError('Message not found', 404)

  const deleted = await query(
    `DELETE FROM coach_group_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3 RETURNING emoji`,
    [messageId, userId, emoji]
  )
  if (deleted.rows.length === 0) {
    await query(
      `INSERT INTO coach_group_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [messageId, userId, emoji]
    )
  }
  const reactions = (await loadReactionsByMessage([messageId], userId)).get(messageId) ?? []
  return { messageId, reactions }
}

export async function loadGroupStatsForCoach(group: GroupRecord, coachId: string): Promise<GroupStats> {
  const weekStart = mondayOfNairobiWeek()
  const [roster, activityRows, weekActivityRows, coachPostsRow] = await Promise.all([
    loadRoster([group.programId]),
    query(
      `SELECT user_id, MAX(at) AS last_at FROM (
         SELECT sender_id AS user_id, created_at AS at
         FROM coach_group_messages
         WHERE group_id = $1 AND sender_id IS NOT NULL AND removed_at IS NULL
         UNION ALL
         SELECT r.user_id, r.created_at AS at
         FROM coach_group_reactions r
         JOIN coach_group_messages m ON m.id = r.message_id
         WHERE m.group_id = $1
       ) t
       GROUP BY user_id`,
      [group.id]
    ),
    query(
      `SELECT DISTINCT user_id FROM (
         SELECT sender_id AS user_id
         FROM coach_group_messages
         WHERE group_id = $1 AND sender_id IS NOT NULL AND removed_at IS NULL AND created_at >= $2
         UNION ALL
         SELECT r.user_id
         FROM coach_group_reactions r
         JOIN coach_group_messages m ON m.id = r.message_id
         WHERE m.group_id = $1 AND r.created_at >= $2
       ) t`,
      [group.id, weekStart.toISOString()]
    ),
    query(
      `SELECT COUNT(*)::int AS cnt
       FROM coach_group_messages
       WHERE group_id = $1 AND sender_id = $2 AND removed_at IS NULL AND created_at >= $3`,
      [group.id, coachId, weekStart.toISOString()]
    ),
  ])

  const members = roster.filter((m) => m.gender === group.gender)
  const lastByUser = new Map<string, Date>()
  for (const r of activityRows.rows) lastByUser.set(r.user_id, new Date(r.last_at))
  const weekSet = new Set<string>(weekActivityRows.rows.map((r: any) => r.user_id))

  return computeGroupStats({
    members,
    programSlug: group.programSlug,
    lastGroupActivityByUser: lastByUser,
    activeThisWeekUserIds: weekSet,
    coachPostsThisWeek: Number(coachPostsRow.rows[0]?.cnt ?? 0),
  })
}

export interface CoachGroupListItem extends GroupRecord {
  memberCount: number
  activeCount: number
  unreadCount: number
  coachPostsThisWeek: number
  coachWeeklyTarget: number
  lastMessage: { body: string; createdAt: string; senderName: string | null } | null
}

export async function listCoachGroups(coachId: string): Promise<CoachGroupListItem[]> {
  const programIds = await getAssignedProgramIds(coachId)
  if (programIds.length === 0) return []
  for (const pid of programIds) await ensureProgramGroups(pid)

  const weekStart = mondayOfNairobiWeek()
  const [groupRows, roster, unreadRows, lastRows, coachPostRows] = await Promise.all([
    query(
      `SELECT g.*, p.slug AS program_slug, p.name AS program_name
       FROM coach_groups g
       JOIN programs p ON p.id = g.program_id
       WHERE g.program_id = ANY($1::varchar[])
       ORDER BY p.sort_order, p.name, g.gender`,
      [programIds]
    ),
    loadRoster(programIds),
    query(
      `SELECT g.id AS group_id, COUNT(m.id)::int AS unread
       FROM coach_groups g
       LEFT JOIN coach_group_reads r ON r.group_id = g.id AND r.user_id = $2
       LEFT JOIN coach_group_messages m
         ON m.group_id = g.id AND m.removed_at IS NULL
         AND (m.sender_id IS NULL OR m.sender_id <> $2)
         AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)
       WHERE g.program_id = ANY($1::varchar[])
       GROUP BY g.id`,
      [programIds, coachId]
    ),
    query(
      `SELECT DISTINCT ON (m.group_id) m.group_id, m.body, m.created_at, u.name AS sender_name
       FROM coach_group_messages m
       JOIN coach_groups g ON g.id = m.group_id
       LEFT JOIN users u ON u.id = m.sender_id
       WHERE g.program_id = ANY($1::varchar[]) AND m.removed_at IS NULL
       ORDER BY m.group_id, m.created_at DESC`,
      [programIds]
    ),
    query(
      `SELECT m.group_id, COUNT(*)::int AS cnt
       FROM coach_group_messages m
       JOIN coach_groups g ON g.id = m.group_id
       WHERE g.program_id = ANY($1::varchar[]) AND m.sender_id = $2 AND m.removed_at IS NULL AND m.created_at >= $3
       GROUP BY m.group_id`,
      [programIds, coachId, weekStart.toISOString()]
    ),
  ])

  const unreadBy = new Map<string, number>(unreadRows.rows.map((r: any) => [r.group_id, Number(r.unread)]))
  const lastBy = new Map<string, { body: string; createdAt: string; senderName: string | null }>(
    lastRows.rows.map((r: any) => [
      r.group_id,
      { body: r.body, createdAt: new Date(r.created_at).toISOString(), senderName: r.sender_name ?? null },
    ])
  )
  const postsBy = new Map<string, number>(coachPostRows.rows.map((r: any) => [r.group_id, Number(r.cnt)]))

  return groupRows.rows.map((r: any) => {
    const g = mapGroupRow(r)
    const members = roster.filter((m) => m.programId === g.programId && m.gender === g.gender)
    const active = members.filter((m) => m.stage === 'active' || m.stage === 'registered')
    return {
      ...g,
      memberCount: members.length,
      activeCount: active.length,
      unreadCount: unreadBy.get(g.id) ?? 0,
      coachPostsThisWeek: postsBy.get(g.id) ?? 0,
      coachWeeklyTarget: COACH_WEEKLY_POSTS_TARGET,
      lastMessage: lastBy.get(g.id) ?? null,
    }
  })
}

export interface MemberGroupSummary {
  id: string
  programId: string
  programSlug: string
  programName: string
  gender: GroupGender
  memberCount: number
  unreadCount: number
}

export async function listMemberGroups(userId: string): Promise<MemberGroupSummary[]> {
  const userRow = await query(`SELECT gender FROM users WHERE id = $1`, [userId])
  const gender = (userRow.rows[0]?.gender ?? null) as GroupGender | null
  if (!gender) return []

  const enrolled = await query(
    `SELECT program FROM program_enrollments WHERE user_id = $1 AND status IN ('active', 'completed')`,
    [userId]
  )
  const programIds = enrolled.rows.map((r: any) => r.program as string)
  if (programIds.length === 0) return []
  for (const pid of programIds) await ensureProgramGroups(pid)

  const [groupRows, countRows, unreadRows] = await Promise.all([
    query(
      `SELECT g.*, p.slug AS program_slug, p.name AS program_name
       FROM coach_groups g
       JOIN programs p ON p.id = g.program_id
       WHERE g.program_id = ANY($1::varchar[]) AND g.gender = $2
       ORDER BY p.sort_order, p.name`,
      [programIds, gender]
    ),
    query(
      `SELECT pe.program, COUNT(*)::int AS cnt
       FROM program_enrollments pe
       JOIN users u ON u.id = pe.user_id
       WHERE pe.program = ANY($1::varchar[]) AND pe.status = 'active' AND u.gender = $2
       GROUP BY pe.program`,
      [programIds, gender]
    ),
    query(
      `SELECT g.id AS group_id, COUNT(m.id)::int AS unread
       FROM coach_groups g
       LEFT JOIN coach_group_reads r ON r.group_id = g.id AND r.user_id = $3
       LEFT JOIN coach_group_messages m
         ON m.group_id = g.id AND m.removed_at IS NULL
         AND (m.sender_id IS NULL OR m.sender_id <> $3)
         AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)
       WHERE g.program_id = ANY($1::varchar[]) AND g.gender = $2
       GROUP BY g.id`,
      [programIds, gender, userId]
    ),
  ])

  const countBy = new Map<string, number>(countRows.rows.map((r: any) => [r.program, Number(r.cnt)]))
  const unreadBy = new Map<string, number>(unreadRows.rows.map((r: any) => [r.group_id, Number(r.unread)]))

  return groupRows.rows.map((r: any) => ({
    id: r.id,
    programId: r.program_id,
    programSlug: r.program_slug,
    programName: r.program_name,
    gender: r.gender,
    memberCount: countBy.get(r.program_id) ?? 0,
    unreadCount: unreadBy.get(r.id) ?? 0,
  }))
}

export async function buildWeekSheetForProgram(programId: string, week: number) {
  const content = await getPublishedContent(programId)
  return buildWeekSheetPayload(content, week)
}
