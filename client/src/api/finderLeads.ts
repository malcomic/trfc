import api from './index'

export interface AdminFinderLead {
  id: string
  email: string
  name: string | null
  program: string | null
  created_at: string
  last_seen_at: string
  reminder_count: number
  last_reminded_at: string | null
  converted_at: string | null
  unsubscribed_at: string | null
}

export interface AdminFinderLeadFilters {
  status?: 'open' | 'converted' | 'unsubscribed' | 'all'
  from?: string
  to?: string
  q?: string
}

export async function getAdminFinderLeads(
  filters: AdminFinderLeadFilters = {}
): Promise<AdminFinderLead[]> {
  const response = await api.get('/admin/finder-leads', { params: filters })
  return response.data
}
