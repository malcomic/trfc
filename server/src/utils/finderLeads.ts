import jwt from 'jsonwebtoken'
import { query } from '../config/db.js'

export function isFinderLeadEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) && value.trim().length <= 150
}

export function normalizeFinderLeadEmail(value: string): string {
  return value.trim().toLowerCase()
}

/** Mark a lead converted so reminder emails stop. Idempotent. */
export async function markFinderLeadConverted(email: string | null | undefined): Promise<void> {
  if (!email || !isFinderLeadEmail(email)) return
  const normalized = normalizeFinderLeadEmail(email)
  try {
    await query(
      `UPDATE finder_leads
       SET converted_at = COALESCE(converted_at, NOW())
       WHERE LOWER(email) = $1 AND converted_at IS NULL`,
      [normalized]
    )
  } catch (error) {
    console.error('markFinderLeadConverted failed:', error)
  }
}

interface FinderLeadUnsubscribePayload {
  scope: 'finder-lead-unsubscribe'
  sub: string
}

function leadUnsubscribeSecret(): string {
  return `${process.env.JWT_SECRET || ''}:finder-lead-unsubscribe`
}

export function signFinderLeadUnsubscribeToken(leadId: string): string {
  const payload: FinderLeadUnsubscribePayload = { scope: 'finder-lead-unsubscribe', sub: leadId }
  return jwt.sign(payload, leadUnsubscribeSecret(), { expiresIn: '365d' })
}

/** Returns the lead id the link was issued for, or null if invalid/expired. */
export function verifyFinderLeadUnsubscribeToken(token: unknown): string | null {
  if (typeof token !== 'string' || !token) return null
  try {
    const decoded = jwt.verify(token, leadUnsubscribeSecret()) as Partial<FinderLeadUnsubscribePayload>
    if (decoded?.scope !== 'finder-lead-unsubscribe' || typeof decoded.sub !== 'string') return null
    return decoded.sub
  } catch {
    return null
  }
}
