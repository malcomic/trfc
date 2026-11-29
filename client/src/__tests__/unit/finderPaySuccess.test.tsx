import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import FinderPaySuccess from '../../components/finder/FinderPaySuccess'
import type { CatalogProgram } from '../../content/programs'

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
  it('renders invite action when onInvite is provided', () => {
    const onInvite = vi.fn()
    render(<FinderPaySuccess program={program} amount={3497} onInvite={onInvite} />)
    const invite = screen.getByRole('button', { name: /invite a friend/i })
    fireEvent.click(invite)
    expect(onInvite).toHaveBeenCalledTimes(1)
  })

  it('keeps success summary visible', () => {
    render(<FinderPaySuccess program={program} amount={3497} />)
    expect(screen.getByText(/fat loss & fitness starts/i)).toBeTruthy()
    expect(screen.getByText(/ksh 3,497/i)).toBeTruthy()
  })
})
