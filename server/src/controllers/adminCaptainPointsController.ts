import { Request, Response } from 'express'
import { query } from '../config/db.js'
import {
  CaptainDutyError,
  confirmEventAttendance,
  confirmMeetingAttendance,
  createCaptainMeeting,
  decideCaptainReport,
  listReportsForAdmin,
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
import {
  CaptainLadderError,
  approveRaise,
  closeMonth,
  draftMonth,
  getMonthClose,
  listDemotionReviews,
  listPendingRaises,
  markDemotionReviewed,
  rejectRaise,
} from '../utils/captainLadder.js'
import {
  MemberCareError,
  approveRemoval,
  listFlaggedMembersAdmin,
  listPendingRemovals,
  rejectRemoval,
} from '../utils/memberCare.js'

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
    'relegationScoreLine',
    'newMemberDays',
    'atRiskSaturdays',
    'flaggedSaturdays',
    'flagMinFollowUps',
    'removalSaturdays',
    'excuseMaxDays',
    'flaggedReturnPoints',
    'cotmFirstPoints',
    'cotmSecondPoints',
    'cotmThirdPoints',
    'programFinishPoints',
    'testimonialPoints',
    'captainProgramFinishPoints',
    'captainPostPoints',
    'captainPostCap',
    'socialPostPoints',
    'socialPostCap',
    'eventFeedbackPoints',
    'issueSolvePoints',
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
  if (src.warningsStartMonth !== undefined) {
    const m = String(src.warningsStartMonth)
    if (!/^\d{4}-\d{2}$/.test(m)) return 'warningsStartMonth must be YYYY-MM'
    patch.warningsStartMonth = m
  }
  if (src.cotmStartMonth !== undefined) {
    const m = String(src.cotmStartMonth)
    if (!/^\d{4}-\d{2}$/.test(m)) return 'cotmStartMonth must be YYYY-MM'
    patch.cotmStartMonth = m
  }
  if (src.ladderSteps !== undefined) {
    if (!Array.isArray(src.ladderSteps) || src.ladderSteps.length === 0) {
      return 'ladderSteps must be a non-empty array'
    }
    const steps: Array<{ share: number; points: number }> = []
    for (const item of src.ladderSteps) {
      const share = Number((item as { share?: unknown }).share)
      const points = Number((item as { points?: unknown }).points)
      if (!Number.isFinite(share) || share <= 0 || share > 1) return 'Each ladder share must be between 0 and 1'
      if (!Number.isInteger(points) || points < 0) return 'Each ladder points value must be a non-negative integer'
      steps.push({ share, points })
    }
    patch.ladderSteps = steps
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

export async function listReportsHandler(req: Request, res: Response) {
  try {
    const period = typeof req.query.period === 'string' ? req.query.period : undefined
    res.json(await listReportsForAdmin(period))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load reports' })
  }
}

export async function listSocialPostsHandler(_req: Request, res: Response) {
  try {
    const { listPendingSocialPosts } = await import('../utils/captainSocialPosts.js')
    res.json(await listPendingSocialPosts())
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load social posts' })
  }
}

export async function decideSocialPostHandler(req: Request, res: Response) {
  try {
    const { decideCaptainSocialPost, CaptainSocialPostError } = await import('../utils/captainSocialPosts.js')
    const status = req.body?.status
    if (status !== 'approved' && status !== 'rejected') {
      return res.status(400).json({ error: 'status must be approved or rejected' })
    }
    const result = await decideCaptainSocialPost({
      postId: String(req.params.id),
      status,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      adminId: req.user!.id,
    })
    res.json(result)
  } catch (error) {
    const { CaptainSocialPostError } = await import('../utils/captainSocialPosts.js')
    if (error instanceof CaptainSocialPostError) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Failed to review the social post' })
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

function monthParam(req: Request): string {
  return typeof req.query.month === 'string'
    ? req.query.month
    : typeof req.body?.month === 'string'
      ? req.body.month
      : ''
}

export async function getCaptainLeaderboardHandler(req: Request, res: Response) {
  try {
    const month = monthParam(req)
    const target = /^\d{4}-\d{2}$/.test(month) ? month : undefined
    const { loadLeaderboard } = await import('../utils/captainLeaderboard.js')
    const { nairobiMonthKey } = await import('../utils/captainPoints.js')
    res.json(await loadLeaderboard(target ?? nairobiMonthKey()))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load captain leaderboard' })
  }
}

export async function getMonthCloseHandler(req: Request, res: Response) {
  try {
    const month = monthParam(req)
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: 'month must be YYYY-MM' })
    res.json(await getMonthClose(month))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load month close' })
  }
}

export async function draftMonthHandler(req: Request, res: Response) {
  try {
    const month = monthParam(req)
    res.json(await draftMonth(month))
  } catch (error) {
    if (error instanceof CaptainLadderError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to draft month' })
  }
}

export async function closeMonthHandler(req: Request, res: Response) {
  try {
    const month = monthParam(req)
    res.json(await closeMonth(month, req.user!.id))
  } catch (error) {
    if (error instanceof CaptainLadderError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to close month' })
  }
}

export async function listPendingRaisesHandler(_req: Request, res: Response) {
  try {
    res.json(await listPendingRaises())
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to list raises' })
  }
}

export async function approveRaiseHandler(req: Request, res: Response) {
  try {
    res.json(await approveRaise(req.params.id, req.user!.id))
  } catch (error) {
    if (error instanceof CaptainLadderError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to approve raise' })
  }
}

export async function rejectRaiseHandler(req: Request, res: Response) {
  try {
    res.json(await rejectRaise(req.params.id, req.user!.id))
  } catch (error) {
    if (error instanceof CaptainLadderError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to reject raise' })
  }
}

export async function listDemotionReviewsHandler(_req: Request, res: Response) {
  try {
    res.json(await listDemotionReviews())
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to list demotion reviews' })
  }
}

export async function markDemotionReviewedHandler(req: Request, res: Response) {
  try {
    const captainId = typeof req.body?.captainId === 'string' ? req.body.captainId : ''
    const month = typeof req.body?.month === 'string' ? req.body.month : ''
    if (!captainId || !month) return res.status(400).json({ error: 'captainId and month are required' })
    res.json(await markDemotionReviewed(captainId, month))
  } catch (error) {
    if (error instanceof CaptainLadderError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to mark demotion reviewed' })
  }
}

export async function listFlaggedMembersHandler(_req: Request, res: Response) {
  try {
    const [members, pending] = await Promise.all([listFlaggedMembersAdmin(), listPendingRemovals()])
    res.json({ members, pending })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load flagged members' })
  }
}

export async function approveRemovalHandler(req: Request, res: Response) {
  try {
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined
    res.json(await approveRemoval(String(req.params.id), req.user!.id, note))
  } catch (error) {
    if (error instanceof MemberCareError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to approve removal' })
  }
}

export async function rejectRemovalHandler(req: Request, res: Response) {
  try {
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined
    res.json(await rejectRemoval(String(req.params.id), req.user!.id, note))
  } catch (error) {
    if (error instanceof MemberCareError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Failed to reject removal' })
  }
}
