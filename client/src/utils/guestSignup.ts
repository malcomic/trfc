export const GUEST_SIGNUP_DISMISSED_KEY = 'trfc_guest_signup_dismissed'

export interface GuestDetails {
  name?: string | null
  email?: string | null
  phone?: string | null
}

export function buildGuestSignupUrl(_details?: GuestDetails, redirect = '/dashboard'): string {
  const params = new URLSearchParams({ redirect })
  return `/register?${params.toString()}`
}

export function buildGuestLoginUrl(_details?: GuestDetails, redirect = '/dashboard'): string {
  const params = new URLSearchParams({ redirect })
  return `/login?${params.toString()}`
}

export function isGuestSignupDismissed(): boolean {
  try {
    return localStorage.getItem(GUEST_SIGNUP_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissGuestSignup(): void {
  try {
    localStorage.setItem(GUEST_SIGNUP_DISMISSED_KEY, '1')
  } catch {
    // Private browsing can block storage; hiding for this visit is enough.
  }
}
