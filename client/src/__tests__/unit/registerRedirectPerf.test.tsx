import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../api/policies', () => ({
  getPolicy: vi.fn(async (slug: string) => ({ version: '2.0', slug })),
  getPublicPrivacySettings: vi.fn(async () => ({
    box1_text: 'Box 1',
    box2_text: 'Box 2',
    age_box_text: 'Age box',
    applicant_box_text: 'Applicant box',
    show_application_cookie_notice: false,
    application_cookie_notice: '',
  })),
}))

vi.mock('../../api/captains', () => ({
  getCaptainDirectory: vi.fn(async () => []),
  getReferrer: vi.fn(),
}))

vi.mock('../../api/zones', () => ({
  getZones: vi.fn(async () => []),
}))

vi.mock('../../hooks/usePageVideos', () => ({
  usePageVideos: vi.fn(() => ({ videos: {}, loading: false })),
}))

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, login: vi.fn(), logout: vi.fn(), updateUser: vi.fn() }),
}))

vi.mock('../../components/auth/GoogleButton', () => ({ default: () => null, isGoogleEnabled: false }))
vi.mock('../../components/auth/useGoogleSignIn', () => ({
  useGoogleSignIn: () => ({ handleCredential: vi.fn(), handleGoogleError: vi.fn(), googleLoading: false, googleError: '' }),
  clearPendingGoogleSignup: vi.fn(),
}))

import { getPolicy, getPublicPrivacySettings } from '../../api/policies'
import { getCaptainDirectory } from '../../api/captains'
import { getZones } from '../../api/zones'
import { usePageVideos } from '../../hooks/usePageVideos'
import {
  clearAuthMetadataCache,
  getCachedCaptainDirectory,
  getCachedPolicy,
  getCachedPrivacySettings,
  getCachedZones,
  prefetchRegisterMetadata,
} from '../../utils/authMetadataCache'
import Register from '../../pages/Register'

beforeEach(() => {
  vi.clearAllMocks()
  clearAuthMetadataCache()
})

describe('Register focused redirect view', () => {
  it('skips marketing sections and hero video when ?redirect= is present', () => {
    render(
      <MemoryRouter initialEntries={['/register?redirect=%2Ffind-my-program%2Fstart']}>
        <Register />
      </MemoryRouter>
    )

    expect(screen.getByText('Make your free account')).toBeTruthy()
    expect(screen.queryByText('Welcome to Thika Road Fitness Community.')).toBeNull()
    expect(screen.queryByText('What you get for signing up')).toBeNull()
    expect(usePageVideos).not.toHaveBeenCalled()
  })

  it('renders the full marketing page when visited directly without ?redirect=', () => {
    render(
      <MemoryRouter initialEntries={['/register']}>
        <Register />
      </MemoryRouter>
    )

    expect(screen.getByText('Welcome to Thika Road Fitness Community.')).toBeTruthy()
    expect(screen.getByText('What you get for signing up')).toBeTruthy()
    expect(screen.getByText('Make your free account')).toBeTruthy()
    expect(usePageVideos).toHaveBeenCalledWith('register')
  })
})

describe('authMetadataCache', () => {
  it('deduplicates concurrent calls and serves cached results on subsequent reads', async () => {
    const [p1, p2] = await Promise.all([
      getCachedPolicy('privacy-members'),
      getCachedPolicy('privacy-members'),
    ])
    expect(p1).toBe(p2)
    expect(getPolicy).toHaveBeenCalledTimes(1)

    await getCachedPrivacySettings()
    await getCachedPrivacySettings()
    expect(getPublicPrivacySettings).toHaveBeenCalledTimes(1)

    await getCachedCaptainDirectory()
    await getCachedCaptainDirectory()
    expect(getCaptainDirectory).toHaveBeenCalledTimes(1)

    await getCachedZones()
    await getCachedZones()
    expect(getZones).toHaveBeenCalledTimes(1)
  })

  it('prefetchRegisterMetadata warms all four endpoints once', async () => {
    prefetchRegisterMetadata()
    await Promise.all([
      getCachedPrivacySettings(),
      getCachedPolicy('privacy-members'),
      getCachedCaptainDirectory(),
      getCachedZones(),
    ])
    expect(getPublicPrivacySettings).toHaveBeenCalledTimes(1)
    expect(getPolicy).toHaveBeenCalledTimes(1)
    expect(getCaptainDirectory).toHaveBeenCalledTimes(1)
    expect(getZones).toHaveBeenCalledTimes(1)
  })
})
