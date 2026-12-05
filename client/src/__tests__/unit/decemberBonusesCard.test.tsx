import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import DecemberBonusesCard from '../../components/member/dashboard/DecemberBonusesCard'

vi.mock('../../context/MemberDashboardContext', () => ({
  useMemberDashboard: vi.fn(),
}))

vi.mock('../../api/membership', () => ({
  getDecemberBonuses: vi.fn(),
  getDecemberBonusDownloadUrl: vi.fn(),
}))

import { useMemberDashboard } from '../../context/MemberDashboardContext'
import { getDecemberBonuses } from '../../api/membership'

describe('DecemberBonusesCard', () => {
  beforeEach(() => {
    vi.mocked(useMemberDashboard).mockReset()
    vi.mocked(getDecemberBonuses).mockReset()
  })

  it('renders nothing without a grant', () => {
    vi.mocked(useMemberDashboard).mockReturnValue({
      data: { program: { bonusesGranted: null } },
    } as any)
    const { container } = render(<DecemberBonusesCard />)
    expect(container.firstChild).toBeNull()
    expect(getDecemberBonuses).not.toHaveBeenCalled()
  })

  it('shows Download when a bonus PDF is downloadable', async () => {
    vi.mocked(useMemberDashboard).mockReturnValue({
      data: {
        program: {
          bonusesGranted: {
            grantedAt: '2026-12-05T00:00:00Z',
            bonusNumbers: [1],
            offerEndsAt: '2027-01-01',
          },
        },
      },
    } as any)
    vi.mocked(getDecemberBonuses).mockResolvedValue([
      {
        bonusNumber: 1,
        title: 'No-Nerves Busy Members First-Week Guide',
        description: '',
        fileName: 'guide.pdf',
        bytes: 100,
        downloadable: true,
      },
    ])

    render(<DecemberBonusesCard />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /download/i })).toBeTruthy()
    })
    expect(screen.getByText(/ready to download now/i)).toBeTruthy()
  })

  it('shows coming soon when the PDF is not published yet', async () => {
    vi.mocked(useMemberDashboard).mockReturnValue({
      data: {
        program: {
          bonusesGranted: {
            grantedAt: '2026-12-05T00:00:00Z',
            bonusNumbers: [6],
            offerEndsAt: '2027-01-01',
          },
        },
      },
    } as any)
    vi.mocked(getDecemberBonuses).mockResolvedValue([
      {
        bonusNumber: 6,
        title: 'Finish-Line Busy Members Graduation Day Plan',
        description: '',
        fileName: null,
        bytes: 0,
        downloadable: false,
      },
    ])

    render(<DecemberBonusesCard />)
    await waitFor(() => {
      expect(screen.getByText(/pdf coming soon/i)).toBeTruthy()
    })
  })
})
