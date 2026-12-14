import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
}))

vi.mock('../../utils/coachAccess.js', () => ({
  getAssignedCoach: vi.fn(),
}))

import { query } from '../../config/db.js'
import { getAssignedCoach } from '../../utils/coachAccess.js'
import {
  computeCoachCommissionAmount,
  recordCoachCommission,
  approveCoachCommissions,
  reverseCoachCommissionById,
} from '../../utils/coachCommissions.js'
import { COACH_PROGRAM_COMMISSION_RATE } from '../../config/coaching.js'

describe('coach commissions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('computes 30% rounded to cents', () => {
    expect(COACH_PROGRAM_COMMISSION_RATE).toBe(0.3)
    expect(computeCoachCommissionAmount(10000)).toBe(3000)
    expect(computeCoachCommissionAmount(9999)).toBe(2999.7)
    expect(computeCoachCommissionAmount(0)).toBe(0)
  })

  it('skips zero-amount signups', async () => {
    vi.mocked(query).mockResolvedValueOnce({
      rows: [{ id: 's1', user_id: 'u1', program: 'foundations', amount: 0 }],
    } as never)
    expect(await recordCoachCommission('s1')).toBeNull()
    expect(getAssignedCoach).not.toHaveBeenCalled()
  })

  it('skips when no coach is assigned', async () => {
    vi.mocked(query).mockResolvedValueOnce({
      rows: [{ id: 's1', user_id: 'u1', program: 'foundations', amount: 10000 }],
    } as never)
    vi.mocked(getAssignedCoach).mockResolvedValueOnce(null)
    expect(await recordCoachCommission('s1')).toBeNull()
  })

  it('inserts a pending commission when a coach is assigned', async () => {
    vi.mocked(query)
      .mockResolvedValueOnce({
        rows: [{ id: 's1', user_id: 'u1', program: 'foundations', amount: 10000 }],
      } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'c1' }] } as never)
    vi.mocked(getAssignedCoach).mockResolvedValueOnce({ userId: 'coach1', name: 'Maurice' })

    const result = await recordCoachCommission('s1')
    expect(result).toEqual({ id: 'c1' })
    const insertSql = vi.mocked(query).mock.calls[1][0] as string
    expect(insertSql).toMatch(/INSERT INTO coach_commissions/)
    expect(vi.mocked(query).mock.calls[1][1]).toEqual([
      'coach1',
      'u1',
      'foundations',
      's1',
      10000,
      0.3,
      3000,
    ])
  })

  it('approves only pending rows', async () => {
    vi.mocked(query).mockResolvedValueOnce({ rows: [{ id: 'a' }, { id: 'b' }] } as never)
    expect(await approveCoachCommissions(['a', 'b', 'c'])).toBe(2)
  })

  it('reverses pending or approved by id', async () => {
    vi.mocked(query).mockResolvedValueOnce({ rows: [{ id: 'x' }] } as never)
    expect(await reverseCoachCommissionById('x')).toBe(true)
    vi.mocked(query).mockResolvedValueOnce({ rows: [] } as never)
    expect(await reverseCoachCommissionById('y')).toBe(false)
  })
})
