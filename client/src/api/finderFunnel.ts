import api from './index'

export interface FinderFunnelMilestone {
  stepId: string
  sessions: number
}

export interface FinderFunnelStepRow {
  stepId: string
  views: number
  abandons: number
  phase: string | null
}

export interface FinderFunnelReport {
  milestones: FinderFunnelMilestone[]
  steps: FinderFunnelStepRow[]
}

export interface FinderFunnelFilters {
  from?: string
  to?: string
  goal?: string
  sex?: 'men' | 'women' | ''
}

export async function getAdminFinderFunnel(
  filters: FinderFunnelFilters = {}
): Promise<FinderFunnelReport> {
  const response = await api.get('/admin/finder-funnel', { params: filters })
  return response.data
}
