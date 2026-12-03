import {
  PROGRESS_MAX_PHOTOS,
  PROGRESS_MAX_WEIGHT_KG,
  PROGRESS_MIN_WEIGHT_KG,
} from '../config/coaching.js'
import { ENTRY_CHECKPOINTS, type EntryCheckpoint } from './progressCheckpoints.js'

export type PhotoAngle = 'front' | 'side' | 'back'
export const PHOTO_ANGLES: PhotoAngle[] = ['front', 'side', 'back']

export class ProgressError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Kilograms with at most one decimal. Empty means no weight was given. A comma is accepted as the
 * decimal mark, since phones in Kenya often type one.
 */
export function parseWeightKg(value: unknown): number | null {
  if (value === undefined || value === null) return null
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : null
  if (text === null) throw new ProgressError('Enter your weight in kilograms', 400)
  if (text === '') return null
  const cleaned = text.replace(',', '.')
  if (!/^\d{1,3}(\.\d+)?$/.test(cleaned)) throw new ProgressError('Enter your weight in kilograms, like 72.5', 400)
  const kg = Math.round(Number(cleaned) * 10) / 10
  if (kg < PROGRESS_MIN_WEIGHT_KG || kg > PROGRESS_MAX_WEIGHT_KG) {
    throw new ProgressError(`Weight must be between ${PROGRESS_MIN_WEIGHT_KG} and ${PROGRESS_MAX_WEIGHT_KG} kg`, 400)
  }
  return kg
}

export function parseCheckpoint(value: unknown): EntryCheckpoint {
  if (typeof value === 'string' && (ENTRY_CHECKPOINTS as string[]).includes(value)) return value as EntryCheckpoint
  throw new ProgressError('Choose start, halfway, finish or extra', 400)
}

export function parseAngle(value: unknown): PhotoAngle {
  if (typeof value === 'string' && (PHOTO_ANGLES as string[]).includes(value)) return value as PhotoAngle
  throw new ProgressError('Photo angle must be front, side or back', 400)
}

/** Angles of the photos in one upload, each used once, at most PROGRESS_MAX_PHOTOS. */
export function checkPhotoAngles(angles: PhotoAngle[]): void {
  if (angles.length > PROGRESS_MAX_PHOTOS) throw new ProgressError(`Add up to ${PROGRESS_MAX_PHOTOS} photos`, 400)
  if (new Set(angles).size !== angles.length) throw new ProgressError('Use each photo angle once', 400)
}

/** A weigh-in must have a weight or at least one photo. */
export function requireSomething(weightKg: number | null, photoCount: number): void {
  if (weightKg === null && photoCount === 0) throw new ProgressError('Add your weight or at least one photo', 400)
}
