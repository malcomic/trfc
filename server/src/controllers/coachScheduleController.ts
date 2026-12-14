import { Request, Response } from 'express'
import { assertAssigned, CoachAccessError } from '../utils/coachAccess.js'
import {
  AvailabilityError,
  getCoachAvailability,
  upsertCoachAvailability,
} from '../utils/coachAvailability.js'
import {
  cancelCoachSession,
  createCoachSessions,
  getCoachSession,
  listCoachSessions,
  SessionError,
  upsertSessionAttendance,
  isSessionAttendanceStatus,
} from '../utils/coachSessions.js'
import { loadRoster } from '../utils/coachRoster.js'
import {
  createProgramReport,
  getProgramNote,
  notifyAdminsOfProgramReport,
  ProgramReportError,
  upsertProgramNote,
} from '../utils/programReports.js'
import {
  ensureSundayOccurrence,
  getSundayOccurrence,
  getSundaySettings,
  isAttendanceStatus,
  listSundayAttendance,
  listSundayOccurrences,
  listActiveMemberEmails,
  markRecapSent,
  SundayError,
  updateSundayOccurrence,
  upsertSundayAttendance,
  upsertSundaySettings,
} from '../utils/sundayCheckin.js'
import { postSundayRecap } from '../utils/groupAutoPosts.js'
import { sendEmail } from '../utils/emailService.js'
import {
  SUNDAY_RECAP_SUBJECT,
  buildSundayRecapHTML,
  buildSundayRecapText,
  siteUrl,
} from '../utils/emailTemplates.js'
import { UUID_PATTERN } from '../utils/progressEntry.js'

function coachId(req: Request): string {
  return req.user!.id
}

function handle(res: Response, error: unknown) {
  if (
    error instanceof CoachAccessError ||
    error instanceof SundayError ||
    error instanceof AvailabilityError ||
    error instanceof SessionError ||
    error instanceof ProgramReportError
  ) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

export async function getProgramNoteHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const note = await getProgramNote(coachId(req), program.id)
    res.json(note)
  } catch (error) {
    handle(res, error)
  }
}

export async function putProgramNoteHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const note = await upsertProgramNote(coachId(req), program.id, req.body?.body)
    res.json(note)
  } catch (error) {
    handle(res, error)
  }
}

export async function postProgramReport(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const report = await createProgramReport(coachId(req), program.id, req.body?.note)
    void notifyAdminsOfProgramReport(report)
    res.status(201).json({ id: report.id, createdAt: report.createdAt })
  } catch (error) {
    handle(res, error)
  }
}

export async function getSundaySettingsHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const settings = await getSundaySettings(program.id)
    const next = await ensureSundayOccurrence(program.id)
    res.json({ ...settings, nextOccurrence: next })
  } catch (error) {
    handle(res, error)
  }
}

export async function putSundaySettingsHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const settings = await upsertSundaySettings(program.id, {
      zoomLink: req.body?.zoomLink,
      agenda: req.body?.agenda,
      enabled: req.body?.enabled,
    })
    const next = await ensureSundayOccurrence(program.id)
    res.json({ ...settings, nextOccurrence: next })
  } catch (error) {
    handle(res, error)
  }
}

export async function listSundayOccurrencesHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const occurrences = await listSundayOccurrences(program.id)
    res.json({ occurrences })
  } catch (error) {
    handle(res, error)
  }
}

export async function getSundayOccurrenceHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const occurrenceId = req.params.id
    if (!UUID_PATTERN.test(occurrenceId)) return res.status(404).json({ error: 'Sunday call not found' })
    const occurrence = await getSundayOccurrence(occurrenceId)
    if (!occurrence || occurrence.programId !== program.id) {
      return res.status(404).json({ error: 'Sunday call not found' })
    }
    const [attendance, roster] = await Promise.all([
      listSundayAttendance(occurrenceId),
      loadRoster([program.id]),
    ])
    const attendanceBy = new Map(attendance.map((a) => [a.participantId, a]))
    const members = roster
      .filter((m) => m.programId === program.id && (m.stage === 'active' || m.stage === 'registered'))
      .map((m) => ({
        id: m.userId,
        name: m.name,
        gender: m.gender,
        status: attendanceBy.get(m.userId)?.status ?? null,
        markedAt: attendanceBy.get(m.userId)?.markedAt ?? null,
      }))
    res.json({ occurrence, members })
  } catch (error) {
    handle(res, error)
  }
}

export async function putSundayOccurrenceHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const occurrenceId = req.params.id
    if (!UUID_PATTERN.test(occurrenceId)) return res.status(404).json({ error: 'Sunday call not found' })
    const current = await getSundayOccurrence(occurrenceId)
    if (!current || current.programId !== program.id) {
      return res.status(404).json({ error: 'Sunday call not found' })
    }
    const occurrence = await updateSundayOccurrence(occurrenceId, {
      recordingUrl: req.body?.recordingUrl,
      zoomLink: req.body?.zoomLink,
      agenda: req.body?.agenda,
      markHeld: req.body?.markHeld === true,
    })
    res.json({ occurrence })
  } catch (error) {
    handle(res, error)
  }
}

export async function putSundayAttendanceHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const occurrenceId = req.params.id
    if (!UUID_PATTERN.test(occurrenceId)) return res.status(404).json({ error: 'Sunday call not found' })
    const occurrence = await getSundayOccurrence(occurrenceId)
    if (!occurrence || occurrence.programId !== program.id) {
      return res.status(404).json({ error: 'Sunday call not found' })
    }
    const entriesRaw = req.body?.entries
    if (!Array.isArray(entriesRaw) || entriesRaw.length === 0) {
      return res.status(400).json({ error: 'Send at least one attendance entry' })
    }
    const entries = entriesRaw.map((e: { participantId?: string; status?: unknown }) => {
      if (!e?.participantId || !UUID_PATTERN.test(e.participantId)) {
        throw new SundayError('Invalid participant', 400)
      }
      if (!isAttendanceStatus(e.status)) throw new SundayError('Invalid attendance status', 400)
      return { participantId: e.participantId, status: e.status }
    })
    const updated = await upsertSundayAttendance(occurrenceId, coachId(req), entries)
    if (req.body?.markHeld === true) {
      await updateSundayOccurrence(occurrenceId, { markHeld: true })
    }
    res.json({ updated })
  } catch (error) {
    handle(res, error)
  }
}

export async function postSundayRecapHandler(req: Request, res: Response) {
  try {
    const program = await assertAssigned(coachId(req), req.params.program)
    const occurrenceId = req.params.id
    if (!UUID_PATTERN.test(occurrenceId)) return res.status(404).json({ error: 'Sunday call not found' })
    const occurrence = await getSundayOccurrence(occurrenceId)
    if (!occurrence || occurrence.programId !== program.id) {
      return res.status(404).json({ error: 'Sunday call not found' })
    }
    const message =
      typeof req.body?.message === 'string' && req.body.message.trim()
        ? req.body.message.trim().slice(0, 2000)
        : 'Here is what we covered on the call. Catch up when you can.'
    const recordingUrl =
      typeof req.body?.recordingUrl === 'string' && req.body.recordingUrl.trim()
        ? req.body.recordingUrl.trim()
        : occurrence.recordingUrl

    if (recordingUrl && recordingUrl !== occurrence.recordingUrl) {
      await updateSundayOccurrence(occurrenceId, { recordingUrl, markHeld: true })
    } else if (!occurrence.heldAt) {
      await updateSundayOccurrence(occurrenceId, { markHeld: true })
    }

    const attendance = await listSundayAttendance(occurrenceId)
    const missedIds = new Set(
      attendance.filter((a) => a.status === 'missed').map((a) => a.participantId)
    )
    // Members with no attendance row after a held call are treated as missed for recap.
    const roster = await loadRoster([program.id])
    const active = roster.filter(
      (m) => m.programId === program.id && (m.stage === 'active' || m.stage === 'registered')
    )
    for (const m of active) {
      if (!attendance.some((a) => a.participantId === m.userId)) missedIds.add(m.userId)
    }

    const members = await listActiveMemberEmails(program.id)
    const programUrl = siteUrl(`/dashboard/programs/${program.slug}`)
    let emailed = 0
    for (const member of members) {
      if (!missedIds.has(member.userId)) continue
      const result = await sendEmail({
        to: member.email,
        subject: SUNDAY_RECAP_SUBJECT,
        html: buildSundayRecapHTML({
          memberName: member.name,
          programName: program.name,
          message,
          recordingUrl,
          programUrl,
        }),
        text: buildSundayRecapText({
          memberName: member.name,
          programName: program.name,
          message,
          recordingUrl,
          programUrl,
        }),
      })
      if (result.success) emailed += 1
    }

    const groupsPosted = await postSundayRecap({
      programId: program.id,
      occurrenceId,
      message,
      recordingUrl,
    })
    await markRecapSent(occurrenceId)
    res.json({ emailed, groupsPosted })
  } catch (error) {
    handle(res, error)
  }
}

export async function getAvailabilityHandler(req: Request, res: Response) {
  try {
    const availability = await getCoachAvailability(coachId(req))
    res.json(availability)
  } catch (error) {
    handle(res, error)
  }
}

export async function putAvailabilityHandler(req: Request, res: Response) {
  try {
    const availability = await upsertCoachAvailability(coachId(req), {
      note: req.body?.note,
      slots: req.body?.slots,
    })
    res.json(availability)
  } catch (error) {
    handle(res, error)
  }
}

export async function listSessionsHandler(req: Request, res: Response) {
  try {
    const programId = typeof req.query.program === 'string' ? req.query.program : undefined
    if (programId) await assertAssigned(coachId(req), programId)
    const sessions = await listCoachSessions(coachId(req), { programId })
    res.json({ sessions })
  } catch (error) {
    handle(res, error)
  }
}

export async function postSessionHandler(req: Request, res: Response) {
  try {
    const programId = req.body?.programId ?? null
    if (programId) await assertAssigned(coachId(req), programId)
    const sessions = await createCoachSessions(coachId(req), {
      programId,
      kind: req.body?.kind,
      title: req.body?.title,
      description: req.body?.description,
      startsAt: req.body?.startsAt,
      durationMinutes: req.body?.durationMinutes,
      seatLimit: req.body?.seatLimit,
      repeat: req.body?.repeat,
    })
    res.status(201).json({ sessions })
  } catch (error) {
    handle(res, error)
  }
}

export async function deleteSessionHandler(req: Request, res: Response) {
  try {
    const scope = req.query.scope === 'series' ? 'series' : 'one'
    const cancelled = await cancelCoachSession(req.params.id, coachId(req), scope)
    res.json({ cancelled })
  } catch (error) {
    handle(res, error)
  }
}

export async function putSessionAttendanceHandler(req: Request, res: Response) {
  try {
    const session = await getCoachSession(req.params.id, coachId(req))
    if (!session) return res.status(404).json({ error: 'Session not found' })
    const entriesRaw = req.body?.entries
    if (!Array.isArray(entriesRaw) || entriesRaw.length === 0) {
      return res.status(400).json({ error: 'Send at least one attendance entry' })
    }
    const entries = entriesRaw.map((e: { participantId?: string; status?: unknown }) => {
      if (!e?.participantId || !UUID_PATTERN.test(e.participantId)) {
        throw new SessionError('Invalid participant', 400)
      }
      if (!isSessionAttendanceStatus(e.status)) throw new SessionError('Invalid attendance status', 400)
      return { participantId: e.participantId, status: e.status }
    })
    const updated = await upsertSessionAttendance(session.id, coachId(req), entries)
    res.json({ updated })
  } catch (error) {
    handle(res, error)
  }
}
