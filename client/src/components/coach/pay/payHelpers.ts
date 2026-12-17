import type { CoachPayCommission } from '../../../api/coaches'

export function kes(n: number): string {
  return `KES ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

export const COMMISSION_STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  approved: 'Approved',
  paid: 'Paid',
  reversed: 'Reversed',
}

/** YYYY-MM from an ISO date. */
export function commissionMonthKey(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function formatCommissionMonthLabel(key: string): string {
  if (!key || key === 'all') return 'All time'
  const [y, m] = key.split('-').map(Number)
  if (!y || !m) return key
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

/** Distinct months newest-first. */
export function listCommissionMonths(commissions: Array<Pick<CoachPayCommission, 'createdAt'>>): string[] {
  const keys = new Set<string>()
  for (const c of commissions) {
    const k = commissionMonthKey(c.createdAt)
    if (k) keys.add(k)
  }
  return [...keys].sort((a, b) => b.localeCompare(a))
}

export function filterCommissionsByMonth<T extends Pick<CoachPayCommission, 'createdAt'>>(
  commissions: T[],
  monthKey: string
): T[] {
  if (monthKey === 'all') return commissions
  return commissions.filter((c) => commissionMonthKey(c.createdAt) === monthKey)
}

export function sumByStatus(rows: Array<Pick<CoachPayCommission, 'amount' | 'status'>>): {
  total: number
  paid: number
  pending: number
} {
  let total = 0
  let paid = 0
  let pending = 0
  for (const row of rows) {
    if (row.status === 'reversed') continue
    total += row.amount
    if (row.status === 'paid') paid += row.amount
    else if (row.status === 'pending' || row.status === 'approved') pending += row.amount
  }
  return { total, paid, pending }
}

/** Default period: latest month with data, or all. */
export function defaultCommissionMonth(commissions: Array<Pick<CoachPayCommission, 'createdAt'>>): string {
  const months = listCommissionMonths(commissions)
  return months[0] ?? 'all'
}
