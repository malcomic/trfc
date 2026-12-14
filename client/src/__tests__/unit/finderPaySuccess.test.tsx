import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import FinderPaySuccess from '../../components/finder/FinderPaySuccess'
import type { CatalogProgram } from '../../content/programs'

vi.mock('../../api/users', () => ({
  getMyDashboard: vi.fn(),
}))

import { getMyDashboard } from '../../api/users'

const program: CatalogProgram = {
  id: 'fat_loss',
  slug: 'fat-loss',
  name: 'Fat Loss & Fitness',
  is_core: true,
  sort_order: 2,
  weekCount: 12,
  page: {
    title: 'Fat Loss & Fitness',
    tagline: 'Drop fat and get fit',
    price: 3497,
    memberPrice: 2997,
    startsLabel: 'Monday 11 January 2027',
    startsOn: '2027-01-11',
    chips: [],
    heroNote: '',
    forYou: [],
    whatYouGet: [],
    howItWorks: [],
    coachLine: '',
    story: '',
    faqs: [],
    join: { heading: '', body: '', footnote: '' },
    cta: '',
    barCta: '',
  },
  card: { tag: '', blurb: '', button: '', category: '' },
}

describe('FinderPaySuccess', () => {
  beforeEach(() => {
    vi.mocked(getMyDashboard).mockResolvedValue({
      profile: {} as never,
      captain: null,
      stats: {} as never,
      membership: {} as never,
      program: {
        id: 'fat_loss',
        slug: 'fat-loss',
        name: 'Fat Loss & Fitness',
        enrolled_at: '2026-12-05T00:00:00.000Z',
        currentWeek: 1,
        totalWeeks: 12,
        graduated: false,
        thisWeekDone: [],
        bonusesGranted: {
          grantedAt: '2026-12-05T17:14:00.000Z',
          bonusNumbers: [1, 2, 3, 4, 5, 6],
          offerEndsAt: '2027-01-01',
        },
      },
    })
  })

  it('renders invite action when onInvite is provided', async () => {
    const onInvite = vi.fn()
    render(<FinderPaySuccess program={program} amount={3497} onInvite={onInvite} />)
    const invite = await screen.findByRole('button', { name: /invite a friend/i })
    fireEvent.click(invite)
    expect(onInvite).toHaveBeenCalledTimes(1)
  })

  it('keeps success summary visible and lists locked bonuses', async () => {
    render(<FinderPaySuccess program={program} amount={3497} />)
    expect(screen.getByText(/^thank you\.$/i)).toBeTruthy()
    expect(screen.getByText(/you're locked into fat loss & fitness/i)).toBeTruthy()
    expect(screen.getByText(/fat loss & fitness starts/i)).toBeTruthy()
    expect(screen.getByText(/ksh 3,497/i)).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByText(/your 6 december bonuses are locked in/i)).toBeTruthy()
    })
    expect(screen.getByText(/locked in when you joined/i)).toBeTruthy()
  })

  it('personalizes the thank-you when a name is provided', () => {
    render(<FinderPaySuccess program={program} amount={3497} name="Amina" />)
    expect(screen.getByText(/thank you, amina\./i)).toBeTruthy()
  })
})
