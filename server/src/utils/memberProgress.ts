import { query } from '../config/db.js'
import { PROGRESS_EXTRA_ENTRIES_LIMIT, PROGRESS_PHOTO_LINK_SECONDS } from '../config/coaching.js'
import { deletePrivatePhoto, signedPhotoUrl, uploadPrivatePhoto } from './cloudinary.js'
import { hashIp, recordConsent } from './consents.js'
import { currentPolicyVersion } from './policies.js'
import {
  canAddEntry,
  checkpointStatuses,
  type CheckpointStatus,
  type EntryCheckpoint,
} from './progressCheckpoints.js'
import {
  checkPhotoAngles,
  ProgressError,
  requireSomething,
  UUID_PATTERN,
  type PhotoAngle,
} from './progressEntry.js'

export const PROGRESS_PHOTO_FOLDER = 'trfc_progress'

export interface ProgressPhoto {
  id: string
  angle: PhotoAngle
}

export interface ProgressEntry {
  id: string
  checkpoint: EntryCheckpoint
  weightKg: number | null
  takenOn: string
  createdAt: string
  photos: ProgressPhoto[]
}

export interface ProgressPhotoWithUrl extends ProgressPhoto {
  url: string
}

export type ProgressEntryWithUrls = Omit<ProgressEntry, 'photos'> & { photos: ProgressPhotoWithUrl[] }

interface EntryRow {
  id: string
  checkpoint: EntryCheckpoint
  weight_kg: string | number | null
  taken_on: string
  created_at: string | Date
}

interface PhotoRow {
  id: string
  entry_id: string
  angle: PhotoAngle
  public_id: string
}

const ENTRY_SQL = `SELECT id, checkpoint, weight_kg, to_char(taken_on, 'YYYY-MM-DD') AS taken_on, created_at
                   FROM member_progress_entries
                   WHERE user_id = $1 AND program_id = $2
                   ORDER BY taken_on, created_at`

const PHOTO_SQL = `SELECT p.id, p.entry_id, p.angle, p.public_id
                   FROM member_progress_photos p
                   JOIN member_progress_entries e ON e.id = p.entry_id
                   WHERE e.user_id = $1 AND e.program_id = $2`

const mapEntry = (r: EntryRow, photos: { id: string; angle: PhotoAngle }[]) => ({
  id: r.id,
  checkpoint: r.checkpoint,
  weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
  takenOn: r.taken_on,
  createdAt: new Date(r.created_at).toISOString(),
  photos,
})

async function loadRows(userId: string, programId: string) {
  const [entries, photos] = await Promise.all([
    query(ENTRY_SQL, [userId, programId]),
    query(PHOTO_SQL, [userId, programId]),
  ])
  const byEntry = new Map<string, PhotoRow[]>()
  for (const p of photos.rows as PhotoRow[]) byEntry.set(p.entry_id, [...(byEntry.get(p.entry_id) ?? []), p])
  return { entries: entries.rows as EntryRow[], photosBy: byEntry }
}

/** A member's weigh-ins and photo ids for one program. No picture links are included. */
export async function loadEntries(userId: string, programId: string): Promise<ProgressEntry[]> {
  const { entries, photosBy } = await loadRows(userId, programId)
  return entries.map((e) =>
    mapEntry(
      e,
      (photosBy.get(e.id) ?? []).map((p) => ({ id: p.id, angle: p.angle }))
    )
  )
}

/** The same entries with short-lived picture links, for a coach looking at their own member. */
export async function loadEntriesWithUrls(userId: string, programId: string): Promise<ProgressEntryWithUrls[]> {
  const { entries, photosBy } = await loadRows(userId, programId)
  return entries.map((e) =>
    mapEntry(
      e,
      (photosBy.get(e.id) ?? []).map((p) => ({
        id: p.id,
        angle: p.angle,
        url: signedPhotoUrl(p.public_id, PROGRESS_PHOTO_LINK_SECONDS),
      }))
    )
  ) as ProgressEntryWithUrls[]
}

/** Records that a coach opened a member's progress. A failure here never blocks the coach. */
export async function logProgressView(coachId: string, participantId: string, programId: string): Promise<void> {
  try {
    await query(`INSERT INTO member_progress_views (coach_id, participant_id, program_id) VALUES ($1, $2, $3)`, [
      coachId,
      participantId,
      programId,
    ])
  } catch (error) {
    console.error('Could not log progress view:', error)
  }
}

export async function hasProgressConsent(userId: string): Promise<boolean> {
  const result = await query(
    `SELECT granted FROM consent_records
     WHERE user_id = $1 AND consent_type = 'progress_data'
     ORDER BY created_at DESC LIMIT 1`,
    [userId]
  )
  return result.rows[0]?.granted === true
}

async function removeFiles(publicIds: string[]): Promise<void> {
  for (const id of publicIds) {
    await deletePrivatePhoto(id).catch((error) => console.error(`Could not delete progress photo ${id}:`, error))
  }
}

/** Deletes every photo (files and rows) the member has. Weights stay unless the whole entry is empty. */
export async function deleteAllPhotos(userId: string): Promise<number> {
  const photos = await query(
    `SELECT p.public_id FROM member_progress_photos p
     JOIN member_progress_entries e ON e.id = p.entry_id WHERE e.user_id = $1`,
    [userId]
  )
  await removeFiles(photos.rows.map((r: { public_id: string }) => r.public_id))
  await query(
    `DELETE FROM member_progress_photos WHERE entry_id IN (SELECT id FROM member_progress_entries WHERE user_id = $1)`,
    [userId]
  )
  await query(`DELETE FROM member_progress_entries WHERE user_id = $1 AND weight_kg IS NULL`, [userId])
  return photos.rows.length
}

/** Removes everything: all photos and all entries. Used when an account is deleted. */
export async function deleteAllProgress(userId: string): Promise<void> {
  await deleteAllPhotos(userId)
  await query(`DELETE FROM member_progress_entries WHERE user_id = $1`, [userId])
}

/** Agreeing is needed before the first weigh-in or photo. Stopping removes every photo straight away. */
export async function setProgressConsent(
  userId: string,
  on: boolean,
  ip: string | undefined | null
): Promise<{ photosDeleted: number }> {
  const version = await currentPolicyVersion('privacy-members')
  await recordConsent({
    userId,
    type: 'progress_data',
    granted: on,
    policySlug: 'privacy-members',
    policyVersion: version,
    source: 'progress',
    ipHash: hashIp(ip),
  })
  return { photosDeleted: on ? 0 : await deleteAllPhotos(userId) }
}

export interface ProgressState {
  consent: boolean
  checkpoints: CheckpointStatus[]
  entries: ProgressEntry[]
}

export async function loadProgressState(
  userId: string,
  programId: string,
  progress: { totalWeeks: number; openWeek: number }
): Promise<ProgressState> {
  const [consent, entries] = await Promise.all([hasProgressConsent(userId), loadEntries(userId, programId)])
  const done = entries.filter((e) => e.checkpoint !== 'extra').map((e) => e.checkpoint)
  return {
    consent,
    entries,
    checkpoints: checkpointStatuses({ totalWeeks: progress.totalWeeks, openWeek: progress.openWeek, done }),
  }
}

export interface UploadedPhoto {
  angle: PhotoAngle
  buffer: Buffer
}

export async function saveEntry(input: {
  userId: string
  programId: string
  enrollmentId: string
  checkpoint: EntryCheckpoint
  weightKg: number | null
  photos: UploadedPhoto[]
  today: string
  progress: { totalWeeks: number; openWeek: number }
}): Promise<ProgressEntry> {
  const { userId, programId, checkpoint, weightKg, photos } = input
  checkPhotoAngles(photos.map((p) => p.angle))
  requireSomething(weightKg, photos.length)

  if (!(await hasProgressConsent(userId))) {
    throw new ProgressError('Please agree to share your weight and photos with your coach first', 403)
  }

  const existing = await loadEntries(userId, programId)
  const statuses = checkpointStatuses({
    totalWeeks: input.progress.totalWeeks,
    openWeek: input.progress.openWeek,
    done: existing.filter((e) => e.checkpoint !== 'extra').map((e) => e.checkpoint),
  })
  const allowed = canAddEntry(checkpoint, statuses)
  if (!allowed.ok) throw new ProgressError(allowed.error, 409)
  if (checkpoint === 'extra' && existing.filter((e) => e.checkpoint === 'extra').length >= PROGRESS_EXTRA_ENTRIES_LIMIT) {
    throw new ProgressError(`You can add up to ${PROGRESS_EXTRA_ENTRIES_LIMIT} extra weigh-ins`, 400)
  }

  const uploaded: { angle: PhotoAngle; publicId: string }[] = []
  try {
    for (const photo of photos) {
      const { publicId } = await uploadPrivatePhoto(photo.buffer, PROGRESS_PHOTO_FOLDER)
      uploaded.push({ angle: photo.angle, publicId })
    }
    const inserted = await query(
      `INSERT INTO member_progress_entries (user_id, program_id, enrollment_id, checkpoint, weight_kg, taken_on)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, checkpoint, weight_kg, to_char(taken_on, 'YYYY-MM-DD') AS taken_on, created_at`,
      [userId, programId, input.enrollmentId, checkpoint, weightKg, input.today]
    )
    const entry = inserted.rows[0] as EntryRow
    const saved: ProgressPhoto[] = []
    for (const photo of uploaded) {
      const row = await query(
        `INSERT INTO member_progress_photos (entry_id, angle, public_id) VALUES ($1, $2, $3) RETURNING id`,
        [entry.id, photo.angle, photo.publicId]
      )
      saved.push({ id: row.rows[0].id, angle: photo.angle })
    }
    return mapEntry(entry, saved)
  } catch (error: any) {
    await removeFiles(uploaded.map((p) => p.publicId))
    if (error?.code === '23505') throw new ProgressError('You have already added this one', 409)
    throw error
  }
}

export async function deleteEntry(userId: string, entryId: string): Promise<void> {
  if (!UUID_PATTERN.test(entryId)) throw new ProgressError('Entry not found', 404)
  const owned = await query(`SELECT id FROM member_progress_entries WHERE id = $1 AND user_id = $2`, [entryId, userId])
  if (!owned.rows[0]) throw new ProgressError('Entry not found', 404)
  const photos = await query(`SELECT public_id FROM member_progress_photos WHERE entry_id = $1`, [entryId])
  await removeFiles(photos.rows.map((r: { public_id: string }) => r.public_id))
  await query(`DELETE FROM member_progress_entries WHERE id = $1 AND user_id = $2`, [entryId, userId])
}

export async function deletePhoto(userId: string, photoId: string): Promise<void> {
  if (!UUID_PATTERN.test(photoId)) throw new ProgressError('Photo not found', 404)
  const found = await query(
    `SELECT p.id, p.entry_id, p.public_id, e.weight_kg FROM member_progress_photos p
     JOIN member_progress_entries e ON e.id = p.entry_id
     WHERE p.id = $1 AND e.user_id = $2`,
    [photoId, userId]
  )
  const photo = found.rows[0]
  if (!photo) throw new ProgressError('Photo not found', 404)
  await removeFiles([photo.public_id])
  await query(`DELETE FROM member_progress_photos WHERE id = $1`, [photoId])
  if (photo.weight_kg === null) {
    const left = await query(`SELECT 1 FROM member_progress_photos WHERE entry_id = $1 LIMIT 1`, [photo.entry_id])
    if (left.rows.length === 0) await query(`DELETE FROM member_progress_entries WHERE id = $1`, [photo.entry_id])
  }
}

/** A short-lived link to one of the member's own photos. */
export async function photoLinkForOwner(userId: string, photoId: string): Promise<string> {
  if (!UUID_PATTERN.test(photoId)) throw new ProgressError('Photo not found', 404)
  const found = await query(
    `SELECT p.public_id FROM member_progress_photos p
     JOIN member_progress_entries e ON e.id = p.entry_id
     WHERE p.id = $1 AND e.user_id = $2`,
    [photoId, userId]
  )
  if (!found.rows[0]) throw new ProgressError('Photo not found', 404)
  return signedPhotoUrl(found.rows[0].public_id, PROGRESS_PHOTO_LINK_SECONDS)
}
