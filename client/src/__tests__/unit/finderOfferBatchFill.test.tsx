import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import FinderOffer from '../../components/finder/FinderOffer'
import type { CatalogProgram } from '../../content/programs'

vi.mock('../../api/finder', () => ({
  getFinderBatchFill: vi.fn(),
}))

import { getFinderBatchFill } from '../../api/finder'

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

describe('FinderOffer batch fill', () => {
  beforeEach(() => {
    vi.mocked(getFinderBatchFill).mockReset()
  })

  it('shows the places bar and notifies when under capacity', async () => {
    vi.mocked(getFinderBatchFill).mockResolvedValue({
      available: true,
      batchId: 'b1',
      name: 'Batch 1',
      startDate: '2027-01-11',
      limit: 100,
      taken: 55,
      left: 45,
      percent: 55,
      full: false,
    })
    const onBatchFullChange = vi.fn()
    render(<FinderOffer program={program} elite={null} name="Amina" onBatchFullChange={onBatchFullChange} />)
    await waitFor(() => {
      expect(screen.getByText(/batch 1 is 55% filled up/i)).toBeTruthy()
    })
    expect(screen.getByText(/55 of 100 taken/i)).toBeTruthy()
    expect(screen.getByText(/only 45 places are left for the 11 january start/i)).toBeTruthy()
    expect(onBatchFullChange).toHaveBeenCalledWith(false)
  })

  it('hides the bar when full and notifies the parent', async () => {
    vi.mocked(getFinderBatchFill).mockResolvedValue({
      available: true,
      batchId: 'b1',
      name: 'Batch 1',
      startDate: '2027-01-11',
      limit: 100,
      taken: 100,
      left: 0,
      percent: 100,
      full: true,
    })
    const onBatchFullChange = vi.fn()
    render(<FinderOffer program={program} elite={null} onBatchFullChange={onBatchFullChange} />)
    await waitFor(() => {
      expect(screen.getByText(/batch 1 is full/i)).toBeTruthy()
    })
    expect(screen.queryByText(/places are left/i)).toBeNull()
    expect(onBatchFullChange).toHaveBeenCalledWith(true)
  })
})
