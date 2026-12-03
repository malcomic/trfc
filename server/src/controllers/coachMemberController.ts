import { Request, Response } from 'express'
import { assertParticipantInProgram, CoachAccessError } from '../utils/coachAccess.js'
import { CoachNoteError, createNote, deleteNote, listNotes, updateNote } from '../utils/coachNotes.js'
import { hasProgressConsent, loadEntriesWithUrls, logProgressView } from '../utils/memberProgress.js'
import { checkpointStatuses } from '../utils/progressCheckpoints.js'
import { getPublishedContent } from '../utils/programCatalog.js'
import { loadProgress } from '../utils/programProgress.js'

function fail(res: Response, error: unknown) {
  if (error instanceof CoachAccessError || error instanceof CoachNoteError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

/** Notes belong to the coach who wrote them. Every query below is scoped to the signed in coach. */
export async function getNotes(req: Request, res: Response) {
  try {
    const { program } = await assertParticipantInProgram(req.user!.id, req.params.userId, req.params.program)
    res.json({ notes: await listNotes(req.user!.id, req.params.userId, program.id) })
  } catch (error) {
    fail(res, error)
  }
}

export async function postNote(req: Request, res: Response) {
  try {
    const { program } = await assertParticipantInProgram(req.user!.id, req.params.userId, req.params.program)
    const note = await createNote(req.user!.id, req.params.userId, program.id, req.body?.body)
    res.status(201).json({ note })
  } catch (error) {
    fail(res, error)
  }
}

export async function putNote(req: Request, res: Response) {
  try {
    const { program } = await assertParticipantInProgram(req.user!.id, req.params.userId, req.params.program)
    const note = await updateNote(req.user!.id, req.params.userId, program.id, req.params.noteId, req.body?.body)
    res.json({ note })
  } catch (error) {
    fail(res, error)
  }
}

export async function removeNote(req: Request, res: Response) {
  try {
    const { program } = await assertParticipantInProgram(req.user!.id, req.params.userId, req.params.program)
    await deleteNote(req.user!.id, req.params.userId, program.id, req.params.noteId)
    res.json({ ok: true })
  } catch (error) {
    fail(res, error)
  }
}

/**
 * Weigh-ins and photos for the member's coach, read only. Photo links are short-lived and each look
 * at photos is logged so a member can be told who saw them.
 */
export async function getMemberProgress(req: Request, res: Response) {
  try {
    const { program } = await assertParticipantInProgram(req.user!.id, req.params.userId, req.params.program)
    const content = await getPublishedContent(program.id)
    const totalWeeks = content?.weeks?.length ?? 0
    const progress = await loadProgress(req.params.userId, program.id, totalWeeks)

    const [consent, entries] = await Promise.all([
      hasProgressConsent(req.params.userId),
      loadEntriesWithUrls(req.params.userId, program.id),
    ])
    const checkpoints = checkpointStatuses({
      totalWeeks: progress.totalWeeks,
      openWeek: progress.openWeek,
      done: entries.filter((e) => e.checkpoint !== 'extra').map((e) => e.checkpoint),
    })
    if (entries.some((e) => e.photos.length > 0)) {
      await logProgressView(req.user!.id, req.params.userId, program.id)
    }
    res.json({ consent, checkpoints, entries })
  } catch (error) {
    fail(res, error)
  }
}
