import { query } from '../config/db.js'
import {
  appendCaptainPoints,
  getCaptainPointsSettings,
  whatsappAccountGoalPercent,
  type CaptainPointsKind,
} from './captainPoints.js'

export class CaptainDutyError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'CaptainDutyError'
  }
}

type AttendanceStatus = 'present' | 'absent' | 'excused'
type AttendanceRole = 'attendee' | 'lead' | 'host'

async function deterministicUuid(seed: string): Promise<string> {
  const result = await query(`SELECT md5($1)::uuid AS id`, [seed])
  return result.rows[0].id as string
}

function classifyEvent(event: {
  points_kind?: string | null
  is_community_run?: boolean
}): 'saturday' | 'community' | 'paid' | 'midweek' {
  if (event.is_community_run || event.points_kind === 'common_run') return 'community'
  if (
    event.points_kind === 'hike' ||
    event.points_kind === 'fit_fest' ||
    event.points_kind === 'marathon'
  ) {
    return 'paid'
  }
  if (event.points_kind === 'zone_run') return 'saturday'
  return 'midweek'
}

export async function confirmEventAttendance(input: {
  eventId: string
  captainId: string
  status: AttendanceStatus
  role?: AttendanceRole
  waived?: boolean
  note?: string
  adminId: string
}) {
  const event = await query(
    `SELECT id, points_kind, is_community_run, lead_captain_id, host_region_id, cancelled_at
     FROM events WHERE id = $1`,
    [input.eventId]
  )
  if (!event.rows[0] || event.rows[0].cancelled_at) {
    throw new CaptainDutyError('Event not found or cancelled', 404)
  }
  const captain = await query(
    `SELECT user_id, region_id FROM captains WHERE user_id = $1 AND status = 'active'`,
    [input.captainId]
  )
  if (!captain.rows[0]) throw new CaptainDutyError('Captain not found', 404)

  let role: AttendanceRole = input.role ?? 'attendee'
  if (event.rows[0].lead_captain_id === input.captainId) role = 'lead'
  if (event.rows[0].host_region_id && event.rows[0].host_region_id === captain.rows[0].region_id) {
    role = 'host'
  }

  await query(
    `INSERT INTO captain_event_attendance
       (event_id, captain_id, status, role, waived, note, confirmed_by, confirmed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (event_id, captain_id) DO UPDATE SET
       status = EXCLUDED.status,
       role = EXCLUDED.role,
       waived = EXCLUDED.waived,
       note = EXCLUDED.note,
       confirmed_by = EXCLUDED.confirmed_by,
       confirmed_at = NOW()`,
    [
      input.eventId,
      input.captainId,
      input.status,
      role,
      !!input.waived,
      input.note ?? null,
      input.adminId,
    ]
  )

  const settings = await getCaptainPointsSettings()
  const category = classifyEvent(event.rows[0])
  const sourceId = await deterministicUuid(`event_attendance:${input.captainId}:${input.eventId}`)

  if (input.status === 'present') {
    let award: { kind: CaptainPointsKind; points: number; note: string } | null = null

    if (role === 'host') {
      award = {
        kind: 'host_community',
        points: settings.hostCommunityPoints,
        note: 'Hosted community run',
      }
    } else if (category === 'community') {
      award = {
        kind: 'present_community',
        points: settings.presentCommunityPoints,
        note: 'Present at community run',
      }
    } else if (category === 'paid') {
      award = {
        kind: 'present_paid',
        points: settings.presentPaidPoints,
        note: 'Present at paid event',
      }
    } else if (category === 'saturday' && role === 'lead') {
      award = {
        kind: 'lead_saturday',
        points: settings.leadSaturdayPoints,
        note: 'Led Saturday walk/run',
      }
    } else if (category === 'midweek') {
      award = {
        kind: 'lead_midweek',
        points: settings.leadMidweekPoints,
        note: 'Led midweek activity',
      }
    }

    if (award) {
      await appendCaptainPoints({
        captainId: input.captainId,
        points: award.points,
        kind: award.kind,
        sourceType: 'event_attendance',
        sourceId,
        createdBy: input.adminId,
        note: award.note,
      })
    }
  } else if (input.status === 'absent' && !input.waived) {
    let kind: CaptainPointsKind = 'miss_community'
    let penalty = settings.missCommunityPenalty
    if (role === 'host') {
      kind = 'miss_host_community'
      penalty = settings.missHostCommunityPenalty
    } else if (category === 'paid') {
      kind = 'miss_paid'
      penalty = settings.missPaidPenalty
    } else if (role === 'lead') {
      kind = 'miss_lead_saturday'
      penalty = settings.missLeadSaturdayPenalty
    } else if (category === 'saturday') {
      kind = 'miss_community'
      penalty = settings.missCommunityPenalty
    }

    await appendCaptainPoints({
      captainId: input.captainId,
      points: -penalty,
      kind,
      sourceType: 'event_attendance',
      sourceId,
      createdBy: input.adminId,
      note: input.note || 'Missed event',
    })
  }

  return { ok: true, role }
}

export async function createCaptainMeeting(input: {
  title?: string
  meetingAt: string
  adminId: string
}) {
  const result = await query(
    `INSERT INTO captain_meetings (title, meeting_at, created_by)
     VALUES ($1, $2, $3)
     RETURNING id, title, meeting_at, created_at`,
    [input.title?.trim() || 'Bi-weekly meeting', input.meetingAt, input.adminId]
  )
  return result.rows[0]
}

export async function listCaptainMeetings(limit = 40) {
  const result = await query(
    `SELECT id, title, meeting_at, created_at
     FROM captain_meetings
     ORDER BY meeting_at DESC
     LIMIT $1`,
    [Math.min(100, Math.max(1, limit))]
  )
  return result.rows
}

export async function confirmMeetingAttendance(input: {
  meetingId: string
  captainId: string
  status: AttendanceStatus
  waived?: boolean
  note?: string
  adminId: string
}) {
  const meeting = await query(`SELECT id FROM captain_meetings WHERE id = $1`, [input.meetingId])
  if (!meeting.rows[0]) throw new CaptainDutyError('Meeting not found', 404)

  await query(
    `INSERT INTO captain_meeting_attendance
       (meeting_id, captain_id, status, waived, note, confirmed_by, confirmed_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (meeting_id, captain_id) DO UPDATE SET
       status = EXCLUDED.status,
       waived = EXCLUDED.waived,
       note = EXCLUDED.note,
       confirmed_by = EXCLUDED.confirmed_by,
       confirmed_at = NOW()`,
    [
      input.meetingId,
      input.captainId,
      input.status,
      !!input.waived,
      input.note ?? null,
      input.adminId,
    ]
  )

  const settings = await getCaptainPointsSettings()
  const sourceId = await deterministicUuid(
    `meeting_attendance:${input.captainId}:${input.meetingId}`
  )
  if (input.status === 'present') {
    await appendCaptainPoints({
      captainId: input.captainId,
      points: settings.meetingPoints,
      kind: 'meeting',
      sourceType: 'meeting_attendance',
      sourceId,
      createdBy: input.adminId,
      note: 'Attended bi-weekly meeting',
    })
  } else if (input.status === 'absent' && !input.waived) {
    await appendCaptainPoints({
      captainId: input.captainId,
      points: -settings.missMeetingPenalty,
      kind: 'miss_meeting',
      sourceType: 'meeting_attendance',
      sourceId,
      createdBy: input.adminId,
      note: input.note || 'Missed bi-weekly meeting',
    })
  }
  return { ok: true }
}

export async function decideCaptainReport(input: {
  captainId: string
  periodKey: string
  status: 'on_time' | 'late' | 'missing'
  note?: string
  adminId: string
}) {
  const result = await query(
    `INSERT INTO captain_reports (captain_id, period_key, status, decided_by, decided_at, note)
     VALUES ($1, $2, $3, $4, NOW(), $5)
     ON CONFLICT (captain_id, period_key) DO UPDATE SET
       status = EXCLUDED.status,
       decided_by = EXCLUDED.decided_by,
       decided_at = NOW(),
       note = EXCLUDED.note
     RETURNING id`,
    [input.captainId, input.periodKey, input.status, input.adminId, input.note ?? null]
  )
  const settings = await getCaptainPointsSettings()
  const reportId = result.rows[0].id as string
  if (input.status === 'on_time') {
    await appendCaptainPoints({
      captainId: input.captainId,
      points: settings.reportOnTimePoints,
      kind: 'report_on_time',
      sourceType: 'captain_report',
      sourceId: reportId,
      createdBy: input.adminId,
      note: `Report on time (${input.periodKey})`,
    })
  } else {
    await appendCaptainPoints({
      captainId: input.captainId,
      points: -settings.reportLatePenalty,
      kind: 'report_late',
      sourceType: 'captain_report',
      sourceId: reportId,
      createdBy: input.adminId,
      note: `Report ${input.status} (${input.periodKey})`,
    })
  }
  return { id: reportId }
}

export async function enterWhatsappGroupSize(input: {
  captainId: string
  month: string
  headcount: number
  adminId: string
}) {
  if (!/^\d{4}-\d{2}$/.test(input.month)) {
    throw new CaptainDutyError('Month must be YYYY-MM', 400)
  }
  if (!Number.isFinite(input.headcount) || input.headcount < 0) {
    throw new CaptainDutyError('Headcount must be a non-negative number', 400)
  }

  await query(
    `INSERT INTO captain_whatsapp_group_sizes (captain_id, month, headcount, entered_by, entered_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (captain_id, month) DO UPDATE SET
       headcount = EXCLUDED.headcount,
       entered_by = EXCLUDED.entered_by,
       entered_at = NOW()`,
    [input.captainId, input.month, input.headcount, input.adminId]
  )

  const accounts = await query(
    `SELECT COUNT(*)::int AS n FROM users
     WHERE captain_id = $1 AND deletion_requested_at IS NULL AND role = 'member'`,
    [input.captainId]
  )
  const accountCount = Number(accounts.rows[0]?.n ?? 0)
  const goal = whatsappAccountGoalPercent(input.month)
  if (input.headcount === 0) {
    return { awarded: false, share: 0, goal, accountCount }
  }

  const share = (accountCount / input.headcount) * 100
  if (share + 1e-9 < goal) {
    return { awarded: false, share, goal, accountCount }
  }

  const settings = await getCaptainPointsSettings()
  const sourceId = await deterministicUuid(`whatsapp:${input.captainId}:${input.month}`)
  const row = await appendCaptainPoints({
    captainId: input.captainId,
    points: settings.whatsappShareGoalPoints,
    kind: 'whatsapp_share_goal',
    month: input.month,
    sourceType: 'whatsapp_size',
    sourceId,
    createdBy: input.adminId,
    note: `WhatsApp account share ${share.toFixed(1)}% ≥ ${goal}%`,
  })

  return { awarded: !!row, share, goal, accountCount, already: !row }
}

export async function recordRuleBreak(input: {
  captainId: string
  severity: 'rule' | 'serious'
  reason: string
  adminId: string
}) {
  const reason = input.reason.trim()
  if (reason.length < 3) throw new CaptainDutyError('Give a short reason', 400)
  const settings = await getCaptainPointsSettings()
  const points =
    input.severity === 'serious' ? -settings.seriousBreachPenalty : -settings.ruleBreakPenalty
  const kind = input.severity === 'serious' ? 'serious_breach' : 'rule_break'

  const inserted = await query(
    `INSERT INTO captain_rule_breaks (captain_id, severity, points, reason, created_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, created_at`,
    [input.captainId, input.severity, points, reason, input.adminId]
  )
  await appendCaptainPoints({
    captainId: input.captainId,
    points,
    kind,
    sourceType: 'rule_break',
    sourceId: inserted.rows[0].id,
    createdBy: input.adminId,
    note: reason,
  })
  return inserted.rows[0]
}

export async function listActiveCaptains() {
  const result = await query(
    `SELECT c.user_id AS id, u.name, r.name AS zone_name, r.id AS zone_id
     FROM captains c
     JOIN users u ON u.id = c.user_id
     JOIN regions r ON r.id = c.region_id
     WHERE c.status = 'active'
     ORDER BY r.name, u.name`
  )
  return result.rows
}

export async function getEventAttendance(eventId: string) {
  const result = await query(
    `SELECT cea.*, u.name AS captain_name
     FROM captain_event_attendance cea
     JOIN users u ON u.id = cea.captain_id
     WHERE cea.event_id = $1
     ORDER BY u.name`,
    [eventId]
  )
  return result.rows
}

export async function listCaptainLedgerAdmin(opts: {
  captainId?: string
  month?: string
  limit?: number
}) {
  const limit = Math.min(200, Math.max(1, opts.limit ?? 50))
  const params: unknown[] = []
  const filters: string[] = []
  if (opts.captainId) {
    params.push(opts.captainId)
    filters.push(`l.captain_id = $${params.length}`)
  }
  if (opts.month) {
    params.push(opts.month)
    filters.push(`l.month = $${params.length}`)
  }
  params.push(limit)
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : ''
  const result = await query(
    `SELECT l.*, u.name AS captain_name
     FROM captain_points_ledger l
     JOIN users u ON u.id = l.captain_id
     ${where}
     ORDER BY l.created_at DESC
     LIMIT $${params.length}`,
    params
  )
  return result.rows
}
