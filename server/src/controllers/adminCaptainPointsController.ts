import { Request, Response } from 'express'
import { query } from '../config/db.js'
import {
  CaptainDutyError,
  confirmEventAttendance,
  confirmMeetingAttendance,
  createCaptainMeeting,
  decideCaptainReport,
  enterWhatsappGroupSize,
  getEventAttendance,
  listActiveCaptains,
  listCaptainLedgerAdmin,
  listCaptainMeetings,
  recordRuleBreak,
} from '../utils/captainDuties.js'
import {
  getCaptainPointsSettings,
  updateCaptainPointsSettings,
  type CaptainPointsSettings,
} from '../utils/captainPoints.js'

function parseSettingsPatch(body: unknown): Partial<CaptainPointsSettings> | string {
  if (!body || typeof body !== 'object') return 'Invalid body'
  const src = body as Record<string, unknown>
  const patch: Partial<CaptainPointsSettings> = {}
  const intKeys: (keyof CaptainPointsSettings)[] = [
    'leadSaturdayPoints',
    'leadMidweekPoints',
    'presentCommunityPoints',
    'hostCommunityPoints',
    'presentPaidPoints',
    'meetingPoints',
    'reportOnTimePoints',
    'scanSaturdayPoints',
    'scanCommunityPoints',
    'scanPaidPoints',
    'signupActivityPoints',
    'signupActivityCap',
    'welcomePoints',
    'friendReferralPoints',
    'membershipPoints',
    'programPoints',
    'merchPoints',
    'followUpPoints',
    'followUpCap',
    'whatsappShareGoalPoints',
    'saturdayAttendanceBonusPoints',
    'missPaidPenalty',
    'missHostCommunityPenalty',
    'missLeadSaturdayPenalty',
    'missCommunityPenalty',
    'missMeetingPenalty',
    'reportLatePenalty',
    'ruleBreakPenalty',
    'seriousBreachPenalty',
    'monthlySafeLine',
  ]
  for (const key of intKeys) {
    if (src[key] === undefined) continue
    const n = Number(src[key])
    if (!Number.isFinite(n) || !Number.isInteger(n)) return `${key} must be an integer`
    patch[key] = n as never
  }
  if (src.pointsStartMonth !== undefined) {
    const m = String(src.pointsStartMonth)
    if (!/^\d{4}-\d{2}$/.test(m)) return 'pointsStartMonth must be YYYY-MM'
    patch.pointsStartMonth = m
  }
  return patch
}

export async function getCaptainPointsSettingsHandler(_req: Request, res: Response) {
  try {
    res.json(await getCaptainPointsSettings({ fresh: true }))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load captain points settings' })
  }
}

export async function putCaptainPointsSettingsHandler(req: Request, res: Response) {
  try {
    const parsed = parseSettingsPatch(req.body)
    if (typeof parsed === 'string') return res.status(400).json({ error: parsed })
    const next = await updateCaptainPointsSettings(parsed, req.user!.id)
    res.json(next)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to update captain points settings' })
  }
}

export async function listCaptainPointsLedgerHandler(req: Request, res: Response) {
  try {
    const captainId = typeof req.query.captainId === 'string' ? req.query.captainId : undefined
    const month = typeof req.query.month === 'string' ? req.query.month : undefined
    const rows = await listCaptainLedgerAdmin({ captainId, month })
    res.json(rows)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load ledger' })
  }
}

export async function listDutyCaptainsHandler(_req: Request, res: Response) {
  try {
    res.json(await listActiveCaptains())
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to list captains' })
  }
}

export async function listDutyEventsHandler(req: Request, res: Response) {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40))
    const result = await query(
      `SELECT id, title, event_date, ends_at, points_kind, is_community_run,
              lead_captain_id, host_region_id, cancelled_at
       FROM events
       WHERE cancelled_at IS NULL
         AND (ends_at IS NULL OR ends_at < NOW() OR event_date < CURRENT_DATE)
       ORDER BY event_date DESC
       LIMIT $1`,
      [limit]
    )
    res.json(result.rows)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to list events' })
  }
}

export async function getEventAttendanceHandler(req: Request, res: Response) {
  try {
    res.json(await getEventAttendance(req.params.eventId))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load attendance' })
  }
}

export async function confirmEventAttendanceHandler(req: Request, res: Response) {
  try {
    const captainId = typeof req.body?.captainId === 'string' ? req.body.captainId : ''
    const status = req.body?.status
    if (!captainId || !['present', 'absent', 'excused'].includes(status)) {
      return res.status(400).json({ error: 'captainId and status are required' })
    }
    const role =
      req.body?.role === 'lead' || req.body?.role === 'host' || req.body?.role === 'attendee'
        ? req.body.role
        : undefined
    const result = await confirmEventAttendance({
      eventId: req.params.eventId,
      captainId,
      status,
      role,
      waived: !!req.body?.waived,
      note: typeof req.body?.note === 'string' ? req.body.note : undefined,
      adminId: req.user!.id,
    })
    res.json(result)
  } catch (error) {
    if (error instanceof CaptainDutyError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to confirm attendance' })
  }
}

export async function listMeetingsHandler(_req: Request, res: Response) {
  try {
    res.json(await listCaptainMeetings())
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to list meetings' })
  }
}

export async function createMeetingHandler(req: Request, res: Response) {
  try {
    const meetingAt = typeof req.body?.meetingAt === 'string' ? req.body.meetingAt : ''
    if (!meetingAt) return res.status(400).json({ error: 'meetingAt is required' })
    const row = await createCaptainMeeting({
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      meetingAt,
      adminId: req.user!.id,
    })
    res.status(201).json(row)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to create meeting' })
  }
}

export async function confirmMeetingAttendanceHandler(req: Request, res: Response) {
  try {
    const captainId = typeof req.body?.captainId === 'string' ? req.body.captainId : ''
    const status = req.body?.status
    if (!captainId || !['present', 'absent', 'excused'].includes(status)) {
      return res.status(400).json({ error: 'captainId and status are required' })
    }
    const result = await confirmMeetingAttendance({
      meetingId: req.params.meetingId,
      captainId,
      status,
      waived: !!req.body?.waived,
      note: typeof req.body?.note === 'string' ? req.body.note : undefined,
      adminId: req.user!.id,
    })
    res.json(result)
  } catch (error) {
    if (error instanceof CaptainDutyError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to confirm meeting attendance' })
  }
}

export async function decideReportHandler(req: Request, res: Response) {
  try {
    const captainId = typeof req.body?.captainId === 'string' ? req.body.captainId : ''
    const periodKey = typeof req.body?.periodKey === 'string' ? req.body.periodKey.trim() : ''
    const status = req.body?.status
    if (!captainId || !periodKey || !['on_time', 'late', 'missing'].includes(status)) {
      return res.status(400).json({ error: 'captainId, periodKey, and status are required' })
    }
    const result = await decideCaptainReport({
      captainId,
      periodKey,
      status,
      note: typeof req.body?.note === 'string' ? req.body.note : undefined,
      adminId: req.user!.id,
    })
    res.json(result)
  } catch (error) {
    if (error instanceof CaptainDutyError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to decide report' })
  }
}

export async function enterWhatsappSizeHandler(req: Request, res: Response) {
  try {
    const captainId = typeof req.body?.captainId === 'string' ? req.body.captainId : ''
    const month = typeof req.body?.month === 'string' ? req.body.month : ''
    const headcount = Number(req.body?.headcount)
    if (!captainId || !month) {
      return res.status(400).json({ error: 'captainId and month are required' })
    }
    const result = await enterWhatsappGroupSize({
      captainId,
      month,
      headcount,
      adminId: req.user!.id,
    })
    res.json(result)
  } catch (error) {
    if (error instanceof CaptainDutyError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to save WhatsApp size' })
  }
}

export async function recordRuleBreakHandler(req: Request, res: Response) {
  try {
    const captainId = typeof req.body?.captainId === 'string' ? req.body.captainId : ''
    const severity = req.body?.severity
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : ''
    if (!captainId || !['rule', 'serious'].includes(severity)) {
      return res.status(400).json({ error: 'captainId and severity are required' })
    }
    const result = await recordRuleBreak({
      captainId,
      severity,
      reason,
      adminId: req.user!.id,
    })
    res.status(201).json(result)
  } catch (error) {
    if (error instanceof CaptainDutyError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to record rule break' })
  }
}
