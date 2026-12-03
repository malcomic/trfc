import { Request, Response } from 'express'
import { handlePainFlag, listPainFlags as loadPainFlags, PainFlagError } from '../utils/painFlags.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Pain and injury flags from coaches. Open ones first by default. */
export async function listPainFlags(req: Request, res: Response) {
  try {
    const status = req.query.status === 'handled' ? 'handled' : req.query.status === 'all' ? 'all' : 'open'
    const flags = await loadPainFlags(status)
    res.json({ flags })
  } catch (error) {
    console.error('Error fetching pain flags:', error)
    res.status(500).json({ error: 'Failed to fetch pain flags' })
  }
}

/** Marks a flag as handled by the admin who followed up. */
export async function handleFlag(req: Request, res: Response) {
  try {
    if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Pain flag not found' })
    const flag = await handlePainFlag(req.params.id, req.user!.id)
    res.json({ flag })
  } catch (error) {
    if (error instanceof PainFlagError) return res.status(error.status).json({ error: error.message })
    console.error('Error handling pain flag:', error)
    res.status(500).json({ error: 'Failed to update the pain flag' })
  }
}
