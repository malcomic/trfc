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
