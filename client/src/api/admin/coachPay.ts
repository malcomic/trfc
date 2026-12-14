import api from '../index'

export type CoachCommissionStatus = 'pending' | 'approved' | 'paid' | 'reversed'

export interface AdminCoachCommission {
  id: string
  coachId: string
  coachName: string
  memberId: string | null
  memberName: string | null
  programId: string
  programName: string
  programSlug: string
  sourceType: string
  sourceId: string
  baseAmount: number
  rate: number
  amount: number
  status: CoachCommissionStatus
  payoutId: string | null
  approvedAt: string | null
  createdAt: string
}

export interface AdminCoachPayout {
  id: string
  coachId: string
  coachName: string
  amount: number
  mpesaReceipt: string
  payoutPhone: string | null
  note: string | null
  paidBy: string | null
  paidByName: string | null
  paidAt: string
}

export async function listAdminCoachCommissions(params?: {
  status?: CoachCommissionStatus
  coachId?: string
}): Promise<AdminCoachCommission[]> {
  const q = new URLSearchParams()
  if (params?.status) q.set('status', params.status)
  if (params?.coachId) q.set('coachId', params.coachId)
  const suffix = q.toString() ? `?${q}` : ''
  return (await api.get<{ commissions: AdminCoachCommission[] }>(`/admin/coach-commissions${suffix}`)).data
    .commissions
}

export async function approveAdminCoachCommissions(ids: string[]): Promise<number> {
  return (await api.post<{ approved: number }>('/admin/coach-commissions/approve', { ids })).data.approved
}

export async function reverseAdminCoachCommission(id: string): Promise<void> {
  await api.post(`/admin/coach-commissions/${id}/reverse`)
}

export async function syncAdminCoachCommissions(days = 90): Promise<{ created: number; days: number }> {
  return (await api.post<{ created: number; days: number }>('/admin/coach-commissions/sync', { days })).data
}

export async function listAdminCoachPayouts(): Promise<AdminCoachPayout[]> {
  return (await api.get<{ payouts: AdminCoachPayout[] }>('/admin/coach-payouts')).data.payouts
}

export async function createAdminCoachPayout(body: {
  coachId: string
  commissionIds: string[]
  mpesaReceipt: string
  payoutPhone?: string
  note?: string
}): Promise<{ payoutId: string; amount: number; paidCount: number }> {
  return (await api.post('/admin/coach-payouts', body)).data
}
