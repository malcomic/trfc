import { query } from '../config/db.js'
import { nairobiDateString } from './pointsStreak.js'

export type CaptainPointsKind =
  | 'lead_saturday'
  | 'lead_midweek'
  | 'present_community'
  | 'host_community'
  | 'present_paid'
  | 'meeting'
  | 'report_on_time'
  | 'scan_saturday'
  | 'scan_community'
  | 'scan_paid'
  | 'signup_activity'
  | 'welcome'
  | 'friend_referral'
  | 'membership'
  | 'program'
  | 'merch'
  | 'follow_up'
  | 'whatsapp_share_goal'
  | 'saturday_attendance_bonus'
  | 'miss_paid'
  | 'miss_host_community'
  | 'miss_lead_saturday'
  | 'miss_community'
  | 'miss_meeting'
  | 'report_late'
  | 'rule_break'
  | 'serious_breach'
  | 'flagged_return'
  | 'cotm_bonus'
  | 'program_finish'
  | 'testimonial'
  | 'captain_program_finish'
  | 'captain_post'
  | 'social_post'
  | 'event_feedback'
  | 'issue_solved'
  | 'ticket_target_quarter'
  | 'ticket_target_half'
  | 'ticket_target_three_quarter'
  | 'ticket_target'
  | 'ticket_target_extra'
  | 'ticket_target_q_back'
  | 'ticket_target_h_back'
  | 'ticket_target_tq_back'
  | 'ticket_target_back'
  | 'ticket_target_x_back'

export interface CaptainPointsSettings {
  leadSaturdayPoints: number
  leadMidweekPoints: number
  presentCommunityPoints: number
  hostCommunityPoints: number
  presentPaidPoints: number
  meetingPoints: number
  reportOnTimePoints: number
  scanSaturdayPoints: number
  scanCommunityPoints: number
  scanPaidPoints: number
  signupActivityPoints: number
  signupActivityCap: number
  welcomePoints: number
  friendReferralPoints: number
  membershipPoints: number
  programPoints: number
  merchPoints: number
  followUpPoints: number
  followUpCap: number
  whatsappShareGoalPoints: number
  saturdayAttendanceBonusPoints: number
  missPaidPenalty: number
  missHostCommunityPenalty: number
  missLeadSaturdayPenalty: number
  missCommunityPenalty: number
  missMeetingPenalty: number
  reportLatePenalty: number
  ruleBreakPenalty: number
  seriousBreachPenalty: number
  monthlySafeLine: number
  pointsStartMonth: string
  relegationScoreLine: number
  warningsStartMonth: string
  ladderSteps: Array<{ share: number; points: number }>
  newMemberDays: number
  atRiskSaturdays: number
  flaggedSaturdays: number
  flagMinFollowUps: number
  removalSaturdays: number
  excuseMaxDays: number
  flaggedReturnPoints: number
  cotmFirstPoints: number
  cotmSecondPoints: number
  cotmThirdPoints: number
  cotmStartMonth: string
  programFinishPoints: number
  testimonialPoints: number
  captainProgramFinishPoints: number
  captainPostPoints: number
  captainPostCap: number
  socialPostPoints: number
  socialPostCap: number
  eventFeedbackPoints: number
  issueSolvePoints: number
  updatedAt: Date | null
}

export const DEFAULT_LADDER_STEPS: Array<{ share: number; points: number }> = [
  { share: 0.125, points: 250 },
  { share: 0.15, points: 700 },
  { share: 0.175, points: 2000 },
  { share: 0.2, points: 4000 },
  { share: 0.225, points: 5550 },
  { share: 0.25, points: 7200 },
  { share: 0.275, points: 8900 },
  { share: 0.3, points: 10700 },
]

export const DEFAULT_CAPTAIN_POINTS_SETTINGS: CaptainPointsSettings = {
  leadSaturdayPoints: 10,
  leadMidweekPoints: 8,
  presentCommunityPoints: 10,
  hostCommunityPoints: 30,
  presentPaidPoints: 15,
  meetingPoints: 10,
  reportOnTimePoints: 10,
  scanSaturdayPoints: 1,
  scanCommunityPoints: 2,
  scanPaidPoints: 4,
  signupActivityPoints: 3,
  signupActivityCap: 60,
  welcomePoints: 2,
  friendReferralPoints: 5,
  membershipPoints: 15,
  programPoints: 15,
  merchPoints: 3,
  followUpPoints: 1,
  followUpCap: 30,
  whatsappShareGoalPoints: 10,
  saturdayAttendanceBonusPoints: 15,
  missPaidPenalty: 150,
  missHostCommunityPenalty: 100,
  missLeadSaturdayPenalty: 30,
  missCommunityPenalty: 30,
  missMeetingPenalty: 20,
  reportLatePenalty: 20,
  ruleBreakPenalty: 50,
  seriousBreachPenalty: 150,
  monthlySafeLine: 100,
  pointsStartMonth: '2026-12',
  relegationScoreLine: 60,
  warningsStartMonth: '2027-01',
  ladderSteps: DEFAULT_LADDER_STEPS.map((s) => ({ ...s })),
  newMemberDays: 28,
  atRiskSaturdays: 4,
  flaggedSaturdays: 6,
  flagMinFollowUps: 2,
  removalSaturdays: 2,
  excuseMaxDays: 28,
  flaggedReturnPoints: 20,
  cotmFirstPoints: 80,
  cotmSecondPoints: 50,
  cotmThirdPoints: 30,
  cotmStartMonth: '2027-01',
  programFinishPoints: 20,
  testimonialPoints: 10,
  captainProgramFinishPoints: 30,
  captainPostPoints: 3,
  captainPostCap: 12,
  socialPostPoints: 5,
  socialPostCap: 4,
  eventFeedbackPoints: 3,
  issueSolvePoints: 5,
  updatedAt: null,
}

const CACHE_TTL_MS = 60_000
let cached: { value: CaptainPointsSettings; expiresAt: number } | null = null

function parseLadderSteps(raw: unknown): Array<{ share: number; points: number }> {
  const fallback = DEFAULT_LADDER_STEPS.map((s) => ({ ...s }))
  let value = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return fallback
    }
  }
  if (!Array.isArray(value) || value.length === 0) return fallback
  const steps = value
    .map((item) => ({
      share: Number((item as { share?: unknown }).share),
      points: Number((item as { points?: unknown }).points),
    }))
    .filter((item) => Number.isFinite(item.share) && Number.isFinite(item.points))
  return steps.length ? steps : fallback
}

function settingsFromRow(row: Record<string, unknown> | undefined): CaptainPointsSettings {
  if (!row) return { ...DEFAULT_CAPTAIN_POINTS_SETTINGS, ladderSteps: DEFAULT_LADDER_STEPS.map((s) => ({ ...s })) }
  return {
    leadSaturdayPoints: Number(row.lead_saturday_points),
    leadMidweekPoints: Number(row.lead_midweek_points),
    presentCommunityPoints: Number(row.present_community_points),
    hostCommunityPoints: Number(row.host_community_points),
    presentPaidPoints: Number(row.present_paid_points),
    meetingPoints: Number(row.meeting_points),
    reportOnTimePoints: Number(row.report_on_time_points),
    scanSaturdayPoints: Number(row.scan_saturday_points),
    scanCommunityPoints: Number(row.scan_community_points),
    scanPaidPoints: Number(row.scan_paid_points),
    signupActivityPoints: Number(row.signup_activity_points),
    signupActivityCap: Number(row.signup_activity_cap),
    welcomePoints: Number(row.welcome_points),
    friendReferralPoints: Number(row.friend_referral_points),
    membershipPoints: Number(row.membership_points),
    programPoints: Number(row.program_points),
    merchPoints: Number(row.merch_points),
    followUpPoints: Number(row.follow_up_points),
    followUpCap: Number(row.follow_up_cap),
    whatsappShareGoalPoints: Number(row.whatsapp_share_goal_points),
    saturdayAttendanceBonusPoints: Number(row.saturday_attendance_bonus_points),
    missPaidPenalty: Number(row.miss_paid_penalty),
    missHostCommunityPenalty: Number(row.miss_host_community_penalty),
    missLeadSaturdayPenalty: Number(row.miss_lead_saturday_penalty),
    missCommunityPenalty: Number(row.miss_community_penalty),
    missMeetingPenalty: Number(row.miss_meeting_penalty),
    reportLatePenalty: Number(row.report_late_penalty),
    ruleBreakPenalty: Number(row.rule_break_penalty),
    seriousBreachPenalty: Number(row.serious_breach_penalty),
    monthlySafeLine: Number(row.monthly_safe_line ?? 100),
    pointsStartMonth: String(row.points_start_month || '2026-12'),
    relegationScoreLine: Number(row.relegation_score_line ?? 60),
    warningsStartMonth: String(row.warnings_start_month || '2027-01'),
    ladderSteps: parseLadderSteps(row.ladder_steps),
    newMemberDays: Number(row.new_member_days ?? 28),
    atRiskSaturdays: Number(row.at_risk_saturdays ?? 4),
    flaggedSaturdays: Number(row.flagged_saturdays ?? 6),
    flagMinFollowUps: Number(row.flag_min_follow_ups ?? 2),
    removalSaturdays: Number(row.removal_saturdays ?? 2),
    excuseMaxDays: Number(row.excuse_max_days ?? 28),
    flaggedReturnPoints: Number(row.flagged_return_points ?? 20),
    cotmFirstPoints: Number(row.cotm_first_points ?? 80),
    cotmSecondPoints: Number(row.cotm_second_points ?? 50),
    cotmThirdPoints: Number(row.cotm_third_points ?? 30),
    cotmStartMonth: String(row.cotm_start_month || '2027-01'),
    programFinishPoints: Number(row.program_finish_points ?? 20),
    testimonialPoints: Number(row.testimonial_points ?? 10),
    captainProgramFinishPoints: Number(row.captain_program_finish_points ?? 30),
    captainPostPoints: Number(row.captain_post_points ?? 3),
    captainPostCap: Number(row.captain_post_cap ?? 12),
    socialPostPoints: Number(row.social_post_points ?? 5),
    socialPostCap: Number(row.social_post_cap ?? 4),
    eventFeedbackPoints: Number(row.event_feedback_points ?? 3),
    issueSolvePoints: Number(row.issue_solve_points ?? 5),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)) : null,
  }
}

export async function getCaptainPointsSettings(opts?: { fresh?: boolean }): Promise<CaptainPointsSettings> {
  if (!opts?.fresh && cached && cached.expiresAt > Date.now()) return cached.value
  const result = await query(`SELECT * FROM captain_points_settings WHERE id = 1`)
  const value = settingsFromRow(result.rows[0])
  cached = { value, expiresAt: Date.now() + CACHE_TTL_MS }
  return value
}

export function invalidateCaptainPointsSettingsCache() {
  cached = null
}

export function nairobiMonthKey(at: Date = new Date()): string {
  return nairobiDateString(at).slice(0, 7)
}

export function whatsappAccountGoalPercent(month: string): number {
  if (month <= '2026-12') return 30
  if (month === '2027-01') return 50
  if (month === '2027-02') return 60
  return 70
}

export async function sumMonthPoints(captainId: string, month: string): Promise<number> {
  const result = await query(
    `SELECT COALESCE(SUM(points), 0)::int AS total
     FROM captain_points_ledger WHERE captain_id = $1 AND month = $2`,
    [captainId, month]
  )
  return Number(result.rows[0]?.total ?? 0)
}

export async function sumTotalPoints(captainId: string): Promise<number> {
  const settings = await getCaptainPointsSettings()
  const result = await query(
    `SELECT COALESCE(SUM(points), 0)::int AS total
     FROM captain_points_ledger
     WHERE captain_id = $1 AND month >= $2`,
    [captainId, settings.pointsStartMonth]
  )
  return Number(result.rows[0]?.total ?? 0)
}

export async function sumKindInMonth(
  captainId: string,
  month: string,
  kind: CaptainPointsKind
): Promise<number> {
  const result = await query(
    `SELECT COALESCE(SUM(points), 0)::int AS total
     FROM captain_points_ledger
     WHERE captain_id = $1 AND month = $2 AND kind = $3 AND points > 0`,
    [captainId, month, kind]
  )
  return Number(result.rows[0]?.total ?? 0)
}

export interface AppendCaptainPointsInput {
  captainId: string
  points: number
  kind: CaptainPointsKind
  month?: string
  note?: string | null
  sourceType?: string | null
  sourceId?: string | null
  createdBy?: string | null
}

/** Inserts a ledger row. Returns null when a unique source already exists (idempotent). */
export async function appendCaptainPoints(input: AppendCaptainPointsInput): Promise<{
  id: string
  points: number
  kind: string
  month: string
} | null> {
  const month = input.month ?? nairobiMonthKey()
  try {
    const result = await query(
      `INSERT INTO captain_points_ledger
         (captain_id, points, kind, month, note, source_type, source_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, points, kind, month`,
      [
        input.captainId,
        input.points,
        input.kind,
        month,
        input.note ?? null,
        input.sourceType ?? null,
        input.sourceId ?? null,
        input.createdBy ?? null,
      ]
    )
    return result.rows[0] ?? null
  } catch (error: unknown) {
    if ((error as { code?: string })?.code === '23505') return null
    throw error
  }
}

export async function listCaptainPointsLedger(
  captainId: string,
  opts?: { month?: string; limit?: number }
) {
  const limit = Math.min(200, Math.max(1, opts?.limit ?? 50))
  const params: unknown[] = [captainId]
  let monthFilter = ''
  if (opts?.month) {
    params.push(opts.month)
    monthFilter = ` AND month = $${params.length}`
  }
  params.push(limit)
  const result = await query(
    `SELECT id, points, kind, month, note, source_type, source_id, created_by, created_at
     FROM captain_points_ledger
     WHERE captain_id = $1${monthFilter}
     ORDER BY created_at DESC
     LIMIT $${params.length}`,
    params
  )
  return result.rows
}

async function deterministicUuid(seed: string): Promise<string> {
  const result = await query(`SELECT md5($1)::uuid AS id`, [seed])
  return result.rows[0].id as string
}

export async function loadSaturdayAttendanceProgress(captainId: string, month: string) {
  const members = await query(
    `SELECT COUNT(*)::int AS n FROM users
     WHERE captain_id = $1 AND role = 'member' AND deletion_requested_at IS NULL`,
    [captainId]
  )
  const memberCount = Number(members.rows[0]?.n ?? 0)
  const qualified = await query(
    `WITH scans AS (
       SELECT ec.event_id, ec.user_id FROM event_checkins ec
       UNION
       SELECT t.event_id, t.user_id FROM tickets t
       WHERE t.checked_in_at IS NOT NULL AND t.user_id IS NOT NULL
     ),
     attendance AS (
       SELECT DISTINCT s.user_id, (e.event_date AT TIME ZONE 'Africa/Nairobi')::date AS day
       FROM scans s
       JOIN events e ON e.id = s.event_id
       JOIN users u ON u.id = s.user_id
       WHERE u.captain_id = $1
         AND u.role = 'member'
         AND u.deletion_requested_at IS NULL
         AND e.cancelled_at IS NULL
         AND EXTRACT(DOW FROM (e.event_date AT TIME ZONE 'Africa/Nairobi')::date) = 6
         AND to_char(e.event_date AT TIME ZONE 'Africa/Nairobi', 'YYYY-MM') = $2
         AND e.event_date <= NOW()
     )
     SELECT COUNT(*)::int AS n
     FROM (
       SELECT user_id FROM attendance GROUP BY user_id HAVING COUNT(*) >= 3
     ) q`,
    [captainId, month]
  )
  const qualifiedCount = Number(qualified.rows[0]?.n ?? 0)
  const awarded = await query(
    `SELECT 1 FROM captain_points_ledger
     WHERE captain_id = $1 AND kind = 'saturday_attendance_bonus' AND month = $2
     LIMIT 1`,
    [captainId, month]
  )
  return {
    month,
    members: memberCount,
    qualified: qualifiedCount,
    targetPercent: 30,
    met: memberCount > 0 && qualifiedCount / memberCount >= 0.3,
    awarded: !!awarded.rows[0],
  }
}

export async function getCaptainPointsSummary(captainId: string) {
  const settings = await getCaptainPointsSettings()
  const month = nairobiMonthKey()
  const [monthScore, total, recent, saturdayBonus] = await Promise.all([
    sumMonthPoints(captainId, month),
    sumTotalPoints(captainId),
    listCaptainPointsLedger(captainId, { limit: 30 }),
    loadSaturdayAttendanceProgress(captainId, month),
  ])
  return {
    month,
    monthScore,
    total,
    line: settings.monthlySafeLine,
    recent,
    saturdayBonus,
  }
}

/** Map event row fields to scan point amount for the member's captain. */
export function scanPointsForEvent(
  settings: CaptainPointsSettings,
  event: { points_kind?: string | null; is_community_run?: boolean }
): { kind: CaptainPointsKind; points: number } | null {
  const kind = event.points_kind || 'none'
  if (kind === 'zone_run') return { kind: 'scan_saturday', points: settings.scanSaturdayPoints }
  if (kind === 'common_run' || event.is_community_run) {
    return { kind: 'scan_community', points: settings.scanCommunityPoints }
  }
  if (kind === 'hike' || kind === 'fit_fest' || kind === 'marathon') {
    return { kind: 'scan_paid', points: settings.scanPaidPoints }
  }
  if (event.is_community_run) {
    return { kind: 'scan_community', points: settings.scanCommunityPoints }
  }
  return null
}

export async function awardWelcomePoints(captainId: string, actionId: string) {
  const settings = await getCaptainPointsSettings()
  return appendCaptainPoints({
    captainId,
    points: settings.welcomePoints,
    kind: 'welcome',
    sourceType: 'captain_member_action',
    sourceId: actionId,
    note: 'Welcomed a new member',
  })
}

export async function awardFollowUpPoints(captainId: string, actionId: string) {
  const settings = await getCaptainPointsSettings()
  const month = nairobiMonthKey()
  const earned = await sumKindInMonth(captainId, month, 'follow_up')
  if (earned >= settings.followUpCap) return null
  const remaining = settings.followUpCap - earned
  const points = Math.min(settings.followUpPoints, remaining)
  if (points <= 0) return null
  return appendCaptainPoints({
    captainId,
    points,
    kind: 'follow_up',
    month,
    sourceType: 'captain_member_action',
    sourceId: actionId,
    note: 'Follow-up with a missing member',
  })
}

export async function awardScanPointsForCheckin(input: {
  memberId: string
  checkinId: string
  event: { points_kind?: string | null; is_community_run?: boolean }
}) {
  const member = await query(
    `SELECT captain_id FROM users WHERE id = $1 AND captain_id IS NOT NULL AND deletion_requested_at IS NULL`,
    [input.memberId]
  )
  const captainId = member.rows[0]?.captain_id as string | undefined
  if (!captainId) return null

  const settings = await getCaptainPointsSettings()
  const scan = scanPointsForEvent(settings, input.event)
  if (!scan || scan.points <= 0) return null

  const awarded = await appendCaptainPoints({
    captainId,
    points: scan.points,
    kind: scan.kind,
    sourceType: 'event_checkin',
    sourceId: input.checkinId,
    note: 'Member scanned at event',
  })

  // First activity after signup under this captain
  const priorSignup = await query(
    `SELECT 1 FROM captain_points_ledger
     WHERE captain_id = $1 AND kind = 'signup_activity'
       AND source_type = 'user' AND source_id = $2
     LIMIT 1`,
    [captainId, input.memberId]
  )
  if (!priorSignup.rows[0]) {
    const month = nairobiMonthKey()
    const earned = await sumKindInMonth(captainId, month, 'signup_activity')
    if (earned < settings.signupActivityCap) {
      const pts = Math.min(settings.signupActivityPoints, settings.signupActivityCap - earned)
      if (pts > 0) {
        await appendCaptainPoints({
          captainId,
          points: pts,
          kind: 'signup_activity',
          month,
          sourceType: 'user',
          sourceId: input.memberId,
          note: 'New member attended their first activity',
        })
      }
    }
  }

  return awarded
}

export async function awardSalePoints(input: {
  captainId: string
  kind: 'membership' | 'program' | 'merch'
  sourceType: string
  sourceId: string
}) {
  const settings = await getCaptainPointsSettings()
  const points =
    input.kind === 'membership'
      ? settings.membershipPoints
      : input.kind === 'program'
        ? settings.programPoints
        : settings.merchPoints
  if (points <= 0) return null
  return appendCaptainPoints({
    captainId: input.captainId,
    points,
    kind: input.kind,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    note: `Sale: ${input.kind}`,
  })
}

export async function maybeAwardFriendReferral(memberId: string) {
  const referral = await query(
    `SELECT id FROM member_referrals WHERE referred_id = $1 LIMIT 1`,
    [memberId]
  )
  const referralId = referral.rows[0]?.id as string | undefined
  if (!referralId) return null

  const member = await query(
    `SELECT captain_id FROM users WHERE id = $1 AND captain_id IS NOT NULL AND deletion_requested_at IS NULL`,
    [memberId]
  )
  const captainId = member.rows[0]?.captain_id as string | undefined
  if (!captainId) return null

  const settings = await getCaptainPointsSettings()
  if (settings.friendReferralPoints <= 0) return null
  return appendCaptainPoints({
    captainId,
    points: settings.friendReferralPoints,
    kind: 'friend_referral',
    sourceType: 'member_referral',
    sourceId: referralId,
    note: 'Friend referred by a member attended their first activity',
  })
}

export async function awardProgramFinish(userId: string, programId: string) {
  const enrollment = await query(
    `SELECT id FROM program_enrollments WHERE user_id = $1 AND program = $2 LIMIT 1`,
    [userId, programId]
  )
  const enrollmentId = enrollment.rows[0]?.id as string | undefined
  if (!enrollmentId) return { memberAward: null, captainAward: null }

  const settings = await getCaptainPointsSettings()
  const member = await query(
    `SELECT captain_id FROM users WHERE id = $1 AND deletion_requested_at IS NULL`,
    [userId]
  )
  const captainId = member.rows[0]?.captain_id as string | undefined
  let memberAward = null
  if (captainId && settings.programFinishPoints > 0) {
    memberAward = await appendCaptainPoints({
      captainId,
      points: settings.programFinishPoints,
      kind: 'program_finish',
      sourceType: 'program_enrollment',
      sourceId: enrollmentId,
      note: 'Member finished a program',
    })
  }

  let captainAward = null
  const captain = await query(
    `SELECT user_id FROM captains WHERE user_id = $1 AND status = 'active'`,
    [userId]
  )
  if (captain.rows[0] && settings.captainProgramFinishPoints > 0) {
    const { getPublishedContent } = await import('./programCatalog.js')
    const content = await getPublishedContent(programId)
    if (Number(content?.page?.price ?? 0) === 0) {
      const sourceId = await deterministicUuid(`captain_program_finish:${userId}`)
      captainAward = await appendCaptainPoints({
        captainId: userId,
        points: settings.captainProgramFinishPoints,
        kind: 'captain_program_finish',
        sourceType: 'captain_program_finish',
        sourceId,
        note: 'Captain finished their own free program',
      })
    }
  }

  return { memberAward, captainAward }
}

export async function awardApprovedTestimonial(testimonialId: string, userId: string | null | undefined) {
  if (!userId) return null
  const member = await query(
    `SELECT captain_id FROM users WHERE id = $1 AND captain_id IS NOT NULL AND deletion_requested_at IS NULL`,
    [userId]
  )
  const captainId = member.rows[0]?.captain_id as string | undefined
  if (!captainId) return null
  const settings = await getCaptainPointsSettings()
  if (settings.testimonialPoints <= 0) return null
  return appendCaptainPoints({
    captainId,
    points: settings.testimonialPoints,
    kind: 'testimonial',
    sourceType: 'testimonial',
    sourceId: testimonialId,
    note: 'Member testimonial approved',
  })
}

export async function awardSaturdayAttendanceBonuses(month: string, adminId: string) {
  const settings = await getCaptainPointsSettings()
  if (settings.saturdayAttendanceBonusPoints <= 0) return []
  const captains = await query(`SELECT user_id FROM captains WHERE status = 'active'`)
  const awarded = []
  for (const row of captains.rows) {
    const captainId = String(row.user_id)
    const progress = await loadSaturdayAttendanceProgress(captainId, month)
    if (!progress.met) continue
    const sourceId = await deterministicUuid(`saturday_bonus:${captainId}:${month}`)
    const ledger = await appendCaptainPoints({
      captainId,
      points: settings.saturdayAttendanceBonusPoints,
      kind: 'saturday_attendance_bonus',
      month,
      sourceType: 'saturday_bonus',
      sourceId,
      createdBy: adminId,
      note: `Saturday attendance ${progress.qualified}/${progress.members} members`,
    })
    if (ledger) awarded.push({ captainId, ...progress, points: settings.saturdayAttendanceBonusPoints })
  }
  return awarded
}

export async function listSaturdayBonuses(month: string) {
  const result = await query(
    `SELECT l.captain_id, l.points, l.note, u.name AS captain_name
     FROM captain_points_ledger l
     JOIN users u ON u.id = l.captain_id
     WHERE l.kind = 'saturday_attendance_bonus' AND l.month = $1
     ORDER BY u.name`,
    [month]
  )
  return result.rows
}

const SETTINGS_COLUMN_MAP: Record<keyof Omit<CaptainPointsSettings, 'updatedAt'>, string> = {
  leadSaturdayPoints: 'lead_saturday_points',
  leadMidweekPoints: 'lead_midweek_points',
  presentCommunityPoints: 'present_community_points',
  hostCommunityPoints: 'host_community_points',
  presentPaidPoints: 'present_paid_points',
  meetingPoints: 'meeting_points',
  reportOnTimePoints: 'report_on_time_points',
  scanSaturdayPoints: 'scan_saturday_points',
  scanCommunityPoints: 'scan_community_points',
  scanPaidPoints: 'scan_paid_points',
  signupActivityPoints: 'signup_activity_points',
  signupActivityCap: 'signup_activity_cap',
  welcomePoints: 'welcome_points',
  friendReferralPoints: 'friend_referral_points',
  membershipPoints: 'membership_points',
  programPoints: 'program_points',
  merchPoints: 'merch_points',
  followUpPoints: 'follow_up_points',
  followUpCap: 'follow_up_cap',
  whatsappShareGoalPoints: 'whatsapp_share_goal_points',
  saturdayAttendanceBonusPoints: 'saturday_attendance_bonus_points',
  missPaidPenalty: 'miss_paid_penalty',
  missHostCommunityPenalty: 'miss_host_community_penalty',
  missLeadSaturdayPenalty: 'miss_lead_saturday_penalty',
  missCommunityPenalty: 'miss_community_penalty',
  missMeetingPenalty: 'miss_meeting_penalty',
  reportLatePenalty: 'report_late_penalty',
  ruleBreakPenalty: 'rule_break_penalty',
  seriousBreachPenalty: 'serious_breach_penalty',
  monthlySafeLine: 'monthly_safe_line',
  pointsStartMonth: 'points_start_month',
  relegationScoreLine: 'relegation_score_line',
  warningsStartMonth: 'warnings_start_month',
  ladderSteps: 'ladder_steps',
  newMemberDays: 'new_member_days',
  atRiskSaturdays: 'at_risk_saturdays',
  flaggedSaturdays: 'flagged_saturdays',
  flagMinFollowUps: 'flag_min_follow_ups',
  removalSaturdays: 'removal_saturdays',
  excuseMaxDays: 'excuse_max_days',
  flaggedReturnPoints: 'flagged_return_points',
  cotmFirstPoints: 'cotm_first_points',
  cotmSecondPoints: 'cotm_second_points',
  cotmThirdPoints: 'cotm_third_points',
  cotmStartMonth: 'cotm_start_month',
  programFinishPoints: 'program_finish_points',
  testimonialPoints: 'testimonial_points',
  captainProgramFinishPoints: 'captain_program_finish_points',
  captainPostPoints: 'captain_post_points',
  captainPostCap: 'captain_post_cap',
  socialPostPoints: 'social_post_points',
  socialPostCap: 'social_post_cap',
  eventFeedbackPoints: 'event_feedback_points',
  issueSolvePoints: 'issue_solve_points',
}

export async function updateCaptainPointsSettings(
  patch: Partial<CaptainPointsSettings>,
  updatedBy: string
): Promise<CaptainPointsSettings> {
  const sets: string[] = []
  const params: unknown[] = []
  for (const [key, column] of Object.entries(SETTINGS_COLUMN_MAP) as [
    keyof Omit<CaptainPointsSettings, 'updatedAt'>,
    string,
  ][]) {
    if (patch[key] === undefined) continue
    params.push(key === 'ladderSteps' ? JSON.stringify(patch[key]) : patch[key])
    sets.push(key === 'ladderSteps' ? `${column} = $${params.length}::jsonb` : `${column} = $${params.length}`)
  }
  if (sets.length === 0) return getCaptainPointsSettings({ fresh: true })
  params.push(updatedBy)
  sets.push(`updated_by = $${params.length}`)
  sets.push('updated_at = NOW()')
  await query(`UPDATE captain_points_settings SET ${sets.join(', ')} WHERE id = 1`, params)
  invalidateCaptainPointsSettingsCache()
  return getCaptainPointsSettings({ fresh: true })
}
