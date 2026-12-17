import api from './index'
import type { CheckpointStatus, ProgressEntry } from './memberProgress'

export type ReviewStatus = 'reviewed' | 'needs_clarification' | 'flagged'
export type ReviewActivityType = 'session' | 'checkin'
export type EngagementStatus = 'on_track' | 'needs_attention' | 'inactive' | 'completed'

export type MemberStage = 'registered' | 'active' | 'frozen' | 'finished' | 'dropped'
export type MemberGender = 'woman' | 'man'

export const STAGE_LABELS: Record<MemberStage, string> = {
  registered: 'Registered',
  active: 'Active',
  frozen: 'Frozen',
  finished: 'Finished',
  dropped: 'Dropped',
}

export const GENDER_LABELS: Record<MemberGender, string> = { woman: 'Women', man: 'Men' }

export type WeekState = 'done' | 'partial' | 'missed' | 'current' | 'frozen' | 'not_open'

export interface WeekCell {
  week: number
  /** Sessions planned for the week, rest days left out. */
  planned: number
  done: number
  checkedIn: boolean
  state: WeekState
}

export type FlagLevel = 'red' | 'orange'
export type FlagCode =
  | 'dropped'
  | 'missed_checkins'
  | 'pain_flag'
  | 'reply_overdue'
  | 'quiet'
  | 'behind'
  | 'low_sessions'
  | 'not_messaged'

export interface MemberFlagReason {
  level: FlagLevel
  code: FlagCode
}

export interface MemberFlagSummary {
  red: number
  orange: number
  reasons: MemberFlagReason[]
}

export const FLAG_LABELS: Record<FlagCode, string> = {
  dropped: 'Dropped out',
  missed_checkins: 'No check-in for two weeks in a row',
  pain_flag: 'Pain or injury flag is open',
  reply_overdue: 'Message waiting for a reply over 6 hours',
  quiet: 'Quiet for 7 days or more',
  behind: 'Behind the calendar by a week or more',
  low_sessions: 'Under half the sessions last week',
  not_messaged: 'You have not messaged in 7 days',
}

export const WEEK_STATE_LABELS: Record<WeekState, string> = {
  done: 'Done',
  partial: 'Partly done',
  missed: 'Missed',
  current: 'This week',
  frozen: 'Frozen',
  not_open: 'Not open yet',
}

export type PainFlagStatus = 'open' | 'handled'

export interface PainFlagItem {
  id: string
  programId: string
  programName: string | null
  coachNote: string | null
  status: PainFlagStatus
  createdAt: string
  handledAt: string | null
}

export interface CoachBatchRef {
  id: string
  name: string
  startDate: string
  graduationDate: string | null
  enrolClosesOn?: string
  openWeek?: number | null
  nextWeekOpensOn?: string | null
  weekOpens?: string[]
}

export interface CoachPlaces {
  used: number
  limit: number
}

export const ENGAGEMENT_STATUS_LABELS: Record<EngagementStatus, string> = {
  on_track: 'On Track',
  needs_attention: 'Needs Attention',
  inactive: 'Inactive',
  completed: 'Completed',
}

export const ENGAGEMENT_REASON_LABELS: Record<string, string> = {
  completed: 'Program completed',
  inactive_14d: 'No activity in 14+ days',
  calendar_lag: 'Behind calendar pace',
  missed_sessions: 'Missed sessions from earlier weeks',
  stuck_start: 'Enrolled but no sessions started',
  quiet_7d: 'Quiet for 7+ days',
}

export interface CoachMe {
  id: string
  name: string
  email: string
  phone: string | null
  status: string
  activatedAt: string
  applicationId: string | null
  assignedProgramCount: number
  assignedProgramIds: string[]
}

export interface CoachProgramSummary {
  id: string
  slug: string
  name: string
  status: string
  assignedAt: string
  enrolledCount: number
  /** Places this program uses out of the coach's limit. */
  placesUsed?: number
  counts?: {
    byGender: { woman: number; man: number; unknown: number }
    quiet: number
    byStage?: Record<MemberStage, number>
  }
  currentBatch?: (CoachBatchRef & { enrolClosesOn: string }) | null
  nextBatch?: (CoachBatchRef & { enrolClosesOn: string }) | null
}

export interface CoachRosterParticipant {
  id: string
  name: string
  gender?: MemberGender | null
  stage?: MemberStage
  /** Active, but nothing sent for 7 days or more. */
  quiet?: boolean
  batch?: CoachBatchRef | null
  frozenUntil?: string | null
  lastCoachMessageAt?: string | null
  lastMemberMessageAt?: string | null
  enrolledAt: string
  status: string
  currentWeek: number
  totalWeeks: number
  sessionsDone: number
  checkinsDone: number
  graduated: boolean
  unreviewedCount: number
  engagementStatus: EngagementStatus
  daysSinceActivity: number
  expectedWeek: number
  lastActivityAt: string
  engagementReasons: string[]
  openPainFlag?: boolean
  flags?: MemberFlagSummary
  weeks?: WeekCell[]
}

export interface CoachProgramDetail {
  id: string
  slug: string
  name: string
  status: string
  description: string | null
  objectives: string[]
  durationLabel: string | null
  totalWeeks: number
  enrolledCount: number
  counts?: {
    byStage: Record<MemberStage, number>
    byGender: { woman: number; man: number; unknown: number }
    quiet: number
  }
  places?: CoachPlaces & { inThisProgram: number }
  currentBatch?: CoachBatchRef | null
  nextBatch?: CoachBatchRef | null
  groups?: Array<{ id: string; gender: string }>
  weeksPreview?: Array<{ week: number; title: string; dayCount: number }>
  note?: { body: string; updatedAt: string }
  sunday?: {
    zoomLinkSet: boolean
    enabled: boolean
    nextOccurrence: SundayOccurrence | null
  }
  participants: CoachRosterParticipant[]
}

export interface CoachReview {
  id: string
  activityType: ReviewActivityType
  week: number
  day: number | null
  status: ReviewStatus
  note: string | null
  reviewedAt: string
  updatedAt: string
}

export interface CoachFeedbackItem {
  id: string
  body: string
  relatedReviewId: string | null
  createdAt: string
}

export interface EngagementAttentionItem {
  participantId: string
  participantName: string
  programId: string
  programSlug: string
  programName: string
  engagementStatus: EngagementStatus
  daysSinceActivity: number
  currentWeek: number
  totalWeeks: number
  reasons: string[]
  lastActivityAt: string
}

export type MemberTagCode = 'program_expired' | 'not_signed_in' | 'not_messaged' | 'not_responded'
export type PhaseWarning = 'ending' | 'expired' | null

export interface MemberTag {
  code: MemberTagCode
  label: string
}

export interface MemberBadge {
  code: string
  label: string
}

export interface MemberProfileSummary {
  accessTier: string | null
  totalWorkouts: number
  lastSignedInAt: string | null
  lastMessageSentAt: string | null
  lastMessageReceivedAt: string | null
  badges: MemberBadge[]
}

export interface MemberFreezeStatus {
  used: boolean
  startsOn: string | null
  endsOn: string | null
  frozenNow: boolean
  available: boolean
}

export interface FinderLine {
  label: string
  value: string
}

export interface CoachNote {
  id: string
  body: string
  createdAt: string
  updatedAt: string
}

export interface CoachParticipantDetail {
  id: string
  name: string
  profile?: MemberProfileSummary
  tags?: MemberTag[]
  phaseWarning?: PhaseWarning
  freezeStatus?: MemberFreezeStatus
  finder?: FinderLine[]
  gender?: MemberGender | null
  stage?: MemberStage | null
  quiet?: boolean
  batch?: CoachBatchRef | null
  frozenUntil?: string | null
  program: { id: string; slug: string; name: string }
  enrolledAt: string
  enrollmentStatus: string
  engagementStatus: EngagementStatus
  daysSinceActivity: number
  expectedWeek: number
  lastActivityAt: string
  engagementReasons: string[]
  progress: {
    currentWeek: number
    totalWeeks: number
    completed: { week: number; day: number; rounds_done: number; done: boolean }[]
    checkedInWeeks: number[]
    graduated: boolean
  }
  completedActivities: {
    week: number
    day: number
    rounds_done: number
    done: boolean
    reviewStatus: ReviewStatus | null
    reviewNote: string | null
    reviewId: string | null
  }[]
  pendingActivities: { week: number; day: number }[]
  missedActivities: { week: number; day: number }[]
  checkins: {
    week: number
    answers: Record<string, string>
    submittedAt: string
    reviewStatus: ReviewStatus | null
    reviewNote: string | null
    reviewId: string | null
  }[]
  reviews: CoachReview[]
  feedback: CoachFeedbackItem[]
  weeks?: WeekCell[]
  flags?: MemberFlagSummary
  painFlags?: PainFlagItem[]
}

export interface ReviewQueueItem {
  participantId: string
  participantName: string
  programId: string
  programSlug: string
  programName: string
  activityType: ReviewActivityType
  week: number
  day: number | null
  activityAt: string
  roundsDone: number | null
}

export interface ReviewAttentionItem extends CoachReview {
  participantId: string
  participantName: string
  programId: string
  programSlug: string
  programName: string
}

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  reviewed: 'Reviewed',
  needs_clarification: 'Needs clarification',
  flagged: 'Flagged',
}

export async function getCoachMe(): Promise<CoachMe> {
  return (await api.get<CoachMe>('/coaches/me')).data
}

export async function getCoachProgramsWithPlaces(): Promise<{ places: CoachPlaces; programs: CoachProgramSummary[] }> {
  return (await api.get<{ places: CoachPlaces; programs: CoachProgramSummary[] }>('/coaches/me/programs')).data
}

export async function listCoachPrograms(): Promise<CoachProgramSummary[]> {
  return (await getCoachProgramsWithPlaces()).programs
}

export interface OverviewMember {
  participantId: string
  participantName: string
  programId: string
  programSlug: string
  programName: string
  stage: MemberStage
  gender: MemberGender | null
}

export interface CoachOverviewPosts {
  count: number
  target: number
  remaining: number
  met: boolean
}

export interface CoachOverviewHeadline {
  programName: string
  openWeek: number
  totalWeeks: number
}

export interface CoachOverview {
  places: CoachPlaces & { byProgram: Record<string, number> }
  members: {
    total: number
    active: number
    byStage: Record<MemberStage, number>
    byGender: { woman: number; man: number; unknown: number }
    quiet: number
  }
  replyTime: {
    averageHours: number | null
    targetHours: number
    repliedCount: number
    withinTargetCount: number
    overdueCount: number
    waitingCount: number
  }
  checkins: { due: number; done: number }
  posts?: CoachOverviewPosts
  headline?: CoachOverviewHeadline | null
  activity?: ActivitySeries
  lists: {
    newThisWeek: (OverviewMember & { enrolledAt: string })[]
    quiet: (OverviewMember & { daysSinceActivity: number })[]
    notMessaged: (OverviewMember & { daysSinceCoachMessage: number })[]
    phaseEnding?: (OverviewMember & { week: number; totalWeeks: number; graduationDate: string | null })[]
    pain?: OverviewMember[]
    overdueReplies?: (OverviewMember & { waitingSince: string; hoursWaiting: number })[]
  }
}

export interface ActivityPoint {
  /** Monday of the week, 'YYYY-MM-DD'. */
  weekStart: string
  workouts: number
  signedInMembers: number
  activeDays: number
}

export interface ActivitySeries {
  weeks: ActivityPoint[]
  signInsSince: string | null
  /** True once the sign-in log covers enough days for the line to mean something. */
  showSignIns: boolean
}

export async function getCoachOverview(): Promise<CoachOverview> {
  return (await api.get<CoachOverview>('/coaches/me/overview')).data
}

export async function getCoachProgram(program: string): Promise<CoachProgramDetail> {
  return (await api.get<CoachProgramDetail>(`/coaches/me/programs/${encodeURIComponent(program)}`)).data
}

export async function getCoachParticipant(program: string, userId: string): Promise<CoachParticipantDetail> {
  return (
    await api.get<CoachParticipantDetail>(
      `/coaches/me/programs/${encodeURIComponent(program)}/participants/${encodeURIComponent(userId)}`
    )
  ).data
}

export async function getReviewQueue(program?: string) {
  return (
    await api.get<{
      items: ReviewQueueItem[]
      attention: ReviewAttentionItem[]
      unreviewedCount: number
    }>('/coaches/me/reviews/queue', { params: program ? { program } : undefined })
  ).data
}

export async function getEngagementAttention(params?: {
  program?: string
  status?: string
}): Promise<{ items: EngagementAttentionItem[] }> {
  return (
    await api.get<{ items: EngagementAttentionItem[] }>('/coaches/me/engagement/attention', {
      params,
    })
  ).data
}

export type MessageKind = 'message' | 'welcome' | 'pain_flag'

export interface CoachMessage {
  id: string
  senderId: string
  body: string
  createdAt: string
  readAt: string | null
  kind?: MessageKind
  mine: boolean
}

export interface CoachConversationSummary {
  conversationId: string
  programId: string
  programSlug: string
  programName: string
  participantId: string
  participantName: string
  lastMessageAt: string
  lastMessagePreview: string
  unreadCount: number
  lastFrom?: 'member' | 'coach'
  /** When the member's oldest unanswered message was sent. */
  waitingSince?: string | null
  /** Waiting longer than the reply target. */
  overdue?: boolean
}

export interface InboxSummary {
  total: number
  waiting: number
  overdue: number
  unread: number
}

export interface CoachThread {
  conversation: {
    id: string
    programId: string
    participantId: string
    lastMessageAt: string
  } | null
  messages: CoachMessage[]
}

export async function getCoachInbox(): Promise<{ items: CoachConversationSummary[]; summary?: InboxSummary }> {
  return (await api.get<{ items: CoachConversationSummary[]; summary?: InboxSummary }>('/coaches/me/inbox')).data
}

export async function getCoachInboxUnreadCount(): Promise<number> {
  return (await api.get<{ count: number }>('/coaches/me/inbox/unread-count')).data.count
}

export async function getCoachThread(program: string, userId: string): Promise<CoachThread> {
  return (
    await api.get<CoachThread>(
      `/coaches/me/programs/${encodeURIComponent(program)}/participants/${encodeURIComponent(userId)}/messages`
    )
  ).data
}

export async function postCoachMessage(
  program: string,
  userId: string,
  body: string
): Promise<{ message: CoachMessage }> {
  return (
    await api.post<{ message: CoachMessage }>(
      `/coaches/me/programs/${encodeURIComponent(program)}/participants/${encodeURIComponent(userId)}/messages`,
      { body }
    )
  ).data
}

export async function upsertCoachReview(
  program: string,
  userId: string,
  body: { activityType: ReviewActivityType; week: number; day?: number | null; status: ReviewStatus; note?: string | null }
): Promise<CoachReview> {
  return (
    await api.put<{ review: CoachReview }>(
      `/coaches/me/programs/${encodeURIComponent(program)}/participants/${encodeURIComponent(userId)}/reviews`,
      body
    )
  ).data.review
}

export async function postCoachFeedback(
  program: string,
  userId: string,
  body: { body: string; relatedReviewId?: string | null }
): Promise<CoachFeedbackItem> {
  return (
    await api.post<{ feedback: CoachFeedbackItem }>(
      `/coaches/me/programs/${encodeURIComponent(program)}/participants/${encodeURIComponent(userId)}/feedback`,
      body
    )
  ).data.feedback
}

// ---------- Wins ----------

export type WinType = 'joined' | 'first_session' | 'checkin' | 'full_week' | 'streak' | 'finished'

export interface CoachWin {
  key: string
  type: WinType
  participantId: string
  participantName: string
  programId: string
  programName: string
  week: number | null
  streak: number | null
  at: string
}

export async function getCoachWins(): Promise<CoachWin[]> {
  return (await api.get<{ wins: CoachWin[] }>('/coaches/me/wins')).data.wins
}

export async function replyToCoachWin(win: CoachWin, body: string): Promise<{ message: CoachMessage }> {
  return (
    await api.post<{ message: CoachMessage }>('/coaches/me/wins/reply', {
      winKey: win.key,
      participantId: win.participantId,
      programId: win.programId,
      body,
    })
  ).data
}

// ---------- Members ----------

export interface CoachMemberRow {
  participantId: string
  participantName: string
  gender: MemberGender | null
  programId: string
  programSlug: string
  programName: string
  enrolledAt: string
  stage: MemberStage
  quiet: boolean
  batch: CoachBatchRef | null
  frozenUntil: string | null
  currentWeek: number
  expectedWeek: number
  totalWeeks: number
  weeks: WeekCell[]
  flags: MemberFlagSummary
  openPainFlag: boolean
  daysSinceActivity: number
  lastActivityAt: string | null
  lastCoachMessageAt: string | null
  lastMemberMessageAt: string | null
  waitingSince: string | null
  unreviewedCount: number
}

export interface CoachMembersResponse {
  places: CoachPlaces
  programs: { id: string; slug: string; name: string }[]
  members: CoachMemberRow[]
}

export async function getCoachMembers(): Promise<CoachMembersResponse> {
  return (await api.get<CoachMembersResponse>('/coaches/me/members')).data
}

// ---------- New message to several members ----------

export interface BroadcastRecipient {
  programId: string
  userId: string
}

export interface BroadcastResult {
  sent: number
  failed: { userId: string; programId: string; reason: string }[]
}

export async function sendCoachBroadcast(recipients: BroadcastRecipient[], body: string): Promise<BroadcastResult> {
  return (await api.post<BroadcastResult>('/coaches/me/messages/broadcast', { recipients, body })).data
}

// ---------- Saved replies and the welcome message ----------

export interface SavedReply {
  id: string
  title: string
  body: string
  sortOrder: number
}

export async function getSavedReplies(): Promise<SavedReply[]> {
  return (await api.get<{ replies: SavedReply[] }>('/coaches/me/saved-replies')).data.replies
}

export async function createSavedReply(input: { title: string; body: string }): Promise<SavedReply> {
  return (await api.post<{ reply: SavedReply }>('/coaches/me/saved-replies', input)).data.reply
}

export async function updateSavedReply(id: string, input: { title: string; body: string }): Promise<SavedReply> {
  return (await api.put<{ reply: SavedReply }>(`/coaches/me/saved-replies/${encodeURIComponent(id)}`, input)).data.reply
}

export async function deleteSavedReply(id: string): Promise<void> {
  await api.delete(`/coaches/me/saved-replies/${encodeURIComponent(id)}`)
}

export interface WelcomeTemplateInfo {
  template: string
  isDefault: boolean
  defaultTemplate: string
  placeholders: string[]
  maxLength: number
  preview: string
}

export async function getWelcomeTemplate(): Promise<WelcomeTemplateInfo> {
  return (await api.get<WelcomeTemplateInfo>('/coaches/me/welcome-template')).data
}

/** Saves the welcome message. Empty text resets it. With `preview` nothing is saved. */
export async function saveWelcomeTemplate(template: string, preview = false): Promise<WelcomeTemplateInfo> {
  return (await api.put<WelcomeTemplateInfo>('/coaches/me/welcome-template', { template, preview })).data
}

// ---------- Pain flag ----------

export async function flagPain(
  program: string,
  userId: string,
  note?: string
): Promise<{ flag: PainFlagItem; created: boolean }> {
  return (
    await api.post<{ flag: PainFlagItem; created: boolean }>(
      `/coaches/me/programs/${encodeURIComponent(program)}/participants/${encodeURIComponent(userId)}/pain-flag`,
      { note: note?.trim() || undefined }
    )
  ).data
}

// ---------- Member page: notes and progress ----------

function participantPath(program: string, userId: string) {
  return `/coaches/me/programs/${encodeURIComponent(program)}/participants/${encodeURIComponent(userId)}`
}

/** Notes are private to the coach who wrote them. */
export async function getCoachNotes(program: string, userId: string): Promise<CoachNote[]> {
  return (await api.get<{ notes: CoachNote[] }>(`${participantPath(program, userId)}/notes`)).data.notes
}

export async function addCoachNote(program: string, userId: string, body: string): Promise<CoachNote> {
  return (await api.post<{ note: CoachNote }>(`${participantPath(program, userId)}/notes`, { body })).data.note
}

export async function editCoachNote(program: string, userId: string, noteId: string, body: string): Promise<CoachNote> {
  return (await api.put<{ note: CoachNote }>(`${participantPath(program, userId)}/notes/${noteId}`, { body })).data.note
}

export async function removeCoachNote(program: string, userId: string, noteId: string): Promise<void> {
  await api.delete(`${participantPath(program, userId)}/notes/${noteId}`)
}

export interface CoachMemberProgress {
  /** Whether the member currently agrees to share photos. */
  consent: boolean
  checkpoints: CheckpointStatus[]
  entries: ProgressEntry[]
}

/** Weigh-ins and photos, read only. Photo links expire within minutes. */
export async function getCoachMemberProgress(program: string, userId: string): Promise<CoachMemberProgress> {
  return (await api.get<CoachMemberProgress>(`${participantPath(program, userId)}/progress`)).data
}

// ---------- Schedule: Sunday check-in, availability, sessions ----------

export type SundayAttendanceStatus = 'joined_live' | 'watched_recording' | 'missed'
export type SessionKind = 'qa' | 'graduation' | 'saturday_run'
export type SessionRepeat = 'none' | 'weekly' | 'monthly'

export interface SundayAgenda {
  week_went: string
  wins: string
  insights: string
  next_week: string
  questions: string
}

export interface SundayOccurrence {
  id: string
  programId: string
  callDate: string
  startsAt: string
  zoomLink: string | null
  agenda: SundayAgenda
  recordingUrl: string | null
  heldAt: string | null
  recapSentAt: string | null
}

export interface SundaySettings {
  programId: string
  zoomLink: string | null
  agenda: SundayAgenda
  enabled: boolean
  nextOccurrence: SundayOccurrence | null
}

export interface AvailabilitySlot {
  weekday: number
  startMinute: number
  endMinute: number
}

export interface CoachAvailability {
  coachId: string
  note: string
  timezone: string
  slots: AvailabilitySlot[]
}

export interface CoachSession {
  id: string
  coachId: string
  programId: string | null
  kind: SessionKind
  title: string
  description: string
  startsAt: string
  durationMinutes: number
  seatLimit: number | null
  repeat: SessionRepeat
  seriesId: string
  cancelledAt: string | null
}

export const SUNDAY_ATTENDANCE_LABELS: Record<SundayAttendanceStatus, string> = {
  joined_live: 'Joined live',
  watched_recording: 'Watched recording',
  missed: 'Missed',
}

export const SESSION_KIND_LABELS: Record<SessionKind, string> = {
  qa: 'Q&A',
  graduation: 'Graduation',
  saturday_run: 'Saturday run',
}

export async function getProgramNote(program: string): Promise<{ body: string; updatedAt: string }> {
  return (await api.get(`/coaches/me/programs/${encodeURIComponent(program)}/notes`)).data
}

export async function putProgramNote(program: string, body: string): Promise<{ body: string; updatedAt: string }> {
  return (await api.put(`/coaches/me/programs/${encodeURIComponent(program)}/notes`, { body })).data
}

export async function reportProgramProblem(program: string, note: string): Promise<{ id: string }> {
  return (await api.post(`/coaches/me/programs/${encodeURIComponent(program)}/report`, { note })).data
}

export async function getSundaySettings(program: string): Promise<SundaySettings> {
  return (await api.get(`/coaches/me/programs/${encodeURIComponent(program)}/sunday`)).data
}

export async function putSundaySettings(
  program: string,
  body: { zoomLink?: string | null; agenda?: Partial<SundayAgenda>; enabled?: boolean }
): Promise<SundaySettings> {
  return (await api.put(`/coaches/me/programs/${encodeURIComponent(program)}/sunday`, body)).data
}

export async function listSundayOccurrences(program: string): Promise<SundayOccurrence[]> {
  return (
    await api.get<{ occurrences: SundayOccurrence[] }>(
      `/coaches/me/programs/${encodeURIComponent(program)}/sunday/occurrences`
    )
  ).data.occurrences
}

export async function getSundayOccurrence(
  program: string,
  occurrenceId: string
): Promise<{
  occurrence: SundayOccurrence
  members: Array<{
    id: string
    name: string
    gender: MemberGender | null
    status: SundayAttendanceStatus | null
    markedAt: string | null
  }>
}> {
  return (
    await api.get(`/coaches/me/programs/${encodeURIComponent(program)}/sunday/occurrences/${occurrenceId}`)
  ).data
}

export async function putSundayOccurrence(
  program: string,
  occurrenceId: string,
  body: { recordingUrl?: string | null; zoomLink?: string | null; agenda?: Partial<SundayAgenda>; markHeld?: boolean }
): Promise<{ occurrence: SundayOccurrence }> {
  return (
    await api.put(`/coaches/me/programs/${encodeURIComponent(program)}/sunday/occurrences/${occurrenceId}`, body)
  ).data
}

export async function putSundayAttendance(
  program: string,
  occurrenceId: string,
  entries: Array<{ participantId: string; status: SundayAttendanceStatus }>,
  markHeld = false
): Promise<{ updated: number }> {
  return (
    await api.put(`/coaches/me/programs/${encodeURIComponent(program)}/sunday/occurrences/${occurrenceId}/attendance`, {
      entries,
      markHeld,
    })
  ).data
}

export async function postSundayRecap(
  program: string,
  occurrenceId: string,
  body: { message?: string; recordingUrl?: string | null }
): Promise<{ emailed: number; groupsPosted: number }> {
  return (
    await api.post(
      `/coaches/me/programs/${encodeURIComponent(program)}/sunday/occurrences/${occurrenceId}/recap`,
      body
    )
  ).data
}

export async function getCoachAvailability(): Promise<CoachAvailability> {
  return (await api.get<CoachAvailability>('/coaches/me/availability')).data
}

export async function putCoachAvailability(body: {
  note?: string
  slots?: AvailabilitySlot[]
}): Promise<CoachAvailability> {
  return (await api.put<CoachAvailability>('/coaches/me/availability', body)).data
}

export async function listCoachSessions(program?: string): Promise<CoachSession[]> {
  const q = program ? `?program=${encodeURIComponent(program)}` : ''
  return (await api.get<{ sessions: CoachSession[] }>(`/coaches/me/sessions${q}`)).data.sessions
}

export async function createCoachSession(body: {
  programId?: string | null
  kind: SessionKind
  title: string
  description?: string
  startsAt: string
  durationMinutes?: number
  seatLimit?: number | null
  repeat?: SessionRepeat
}): Promise<CoachSession[]> {
  return (await api.post<{ sessions: CoachSession[] }>('/coaches/me/sessions', body)).data.sessions
}

export async function cancelCoachSession(sessionId: string, scope: 'one' | 'series' = 'one'): Promise<number> {
  return (await api.delete<{ cancelled: number }>(`/coaches/me/sessions/${sessionId}?scope=${scope}`)).data.cancelled
}

// ---------- My pay / My week ----------

export interface CoachPayCommission {
  id: string
  programId: string
  programName: string
  programSlug: string
  memberFirstName: string
  baseAmount: number
  rate: number
  amount: number
  status: 'pending' | 'approved' | 'paid' | 'reversed'
  createdAt: string
  approvedAt: string | null
}

export interface CoachPayPayout {
  id: string
  amount: number
  mpesaReceipt: string
  payoutPhone: string | null
  note: string | null
  paidAt: string
}

export interface CoachPaySummary {
  totals: { pending: number; approved: number; paid: number }
  commissions: CoachPayCommission[]
  payouts: CoachPayPayout[]
}

export async function getCoachPay(): Promise<CoachPaySummary> {
  return (await api.get<CoachPaySummary>('/coaches/me/pay')).data
}

export interface CoachWeekTask {
  id: string
  label: string
  count: number
  href: string
  detail: string
}

export interface CoachWeekData {
  weekStarting: string
  journey: {
    stage: string
    openWeek: number
    totalWeeks: number
    programName: string | null
    stages: Array<{ id: string; label: string }>
  }
  tasks: CoachWeekTask[]
  posts: {
    count: number
    target: number
    remaining: number
    met: boolean
    log: Array<{
      at: string
      gender: string
      programName: string
      programSlug: string
      preview: string
    }>
  }
  sunday: {
    programSlug: string | null
    callDate: string
    zoomLinkSet: boolean
    heldThisWeek: boolean
    href: string
  }
}

export async function getCoachWeek(): Promise<CoachWeekData> {
  return (await api.get<CoachWeekData>('/coaches/me/week')).data
}
