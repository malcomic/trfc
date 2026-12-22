import { Request, Response } from 'express'
import { getClient, query } from '../config/db.js'
import { findProgramById, getPublishedContent } from '../utils/programCatalog.js'
import { isValidDay, nairobiToday } from '../utils/nairobiDate.js'
import {
  listProgramBatches,
  loadBatches,
  parsePlacesLimit,
  validateBatchInput,
  type BatchInfo,
} from '../utils/programBatches.js'

async function enrolledCounts(programId: string): Promise<Map<string, number>> {
  const result = await query(
    `SELECT batch_id, COUNT(*)::int AS cnt
     FROM program_enrollments
     WHERE program = $1 AND batch_id IS NOT NULL
     GROUP BY batch_id`,
    [programId]
  )
  return new Map(result.rows.map((r: { batch_id: string; cnt: number }) => [r.batch_id, Number(r.cnt)]))
}

function present(batch: BatchInfo, enrolled: number, today: string) {
  const lastWeek = batch.weekOpens[batch.weekOpens.length - 1]
  return {
    id: batch.id,
    name: batch.name,
    status: batch.status,
    startDate: batch.startDate,
    enrolClosesOn: batch.enrolClosesOn,
    graduationDate: batch.graduationDate,
    weekOpens: batch.weekOpens,
    placesLimit: batch.placesLimit,
    enrolledCount: enrolled,
    phase:
      batch.status === 'cancelled'
        ? 'cancelled'
        : today < batch.startDate
          ? 'upcoming'
          : batch.graduationDate && today > batch.graduationDate
            ? 'finished'
            : lastWeek && today >= lastWeek
              ? 'final_week'
              : 'running',
  }
}

export const listBatches = async (req: Request, res: Response) => {
  try {
    const program = await findProgramById(req.params.id)
    if (!program) return res.status(404).json({ error: 'Program not found' })
    const [batches, counts] = await Promise.all([listProgramBatches(program.id), enrolledCounts(program.id)])
    const today = nairobiToday()
    const content = await getPublishedContent(program.id)
    res.json({
      totalWeeks: content?.weeks?.length ?? 0,
      batches: batches.map((b) => present(b, counts.get(b.id) ?? 0, today)),
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load batches' })
  }
}

export const createBatch = async (req: Request, res: Response) => {
  const client = await getClient()
  try {
    const program = await findProgramById(req.params.id)
    if (!program) return res.status(404).json({ error: 'Program not found' })
    const content = await getPublishedContent(program.id)
    const totalWeeks = content?.weeks?.length ?? 0
    const check = validateBatchInput(req.body ?? {}, totalWeeks, nairobiToday())
    if (!check.ok) return res.status(400).json({ error: check.error })
    const { value } = check

    await client.query('BEGIN')
    const inserted = await client.query(
      `INSERT INTO program_batches (program_id, name, start_date, enrol_closes_on, graduation_date, places_limit, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        program.id,
        value.name,
        value.startDate,
        value.enrolClosesOn,
        value.graduationDate,
        value.placesLimit,
        req.user!.id,
      ]
    )
    const batchId = inserted.rows[0].id as string
    for (let i = 0; i < value.weekOpens.length; i++) {
      await client.query(`INSERT INTO program_batch_weeks (batch_id, week, opens_on) VALUES ($1, $2, $3)`, [
        batchId,
        i + 1,
        value.weekOpens[i],
      ])
    }
    await client.query('COMMIT')

    const batch = (await loadBatches([batchId])).get(batchId) as BatchInfo
    res.status(201).json({ batch: present(batch, 0, nairobiToday()) })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    console.error(error)
    res.status(500).json({ error: 'Failed to create the batch' })
  } finally {
    client.release()
  }
}

export const updateBatch = async (req: Request, res: Response) => {
  const client = await getClient()
  try {
    const program = await findProgramById(req.params.id)
    if (!program) return res.status(404).json({ error: 'Program not found' })
    const existing = (await loadBatches([req.params.batchId])).get(req.params.batchId)
    if (!existing || existing.programId !== program.id) return res.status(404).json({ error: 'Batch not found' })
    if (existing.status === 'cancelled') return res.status(409).json({ error: 'This batch is cancelled' })

    const enrolled = (await enrolledCounts(program.id)).get(existing.id) ?? 0
    const body = req.body ?? {}

    if (enrolled > 0) {
      // Dates are fixed once members are in. Name, close date, and places limit are still safe to change.
      const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : existing.name
      const closes = body.enrolClosesOn ?? existing.enrolClosesOn
      if (!isValidDay(closes) || closes > existing.startDate) {
        return res.status(400).json({ error: 'Enrolment must close on or before the start date' })
      }
      const placesLimit = parsePlacesLimit(body.placesLimit, existing.placesLimit)
      if (placesLimit === null) {
        return res.status(400).json({ error: 'Places limit must be a whole number of at least 1' })
      }
      await query(
        `UPDATE program_batches SET name = $1, enrol_closes_on = $2, places_limit = $3, updated_at = NOW() WHERE id = $4`,
        [name, closes, placesLimit, existing.id]
      )
    } else {
      const content = await getPublishedContent(program.id)
      const check = validateBatchInput(
        {
          name: body.name ?? existing.name,
          startDate: body.startDate ?? existing.startDate,
          enrolClosesOn: body.enrolClosesOn ?? existing.enrolClosesOn,
          graduationDate: body.graduationDate ?? existing.graduationDate,
          weekOpens: body.weekOpens ?? (body.startDate ? undefined : existing.weekOpens),
          placesLimit: body.placesLimit ?? existing.placesLimit,
        },
        content?.weeks?.length ?? 0,
        nairobiToday()
      )
      if (!check.ok) return res.status(400).json({ error: check.error })
      const { value } = check
      await client.query('BEGIN')
      await client.query(
        `UPDATE program_batches
         SET name = $1, start_date = $2, enrol_closes_on = $3, graduation_date = $4, places_limit = $5, updated_at = NOW()
         WHERE id = $6`,
        [value.name, value.startDate, value.enrolClosesOn, value.graduationDate, value.placesLimit, existing.id]
      )
      await client.query(`DELETE FROM program_batch_weeks WHERE batch_id = $1`, [existing.id])
      for (let i = 0; i < value.weekOpens.length; i++) {
        await client.query(`INSERT INTO program_batch_weeks (batch_id, week, opens_on) VALUES ($1, $2, $3)`, [
          existing.id,
          i + 1,
          value.weekOpens[i],
        ])
      }
      await client.query('COMMIT')
    }

    const batch = (await loadBatches([existing.id])).get(existing.id) as BatchInfo
    res.json({ batch: present(batch, enrolled, nairobiToday()) })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    console.error(error)
    res.status(500).json({ error: 'Failed to update the batch' })
  } finally {
    client.release()
  }
}

export const cancelBatch = async (req: Request, res: Response) => {
  try {
    const program = await findProgramById(req.params.id)
    if (!program) return res.status(404).json({ error: 'Program not found' })
    const existing = (await loadBatches([req.params.batchId])).get(req.params.batchId)
    if (!existing || existing.programId !== program.id) return res.status(404).json({ error: 'Batch not found' })
    const enrolled = (await enrolledCounts(program.id)).get(existing.id) ?? 0
    if (enrolled > 0) {
      return res.status(409).json({ error: `${enrolled} member${enrolled === 1 ? ' is' : 's are'} in this batch, so it cannot be cancelled.` })
    }
    await query(`UPDATE program_batches SET status = 'cancelled', updated_at = NOW() WHERE id = $1`, [existing.id])
    const batch = (await loadBatches([existing.id])).get(existing.id) as BatchInfo
    res.json({ batch: present(batch, 0, nairobiToday()) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to cancel the batch' })
  }
}
