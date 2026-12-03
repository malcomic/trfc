import type { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { query } from '../config/db.js'
import {
  PROGRESS_MAX_PHOTOS,
  PROGRESS_MAX_WEIGHT_KG,
  PROGRESS_MIN_WEIGHT_KG,
} from '../config/coaching.js'
import { nairobiToday } from '../utils/nairobiDate.js'
import { findProgram } from '../utils/programCatalog.js'
import { loadProgress } from '../utils/programProgress.js'
import {
  deleteEntry,
  deletePhoto,
  loadProgressState,
  photoLinkForOwner,
  saveEntry,
  setProgressConsent,
  type UploadedPhoto,
} from '../utils/memberProgress.js'
import { parseCheckpoint, parseWeightKg, PHOTO_ANGLES, ProgressError, type PhotoAngle } from '../utils/progressEntry.js'

export const MAX_PROGRESS_PHOTO_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROGRESS_PHOTO_BYTES, files: PROGRESS_MAX_PHOTOS },
  fileFilter: (_req, file, cb) =>
    ALLOWED_TYPES.includes(file.mimetype) ? cb(null, true) : cb(new ProgressError('Photos must be JPG, PNG, WebP or HEIC', 400)),
}).fields(PHOTO_ANGLES.map((name) => ({ name, maxCount: 1 })))

/** Reads up to three photos from the fields `front`, `side` and `back`. */
export function receiveProgressPhotos(req: Request, res: Response, next: NextFunction) {
  photoUpload(req, res, (error: unknown) => {
    if (error instanceof ProgressError) return res.status(error.status).json({ error: error.message })
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Each photo must be 5 MB or smaller' })
    }
    if (error) return res.status(400).json({ error: 'Could not read the photos' })
    next()
  })
}

function handleError(res: Response, error: unknown, fallback: string) {
  if (error instanceof ProgressError) return res.status(error.status).json({ error: error.message })
  console.error(error)
  return res.status(500).json({ error: fallback })
}

/** The program row and the member's active enrolment, or null after sending the error. */
async function resolve(req: Request, res: Response) {
  const program = await findProgram(req.params.program)
  if (!program) {
    res.status(400).json({ error: 'Unknown program' })
    return null
  }
  const enrollment = await query(
    `SELECT id FROM program_enrollments WHERE user_id = $1 AND program = $2 AND status = 'active'`,
    [req.user!.id, program.id]
  )
  if (!enrollment.rows[0]) {
    res.status(403).json({ error: 'You are not enrolled in this program' })
    return null
  }
  return { program, enrollmentId: enrollment.rows[0].id as string }
}

export async function getBodyProgress(req: Request, res: Response) {
  try {
    const found = await resolve(req, res)
    if (!found) return
    const progress = await loadProgress(req.user!.id, found.program.id)
    const state = await loadProgressState(req.user!.id, found.program.id, progress)
    res.json({
      ...state,
      limits: { maxPhotos: PROGRESS_MAX_PHOTOS, minKg: PROGRESS_MIN_WEIGHT_KG, maxKg: PROGRESS_MAX_WEIGHT_KG },
    })
  } catch (error) {
    handleError(res, error, 'Failed to load your progress')
  }
}

export async function postProgressConsent(req: Request, res: Response) {
  try {
    await setProgressConsent(req.user!.id, true, req.ip)
    res.json({ consent: true })
  } catch (error) {
    handleError(res, error, 'Failed to save your choice')
  }
}

/** Stopping removes every photo straight away. Weigh-ins stay unless the member deletes them. */
export async function deleteProgressConsent(req: Request, res: Response) {
  try {
    const { photosDeleted } = await setProgressConsent(req.user!.id, false, req.ip)
    res.json({ consent: false, photosDeleted })
  } catch (error) {
    handleError(res, error, 'Failed to save your choice')
  }
}

export async function postBodyProgress(req: Request, res: Response) {
  try {
    const found = await resolve(req, res)
    if (!found) return
    const checkpoint = parseCheckpoint(req.body?.checkpoint)
    const weightKg = parseWeightKg(req.body?.weightKg)
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>
    const photos: UploadedPhoto[] = PHOTO_ANGLES.flatMap((angle: PhotoAngle) =>
      (files[angle] ?? []).map((file) => ({ angle, buffer: file.buffer }))
    )
    const progress = await loadProgress(req.user!.id, found.program.id)
    const entry = await saveEntry({
      userId: req.user!.id,
      programId: found.program.id,
      enrollmentId: found.enrollmentId,
      checkpoint,
      weightKg,
      photos,
      today: nairobiToday(),
      progress,
    })
    res.status(201).json({ entry })
  } catch (error) {
    handleError(res, error, 'Failed to save your progress')
  }
}

export async function removeProgressEntry(req: Request, res: Response) {
  try {
    await deleteEntry(req.user!.id, req.params.entryId)
    res.json({ ok: true })
  } catch (error) {
    handleError(res, error, 'Failed to delete the entry')
  }
}

export async function removeProgressPhoto(req: Request, res: Response) {
  try {
    await deletePhoto(req.user!.id, req.params.photoId)
    res.json({ ok: true })
  } catch (error) {
    handleError(res, error, 'Failed to delete the photo')
  }
}

export async function getProgressPhotoUrl(req: Request, res: Response) {
  try {
    res.json({ url: await photoLinkForOwner(req.user!.id, req.params.photoId) })
  } catch (error) {
    handleError(res, error, 'Failed to open the photo')
  }
}
