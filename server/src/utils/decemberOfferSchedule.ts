/**
 * December early-join offer schedule (Nairobi / UTC+3).
 * Keep in sync with client/src/content/quiz.ts FIND_COPY.offer.schedule
 * and client/src/content/finder/offerSchedule.ts close rules.
 */

import { nairobiToday } from './nairobiDate.js'

const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000

/** Last Nairobi calendar day of the offer (inclusive). */
export const DECEMBER_OFFER_ENDS_AT = '2027-01-01'

/**
 * Bonus number → Nairobi calendar day it stays open through 23:59:59.999.
 * Null = open through offer end.
 * Drop order: 6 → 4 → 3 → 2 (Fridays).
 */
const BONUS_CLOSES_AT: Record<number, string | null> = {
  1: null,
  2: '2027-01-01',
  3: '2026-12-25',
  4: '2026-12-18',
  5: null,
  6: '2026-12-11',
}

export interface BonusesGrantedSnapshot {
  grantedAt: string
  bonusNumbers: number[]
  offerEndsAt: string
}

/** Instant when the Nairobi calendar day after `iso` starts. */
export function nairobiDayEndExclusiveMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d + 1) - NAIROBI_OFFSET_MS
}

function isOfferEnded(now: Date): boolean {
  return now.getTime() >= nairobiDayEndExclusiveMs(DECEMBER_OFFER_ENDS_AT)
}

function isBonusOpen(closesAt: string | null, now: Date): boolean {
  if (closesAt) {
    return now.getTime() < nairobiDayEndExclusiveMs(closesAt)
  }
  return now.getTime() < nairobiDayEndExclusiveMs(DECEMBER_OFFER_ENDS_AT)
}

/** Open bonus numbers at `now` in Nairobi time, sorted ascending. */
export function resolveOpenBonusNumbers(now: Date = new Date()): number[] {
  if (isOfferEnded(now)) return []
  return Object.entries(BONUS_CLOSES_AT)
    .filter(([, closesAt]) => isBonusOpen(closesAt, now))
    .map(([number]) => Number(number))
    .sort((a, b) => a - b)
}

/**
 * Snapshot to store on program_enrollments.bonuses_granted at paid activation.
 * Returns null when the offer has ended or no bonuses remain.
 */
export function snapshotDecemberBonuses(now: Date = new Date()): BonusesGrantedSnapshot | null {
  const bonusNumbers = resolveOpenBonusNumbers(now)
  if (bonusNumbers.length === 0) return null
  return {
    grantedAt: now.toISOString(),
    bonusNumbers,
    offerEndsAt: DECEMBER_OFFER_ENDS_AT,
  }
}

/** Exported for tests that assert week-window alignment with the client. */
export function nairobiDayAt(now: Date = new Date()): string {
  return nairobiToday(now)
}

/** Normalize a JSONB / API bonuses_granted value. */
export function parseBonusesGranted(raw: unknown): BonusesGrantedSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (!Array.isArray(obj.bonusNumbers) || obj.bonusNumbers.length === 0) return null
  const bonusNumbers = obj.bonusNumbers
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 6)
  if (bonusNumbers.length === 0) return null
  return {
    grantedAt: typeof obj.grantedAt === 'string' ? obj.grantedAt : '',
    bonusNumbers,
    offerEndsAt: typeof obj.offerEndsAt === 'string' ? obj.offerEndsAt : DECEMBER_OFFER_ENDS_AT,
  }
}
