import api from '../index'

export type CaptainPointsSettings = {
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
  updatedAt: string | null
}

export const getCaptainPointsSettings = async (): Promise<CaptainPointsSettings> => {
  const { data } = await api.get('/admin/captain-points/settings')
  return data
}

export const updateCaptainPointsSettings = async (
  body: Partial<CaptainPointsSettings>
): Promise<CaptainPointsSettings> => {
  const { data } = await api.put('/admin/captain-points/settings', body)
  return data
}

export const listCaptainPointsLedger = async (params?: {
  captainId?: string
  month?: string
}) => {
  const { data } = await api.get('/admin/captain-points/ledger', { params })
  return data as Array<Record<string, unknown>>
}

export const listDutyCaptains = async () => {
  const { data } = await api.get('/admin/captain-points/captains')
  return data as Array<{ id: string; name: string; zone_name: string; zone_id: string }>
}

export const listDutyEvents = async () => {
  const { data } = await api.get('/admin/captain-points/events')
  return data as Array<{
    id: string
    title: string
    event_date: string
    points_kind: string | null
    is_community_run: boolean
    lead_captain_id: string | null
  }>
}

export const getEventCaptainAttendance = async (eventId: string) => {
  const { data } = await api.get(`/admin/captain-points/events/${eventId}/attendance`)
  return data
}

export const confirmEventCaptainAttendance = async (
  eventId: string,
  body: {
    captainId: string
    status: 'present' | 'absent' | 'excused'
    role?: 'attendee' | 'lead' | 'host'
    waived?: boolean
    note?: string
  }
) => {
  const { data } = await api.post(`/admin/captain-points/events/${eventId}/attendance`, body)
  return data
}

export const listCaptainMeetings = async () => {
  const { data } = await api.get('/admin/captain-points/meetings')
  return data as Array<{ id: string; title: string; meeting_at: string }>
}

export const createCaptainMeeting = async (body: { title?: string; meetingAt: string }) => {
  const { data } = await api.post('/admin/captain-points/meetings', body)
  return data
}

export const confirmMeetingAttendance = async (
  meetingId: string,
  body: {
    captainId: string
    status: 'present' | 'absent' | 'excused'
    waived?: boolean
    note?: string
  }
) => {
  const { data } = await api.post(`/admin/captain-points/meetings/${meetingId}/attendance`, body)
  return data
}

export const decideCaptainReport = async (body: {
  captainId: string
  periodKey: string
  status: 'on_time' | 'late' | 'missing'
  note?: string
}) => {
  const { data } = await api.post('/admin/captain-points/reports', body)
  return data
}

export const listCaptainReports = async (period?: string) => {
  const { data } = await api.get('/admin/captain-points/reports', { params: period ? { period } : undefined })
  return data as {
    periodKey: string
    reports: Array<{
      captain_id: string
      captain_name: string
      zone_name: string
      id: string | null
      period_key: string | null
      status: string | null
      body: string | null
      submitted_at: string | null
      decided_at: string | null
      note: string | null
    }>
  }
}

export const listPendingSocialPosts = async () => {
  const { data } = await api.get('/admin/captain-points/social-posts')
  return data as Array<{
    id: string
    captain_id: string
    captain_name: string
    event_id: string | null
    event_title: string | null
    url: string
    note: string | null
    created_at: string
  }>
}

export const decideSocialPost = async (id: string, body: { status: 'approved' | 'rejected'; reason?: string }) => {
  const { data } = await api.post(`/admin/captain-points/social-posts/${id}/decide`, body)
  return data
}

export const enterWhatsappSize = async (body: {
  captainId: string
  month: string
  headcount: number
}) => {
  const { data } = await api.post('/admin/captain-points/whatsapp-sizes', body)
  return data as {
    awarded: boolean
    share: number
    goal: number
    accountCount: number
    already?: boolean
  }
}

export const recordCaptainRuleBreak = async (body: {
  captainId: string
  severity: 'rule' | 'serious'
  reason: string
}) => {
  const { data } = await api.post('/admin/captain-points/rule-breaks', body)
  return data
}

export const getCaptainMonthClose = async (month: string) => {
  const { data } = await api.get('/admin/captain-points/month', { params: { month } })
  return data as {
    close: { month: string; status: string; drafted_at: string; closed_at: string | null } | null
    results: Array<Record<string, unknown>>
    awards?: Array<Record<string, unknown>>
    saturdayBonuses?: Array<Record<string, unknown>>
    practice?: boolean
  }
}

export const getCaptainLeaderboard = async (month?: string) => {
  const { data } = await api.get('/admin/captain-points/leaderboard', { params: month ? { month } : undefined })
  return data as {
    month: string
    closed: boolean
    practice: boolean
    rows: Array<Record<string, unknown>>
    awards: Array<Record<string, unknown>>
  }
}

export const draftCaptainMonth = async (month: string) => {
  const { data } = await api.post('/admin/captain-points/month/draft', { month })
  return data
}

export const closeCaptainMonth = async (month: string) => {
  const { data } = await api.post('/admin/captain-points/month/close', { month })
  return data
}

export const listPendingCaptainRaises = async () => {
  const { data } = await api.get('/admin/captain-points/raises')
  return data as Array<Record<string, unknown>>
}

export const approveCaptainRaise = async (id: string) => {
  const { data } = await api.post(`/admin/captain-points/raises/${id}/approve`)
  return data
}

export const rejectCaptainRaise = async (id: string) => {
  const { data } = await api.post(`/admin/captain-points/raises/${id}/reject`)
  return data
}

export const listCaptainDemotions = async () => {
  const { data } = await api.get('/admin/captain-points/demotions')
  return data as Array<Record<string, unknown>>
}

export const listFlaggedMembers = async () => {
  const { data } = await api.get('/admin/captain-points/flagged')
  return data as {
    members: Array<Record<string, unknown>>
    pending: Array<Record<string, unknown>>
  }
}

export const approveMemberRemoval = async (id: string, note?: string) => {
  const { data } = await api.post(`/admin/captain-points/removals/${id}/approve`, { note })
  return data
}

export const rejectMemberRemoval = async (id: string, note?: string) => {
  const { data } = await api.post(`/admin/captain-points/removals/${id}/reject`, { note })
  return data
}

export const markCaptainDemotionReviewed = async (body: { captainId: string; month: string }) => {
  const { data } = await api.post('/admin/captain-points/demotions/reviewed', body)
  return data
}
