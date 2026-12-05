import { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { query } from '../config/db.js'
import { deletePrivateRaw, uploadPrivatePdf } from '../utils/cloudinary.js'
import {
  BONUS_GUIDE_FOLDER,
  BONUS_NUMBERS,
  adminBonusSlotFromRow,
  parseBonusGuideUpdate,
  parseBonusNumber,
  resolveBonusTitle,
} from '../utils/decemberBonusGuides.js'
import {
  GUIDE_SIZE_ERROR,
  GUIDE_TYPE_ERROR,
  MAX_GUIDE_BYTES,
  cleanGuideFileName,
  isPdf,
} from '../utils/memberGuides.js'

const bonusUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_GUIDE_BYTES, files: 1 },
}).single('file')

/** Reads an optional PDF from the `file` field; contents are checked by the handler. */
export function receiveBonusGuideFile(req: Request, res: Response, next: NextFunction) {
  bonusUpload(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: GUIDE_SIZE_ERROR })
    }
    if (error) return res.status(400).json({ error: 'We could not read that file. Please try again.' })
    next()
  })
}

export async function listDecemberBonusGuides(_req: Request, res: Response) {
  try {
    const result = await query('SELECT * FROM december_bonus_guides ORDER BY bonus_number')
    const byNumber = new Map(result.rows.map((row: any) => [Number(row.bonus_number), row]))
    res.json(BONUS_NUMBERS.map((n) => adminBonusSlotFromRow(byNumber.get(n) ?? null, n)))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to load December bonuses' })
  }
}

export async function upsertDecemberBonusGuide(req: Request, res: Response) {
  const bonusNumber = parseBonusNumber(req.params.n)
  if (!bonusNumber) return res.status(404).json({ error: 'Bonus not found' })

  const parsed = parseBonusGuideUpdate(req.body)
  if (!parsed.ok) return res.status(400).json({ error: parsed.error })
  if (req.file && !isPdf(req.file.buffer)) return res.status(400).json({ error: GUIDE_TYPE_ERROR })

  let newPublicId: string | null = null
  try {
    const existing = await query('SELECT * FROM december_bonus_guides WHERE bonus_number = $1', [bonusNumber])
    const current = existing.rows[0] ?? null

    if (!current && !req.file) {
      return res.status(400).json({ error: 'Choose a PDF to upload' })
    }

    const titleParsed = resolveBonusTitle(bonusNumber, req.body?.title, current?.title)
    if (!titleParsed.ok) return res.status(400).json({ error: titleParsed.error })
    const title = titleParsed.value
    const description =
      parsed.value.description !== undefined
        ? parsed.value.description
        : ((current?.description as string) ?? '')
    const isPublished =
      parsed.value.isPublished !== undefined
        ? parsed.value.isPublished
        : current
          ? Boolean(current.is_published)
          : false

    let publicId = current?.public_id as string | undefined
    let fileName = current?.file_name as string | undefined
    let bytes = current ? Number(current.bytes) || 0 : 0

    if (req.file) {
      const uploaded = await uploadPrivatePdf(req.file.buffer, BONUS_GUIDE_FOLDER)
      newPublicId = uploaded.publicId
      publicId = uploaded.publicId
      fileName = cleanGuideFileName(req.file.originalname, title)
      bytes = uploaded.bytes
    }

    const result = await query(
      `INSERT INTO december_bonus_guides
         (bonus_number, title, description, public_id, file_name, bytes, is_published, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (bonus_number) DO UPDATE SET
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         public_id = EXCLUDED.public_id,
         file_name = EXCLUDED.file_name,
         bytes = EXCLUDED.bytes,
         is_published = EXCLUDED.is_published,
         updated_at = NOW()
       RETURNING *`,
      [
        bonusNumber,
        title,
        description,
        publicId,
        fileName,
        bytes,
        isPublished,
        req.user?.id ?? null,
      ]
    )

    if (newPublicId && current?.public_id) {
      await deletePrivateRaw(current.public_id).catch((error) =>
        console.error('Failed to delete old December bonus file:', error)
      )
    }

    res.json(adminBonusSlotFromRow(result.rows[0], bonusNumber))
  } catch (error) {
    if (newPublicId) await deletePrivateRaw(newPublicId).catch(() => undefined)
    console.error('Failed to save December bonus guide:', error)
    res.status(500).json({ error: 'Failed to save the December bonus guide' })
  }
}

export async function deleteDecemberBonusGuide(req: Request, res: Response) {
  const bonusNumber = parseBonusNumber(req.params.n)
  if (!bonusNumber) return res.status(404).json({ error: 'Bonus not found' })
  try {
    const result = await query(
      'DELETE FROM december_bonus_guides WHERE bonus_number = $1 RETURNING public_id',
      [bonusNumber]
    )
    if (!result.rows[0]) return res.status(404).json({ error: 'Bonus not found' })
    await deletePrivateRaw(result.rows[0].public_id).catch((error) =>
      console.error('Failed to delete December bonus file:', error)
    )
    res.json({ ok: true })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to delete the December bonus guide' })
  }
}
