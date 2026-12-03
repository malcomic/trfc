import { Request, Response } from 'express'
import { lockedBody, paidProgramLock } from '../config/programLaunch.js'
import { findProgram, getPublishedContent } from '../utils/programCatalog.js'
import { nairobiToday } from '../utils/nairobiDate.js'
import { loadEnrollmentState } from '../utils/programBatches.js'
import { loadProgress } from '../utils/programProgress.js'
import { createFreeze, freezeEligibility, FreezeError, isFrozenNow } from '../utils/programFreeze.js'

/** Sends the 423 and returns true while a paid program has not opened yet. Freezing would only push dates back. */
async function sendIfLocked(res: Response, programId: string): Promise<boolean> {
  const content = await getPublishedContent(programId)
  const lock = paidProgramLock(content?.page?.price, nairobiToday())
  if (!lock) return false
  res.status(423).json(lockedBody(lock))
  return true
}

/** Where the member stands on their one freeze for this program. */
async function freezeStatus(userId: string, programId: string) {
  const today = nairobiToday()
  const [state, progress] = await Promise.all([loadEnrollmentState(userId, programId), loadProgress(userId, programId)])
  const eligibility = freezeEligibility(state, progress.graduated, today)
  return {
    canFreeze: eligibility.ok,
    reason: eligibility.ok ? null : eligibility.reason,
    message: eligibility.ok ? null : eligibility.message,
    freeze: state?.freeze ?? null,
    frozenNow: isFrozenNow(state?.freeze, today),
  }
}

export const getFreeze = async (req: Request, res: Response) => {
  try {
    const row = await findProgram(req.params.program)
    if (!row) return res.status(400).json({ error: 'Unknown program' })
    if (await sendIfLocked(res, row.id)) return
    res.json(await freezeStatus(req.user!.id, row.id))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load your freeze' })
  }
}

/** Members freeze their own program. There is no coach or admin route that does this for them. */
export const startFreeze = async (req: Request, res: Response) => {
  try {
    const row = await findProgram(req.params.program)
    if (!row) return res.status(400).json({ error: 'Unknown program' })
    if (await sendIfLocked(res, row.id)) return
    const progress = await loadProgress(req.user!.id, row.id)
    await createFreeze(req.user!.id, row.id, progress.graduated)
    res.status(201).json(await freezeStatus(req.user!.id, row.id))
  } catch (error) {
    if (error instanceof FreezeError) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Failed to freeze your program' })
  }
}
