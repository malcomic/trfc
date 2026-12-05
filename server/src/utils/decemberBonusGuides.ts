/**
 * December bonus PDF guides (bonus numbers 1–6).
 * Default titles stay in sync with client FIND_COPY.offer.schedule.bonuses.
 */

import { query } from '../config/db.js'
import {
  GUIDE_DESCRIPTION_MAX,
  GUIDE_TITLE_MAX,
} from './memberGuides.js'
import { parseBonusesGranted } from './decemberOfferSchedule.js'

export const BONUS_GUIDE_FOLDER = 'trfc/december-bonus-guides'
export const BONUS_NUMBERS = [1, 2, 3, 4, 5, 6] as const
export type BonusNumber = (typeof BONUS_NUMBERS)[number]

/** Keep titles aligned with client/src/content/quiz.ts FIND_COPY.offer.schedule.bonuses */
export const DEFAULT_BONUS_TITLES: Record<BonusNumber, string> = {
  1: 'No-Nerves Busy Members First-Week Guide',
  2: 'Packed-Schedule Busy Members Weekly Planner',
  3: 'Proof-Of-Progress Busy Members Weekly Tracker',
  4: 'Less-Sore Busy Members 10-Minute Recovery Guide',
  5: 'Life-Happens Busy Members Stay-On-Track Plan',
  6: 'Finish-Line Busy Members Graduation Day Plan',
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }

export function parseBonusNumber(value: unknown): BonusNumber | null {
  const n = typeof value === 'string' || typeof value === 'number' ? Number(value) : NaN
  if (!Number.isInteger(n) || n < 1 || n > 6) return null
  return n as BonusNumber
}

function parseTitle(value: unknown): Parsed<string> {
  const title = typeof value === 'string' ? value.trim() : ''
  if (!title) return { ok: false, error: 'Give the guide a title' }
  if (title.length > GUIDE_TITLE_MAX) {
    return { ok: false, error: `Keep the title under ${GUIDE_TITLE_MAX} characters` }
  }
  return { ok: true, value: title }
}

function parseDescription(value: unknown): Parsed<string> {
  const description = typeof value === 'string' ? value.trim() : ''
  if (description.length > GUIDE_DESCRIPTION_MAX) {
    return { ok: false, error: `Keep the description under ${GUIDE_DESCRIPTION_MAX} characters` }
  }
  return { ok: true, value: description }
}

function parseBool(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return undefined
}

export interface BonusGuideUpdate {
  title?: string
  description?: string
  isPublished?: boolean
}

export function parseBonusGuideUpdate(body: any): Parsed<BonusGuideUpdate> {
  const value: BonusGuideUpdate = {}
  if (body?.title !== undefined) {
    const title = parseTitle(body.title)
    if (!title.ok) return title
    value.title = title.value
  }
  if (body?.description !== undefined) {
    const description = parseDescription(body.description)
    if (!description.ok) return description
    value.description = description.value
  }
  if (body?.isPublished !== undefined) {
    const published = parseBool(body.isPublished)
    if (published === undefined) return { ok: false, error: 'Published must be true or false' }
    value.isPublished = published
  }
  return { ok: true, value }
}

/** Resolve title for upsert: body title, else existing, else default. */
export function resolveBonusTitle(
  bonusNumber: BonusNumber,
  bodyTitle: unknown,
  existingTitle?: string | null
): Parsed<string> {
  if (bodyTitle !== undefined && bodyTitle !== null && String(bodyTitle).trim()) {
    return parseTitle(bodyTitle)
  }
  if (existingTitle?.trim()) return { ok: true, value: existingTitle.trim() }
  return { ok: true, value: DEFAULT_BONUS_TITLES[bonusNumber] }
}

export function adminBonusSlotFromRow(row: any | null, bonusNumber: BonusNumber) {
  if (!row) {
    return {
      bonusNumber,
      title: DEFAULT_BONUS_TITLES[bonusNumber],
      description: '',
      fileName: null as string | null,
      bytes: 0,
      isPublished: false,
      uploaded: false,
      createdAt: null as string | null,
      updatedAt: null as string | null,
    }
  }
  return {
    bonusNumber: Number(row.bonus_number) as BonusNumber,
    title: row.title as string,
    description: (row.description as string) ?? '',
    fileName: row.file_name as string,
    bytes: Number(row.bytes) || 0,
    isPublished: Boolean(row.is_published),
    uploaded: true,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

export function memberBonusFromGrant(
  bonusNumber: number,
  row: any | null,
  defaultTitle: string
) {
  const published = Boolean(row?.is_published)
  return {
    bonusNumber,
    title: (row?.title as string) || defaultTitle,
    description: (row?.description as string) ?? '',
    fileName: published ? ((row?.file_name as string) ?? null) : null,
    bytes: published ? Number(row?.bytes) || 0 : 0,
    downloadable: published && Boolean(row?.public_id),
  }
}

/** Bonus numbers granted on the member's latest active enrollment. */
export async function loadGrantedBonusNumbers(userId: string): Promise<number[]> {
  const result = await query(
    `SELECT bonuses_granted
     FROM program_enrollments
     WHERE user_id = $1 AND status = 'active'
     ORDER BY enrolled_at DESC
     LIMIT 1`,
    [userId]
  )
  const parsed = parseBonusesGranted(result.rows[0]?.bonuses_granted)
  return parsed?.bonusNumbers ?? []
}

export async function loadPublishedBonusGuide(bonusNumber: BonusNumber) {
  const result = await query(
    `SELECT * FROM december_bonus_guides WHERE bonus_number = $1 AND is_published`,
    [bonusNumber]
  )
  return result.rows[0] ?? null
}
