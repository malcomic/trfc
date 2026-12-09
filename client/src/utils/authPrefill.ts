const AUTH_PREFILL_KEY = 'trfc_auth_prefill'
const CONFIRM_CONTACT_PREFIX = 'trfc_confirm_contact:'

export interface AuthPrefill {
  name?: string
  email?: string
  phone?: string
}

export interface AuthPrefillInput {
  name?: string | null
  email?: string | null
  phone?: string | null
}

export interface ConfirmationContact {
  email?: string
  phone?: string
}

function cleanField(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim().slice(0, 150)
  return trimmed || undefined
}

/**
 * Stashes auth form prefill values in tab-scoped sessionStorage so personal
 * details never appear in URL query strings seen by Meta/TikTok pixels.
 */
export function saveAuthPrefill(details: AuthPrefillInput): void {
  const next: AuthPrefill = {}
  const name = cleanField(details.name)
  const email = cleanField(details.email)
  const phone = cleanField(details.phone)
  if (name && name !== 'Guest') next.name = name
  if (email) next.email = email
  if (phone) next.phone = phone

  try {
    if (Object.keys(next).length > 0) {
      sessionStorage.setItem(AUTH_PREFILL_KEY, JSON.stringify(next))
    }
  } catch {
    // Private browsing or blocked storage; form simply starts empty.
  }
}

export function readAuthPrefill(): AuthPrefill {
  try {
    const raw = sessionStorage.getItem(AUTH_PREFILL_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const prefill: AuthPrefill = {}
    const name = cleanField(parsed?.name)
    const email = cleanField(parsed?.email)
    const phone = cleanField(parsed?.phone)
    if (name && name !== 'Guest') prefill.name = name
    if (email) prefill.email = email
    if (phone) prefill.phone = phone
    return prefill
  } catch {
    return {}
  }
}

export function hasAuthPrefill(): boolean {
  return Object.keys(readAuthPrefill()).length > 0
}

export function clearAuthPrefill(): void {
  try {
    sessionStorage.removeItem(AUTH_PREFILL_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Persists checkout verification contact details per payment/hire reference in
 * sessionStorage so confirmation pages survive reloads without PII in the URL.
 */
export function saveConfirmationContact(
  reference: string | undefined | null,
  contact: { email?: string | null; phone?: string | null }
): void {
  const ref = reference?.trim()
  if (!ref) return
  const next: ConfirmationContact = {}
  const email = cleanField(contact.email)
  const phone = cleanField(contact.phone)
  if (email) next.email = email
  if (phone) next.phone = phone
  if (Object.keys(next).length === 0) return

  try {
    sessionStorage.setItem(`${CONFIRM_CONTACT_PREFIX}${ref}`, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

export function readConfirmationContact(reference: string | undefined | null): ConfirmationContact {
  const ref = reference?.trim()
  if (!ref) return {}
  try {
    const raw = sessionStorage.getItem(`${CONFIRM_CONTACT_PREFIX}${ref}`)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const contact: ConfirmationContact = {}
    const email = cleanField(parsed?.email)
    const phone = cleanField(parsed?.phone)
    if (email) contact.email = email
    if (phone) contact.phone = phone
    return contact
  } catch {
    return {}
  }
}
