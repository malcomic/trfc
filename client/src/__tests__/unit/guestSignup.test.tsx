import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const authState: { user: unknown } = { user: null }
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}))

import GuestSignupCard from '../../components/guest/GuestSignupCard'
import { readPrefill } from '../../components/register/RegisterForm'
import { clearAuthPrefill, readAuthPrefill, saveAuthPrefill } from '../../utils/authPrefill'
import {
  GUEST_SIGNUP_DISMISSED_KEY,
  buildGuestLoginUrl,
  buildGuestSignupUrl,
} from '../../utils/guestSignup'

const renderCard = (kind: 'ticket' | 'hire' = 'ticket') =>
  render(
    <MemoryRouter>
      <GuestSignupCard kind={kind} name="Jane W" email="jane+run@example.com" phone="0712 345 678" />
    </MemoryRouter>
  )

describe('buildGuestSignupUrl', () => {
  it('redirects to the dashboard without placing personal details in the URL', () => {
    const url = buildGuestSignupUrl({ name: 'Jane W', email: 'jane+run@example.com', phone: '0712 345 678' })
    const params = new URLSearchParams(url.split('?')[1])
    expect(url.startsWith('/register?')).toBe(true)
    expect(params.has('name')).toBe(false)
    expect(params.has('email')).toBe(false)
    expect(params.has('phone')).toBe(false)
    expect(params.get('redirect')).toBe('/dashboard')
  })

  it('the sign-in link does not leak email or phone in the URL', () => {
    const params = new URLSearchParams(buildGuestLoginUrl({ email: 'jane@example.com', phone: '0712' }).split('?')[1])
    expect(params.has('email')).toBe(false)
    expect(params.has('phone')).toBe(false)
    expect(params.get('redirect')).toBe('/dashboard')
  })
})

describe('readPrefill', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    })
  })

  it('reads name, email and phone from sessionStorage', () => {
    saveAuthPrefill({ name: 'Jane W', email: 'jane@example.com', phone: '0712345678' })
    expect(readPrefill()).toEqual({ name: 'Jane W', email: 'jane@example.com', phone: '0712345678' })
  })

  it('ignores blank values and Guest placeholder', () => {
    saveAuthPrefill({ name: 'Guest', email: '  ', phone: '' })
    expect(readPrefill()).toEqual({})
    clearAuthPrefill()
    expect(readPrefill()).toEqual({})
  })
})

describe('GuestSignupCard', () => {
  beforeEach(() => {
    authState.user = null
    const local = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => local.set(key, value),
      removeItem: (key: string) => local.delete(key),
      clear: () => local.clear(),
    })
    const session = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => session.set(key, value),
      removeItem: (key: string) => session.delete(key),
      clear: () => session.clear(),
    })
  })

  it('links guests to a clean register URL and stashes prefill in sessionStorage on click', () => {
    renderCard()
    const link = screen.getByRole('link', { name: /create account/i })
    expect(link.getAttribute('href')).toBe('/register?redirect=%2Fdashboard')
    fireEvent.click(link)
    expect(readAuthPrefill()).toEqual({
      name: 'Jane W',
      email: 'jane+run@example.com',
      phone: '0712 345 678',
    })
    expect(screen.getByText(/this purchase will appear in your account/i)).toBeTruthy()
  })

  it('does not promise linking for equipment hire', () => {
    renderCard('hire')
    expect(screen.queryByText(/this purchase will appear in your account/i)).toBeNull()
  })

  it('is hidden for signed-in members', () => {
    authState.user = { id: 'u-1' }
    renderCard()
    expect(screen.queryByRole('link', { name: /create account/i })).toBeNull()
  })

  it('"Not now" hides it and remembers the choice', () => {
    const first = renderCard()
    fireEvent.click(screen.getByRole('button', { name: /not now/i }))
    expect(screen.queryByRole('link', { name: /create account/i })).toBeNull()
    expect(localStorage.getItem(GUEST_SIGNUP_DISMISSED_KEY)).toBe('1')
    first.unmount()

    renderCard()
    expect(screen.queryByRole('link', { name: /create account/i })).toBeNull()
  })
})
