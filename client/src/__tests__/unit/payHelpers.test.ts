import { describe, expect, it } from 'vitest'
import {
  commissionMonthKey,
  defaultCommissionMonth,
  filterCommissionsByMonth,
  formatCommissionMonthLabel,
  kes,
  listCommissionMonths,
  sumByStatus,
} from '../../components/coach/pay/payHelpers'

describe('payHelpers', () => {
  it('formats KES', () => {
    expect(kes(1200)).toMatch(/^KES /)
    expect(kes(80.5)).toContain('80.5')
  })

  it('keys and lists months newest first', () => {
    expect(commissionMonthKey('2024-06-24T12:00:00Z')).toBe('2024-06')
    const months = listCommissionMonths([
      { createdAt: '2024-01-10T00:00:00Z' },
      { createdAt: '2024-06-01T00:00:00Z' },
      { createdAt: '2024-06-15T00:00:00Z' },
    ])
    expect(months).toEqual(['2024-06', '2024-01'])
    expect(defaultCommissionMonth([{ createdAt: '2024-06-01T00:00:00Z' }])).toBe('2024-06')
    expect(formatCommissionMonthLabel('2024-06')).toMatch(/2024/)
  })

  it('filters by month and sums paid vs pending', () => {
    const rows = [
      { amount: 80, status: 'paid' as const, createdAt: '2024-06-01T00:00:00Z' },
      { amount: 80, status: 'pending' as const, createdAt: '2024-06-10T00:00:00Z' },
      { amount: 80, status: 'approved' as const, createdAt: '2024-06-12T00:00:00Z' },
      { amount: 50, status: 'reversed' as const, createdAt: '2024-06-13T00:00:00Z' },
      { amount: 100, status: 'paid' as const, createdAt: '2024-01-01T00:00:00Z' },
    ]
    expect(filterCommissionsByMonth(rows, '2024-06')).toHaveLength(4)
    expect(sumByStatus(filterCommissionsByMonth(rows, '2024-06'))).toEqual({
      total: 240,
      paid: 80,
      pending: 160,
    })
  })
})
