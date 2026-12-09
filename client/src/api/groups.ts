import api from './index'

export type GroupGender = 'woman' | 'man'
export type PostingMode = 'everyone' | 'coaches_only'
export type GroupMessageKind = 'text' | 'week_sheet' | 'auto_win'
export type AutoPostWinType = 'first_session' | 'full_week' | 'streak' | 'finished'
export type GroupReaction = 'clap' | 'fire' | 'muscle' | 'heart'

export const GROUP_REACTIONS: { code: GroupReaction; label: string }[] = [
  { code: 'clap', label: 'Clap' },
  { code: 'fire', label: 'Fire' },
  { code: 'muscle', label: 'Strong' },
  { code: 'heart', label: 'Heart' },
]

export const AUTO_POST_LABELS: Record<AutoPostWinType, string> = {
  first_session: 'First workout done',
  full_week: 'Full week of workouts',
  streak: '3+ week check-in streak',
  finished: 'Finished the program',
}

export type AutoPostSettings = Record<AutoPostWinType, boolean>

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

export interface CoachGroupListItem extends GroupRecord {
  memberCount: number
  activeCount: number
  unreadCount: number
  coachPostsThisWeek: number
  coachWeeklyTarget: number
  lastMessage: { body: string; createdAt: string; senderName: string | null } | null
}

export interface CoachGroupsResponse {
  groups: CoachGroupListItem[]
  places: { used: number; limit: number }
  totalUnread: number
}

export interface CoachGroupDetailResponse {
  group: GroupRecord
  pinnedMessage: GroupMessageItem | null
  stats: GroupStats
  weeks: { week: number; title: string }[]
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

export interface MemberProgramGroupResponse {
  group: GroupRecord | null
  needsGender: boolean
  pinnedMessage?: GroupMessageItem | null
  canPost: boolean
  readOnlyReason: string | null
}

// ---------- Pure helpers ----------

export function groupTitle(programName: string, gender: GroupGender): string {
  return `${programName} · ${gender === 'woman' ? 'Women' : 'Men'}`
}

export function applyReactionUpdate(
  messages: GroupMessageItem[],
  messageId: string,
  incoming: { emoji: GroupReaction; count: number; mine?: boolean }[],
  preserveMine = false
): GroupMessageItem[] {
  return messages.map((m) => {
    if (m.id !== messageId) return m
    const prevMine = new Map(m.reactions.map((r) => [r.emoji, r.mine]))
    return {
      ...m,
      reactions: incoming.map((r) => ({
        emoji: r.emoji,
        count: r.count,
        mine: preserveMine ? (prevMine.get(r.emoji) ?? false) : Boolean(r.mine),
      })),
    }
  })
}

export function appendUniqueMessage(messages: GroupMessageItem[], next: GroupMessageItem): GroupMessageItem[] {
  if (messages.some((m) => m.id === next.id)) return messages
  return [...messages, next]
}

export function markMessageRemoved(messages: GroupMessageItem[], messageId: string): GroupMessageItem[] {
  return messages.map((m) =>
    m.id === messageId
      ? { ...m, removed: true, senderId: null, senderName: null, senderRole: null, body: 'Message removed by coach', meta: null, reactions: [] }
      : m
  )
}

export function formatQuietDays(daysQuiet: number | null): string {
  return daysQuiet === null ? 'Never posted' : `${daysQuiet}d quiet`
}

// ---------- Coach API ----------

export async function getCoachGroups(): Promise<CoachGroupsResponse> {
  return (await api.get<CoachGroupsResponse>('/coaches/me/groups')).data
}

export async function getCoachGroupDetail(groupId: string): Promise<CoachGroupDetailResponse> {
  return (await api.get<CoachGroupDetailResponse>(`/coaches/me/groups/${encodeURIComponent(groupId)}`)).data
}

export async function getCoachGroupMessages(groupId: string, before?: string): Promise<GroupMessageItem[]> {
  const params = before ? { before } : undefined
  return (await api.get<{ messages: GroupMessageItem[] }>(`/coaches/me/groups/${encodeURIComponent(groupId)}/messages`, { params })).data.messages
}

export async function postCoachGroupMessage(
  groupId: string,
  payload: { body?: string; kind?: 'text' | 'week_sheet'; week?: number }
): Promise<GroupMessageItem> {
  return (await api.post<{ message: GroupMessageItem }>(`/coaches/me/groups/${encodeURIComponent(groupId)}/messages`, payload)).data.message
}

export async function pinCoachGroupMessage(groupId: string, messageId: string | null): Promise<GroupMessageItem | null> {
  return (await api.put<{ pinnedMessage: GroupMessageItem | null }>(`/coaches/me/groups/${encodeURIComponent(groupId)}/pin`, { messageId })).data.pinnedMessage
}

export async function deleteCoachGroupMessage(groupId: string, messageId: string): Promise<void> {
  await api.delete(`/coaches/me/groups/${encodeURIComponent(groupId)}/messages/${encodeURIComponent(messageId)}`)
}

export async function updateCoachGroupSettings(
  groupId: string,
  payload: { postingMode?: PostingMode; autoPostSettings?: Partial<AutoPostSettings> }
): Promise<GroupRecord> {
  return (await api.put<{ group: GroupRecord }>(`/coaches/me/groups/${encodeURIComponent(groupId)}/settings`, payload)).data.group
}

export async function toggleCoachGroupReaction(
  groupId: string,
  messageId: string,
  emoji: GroupReaction
): Promise<{ messageId: string; reactions: ReactionSummary[] }> {
  return (
    await api.post<{ messageId: string; reactions: ReactionSummary[] }>(
      `/coaches/me/groups/${encodeURIComponent(groupId)}/messages/${encodeURIComponent(messageId)}/reactions`,
      { emoji }
    )
  ).data
}

// ---------- Member API ----------

export async function getMyGroups(): Promise<MemberGroupSummary[]> {
  return (await api.get<{ groups: MemberGroupSummary[] }>('/programs/groups/mine')).data.groups
}

export async function getProgramGroup(program: string): Promise<MemberProgramGroupResponse> {
  return (await api.get<MemberProgramGroupResponse>(`/programs/${encodeURIComponent(program)}/group`)).data
}

export async function getProgramGroupMessages(program: string, before?: string): Promise<GroupMessageItem[]> {
  const params = before ? { before } : undefined
  return (await api.get<{ messages: GroupMessageItem[] }>(`/programs/${encodeURIComponent(program)}/group/messages`, { params })).data.messages
}

export async function postProgramGroupMessage(program: string, body: string): Promise<GroupMessageItem> {
  return (await api.post<{ message: GroupMessageItem }>(`/programs/${encodeURIComponent(program)}/group/messages`, { body })).data.message
}

export async function toggleProgramGroupReaction(
  program: string,
  messageId: string,
  emoji: GroupReaction
): Promise<{ messageId: string; reactions: ReactionSummary[] }> {
  return (
    await api.post<{ messageId: string; reactions: ReactionSummary[] }>(
      `/programs/${encodeURIComponent(program)}/group/messages/${encodeURIComponent(messageId)}/reactions`,
      { emoji }
    )
  ).data
}
