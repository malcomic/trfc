import api from './index'

export type MemberIssueKind = 'feedback' | 'issue'
export type MemberIssueStatus = 'open' | 'solved'

export interface MemberIssue {
  id: string
  user_id: string
  captain_id: string | null
  kind: MemberIssueKind
  message: string
  status: MemberIssueStatus
  created_at: string
  solved_at: string | null
  solved_by: string | null
  member_name?: string | null
  captain_name?: string | null
}

export const getMyIssues = async (): Promise<MemberIssue[]> => {
  const { data } = await api.get('/users/me/issues')
  return data
}

export const submitMyIssue = async (body: { kind: MemberIssueKind; message: string }): Promise<MemberIssue> => {
  const { data } = await api.post('/users/me/issues', body)
  return data
}

export const getMyCaptainIssues = async (): Promise<MemberIssue[]> => {
  const { data } = await api.get('/captains/me/issues')
  return data
}

export const solveMyCaptainIssue = async (id: string) => {
  const { data } = await api.post(`/captains/me/issues/${id}/solve`)
  return data as { issue: MemberIssue; awarded: boolean; points: number }
}

export const getAdminIssues = async (openIssuesOnly = false): Promise<MemberIssue[]> => {
  const { data } = await api.get('/admin/captain-points/issues', {
    params: openIssuesOnly ? { open: '1' } : undefined,
  })
  return data
}

export const solveAdminIssue = async (id: string) => {
  const { data } = await api.post(`/admin/captain-points/issues/${id}/solve`)
  return data as { issue: MemberIssue; awarded: boolean; points: number }
}
