import api from '../index'

export type PainFlagStatus = 'open' | 'handled'

export interface AdminPainFlag {
  id: string
  programId: string
  programName: string | null
  participantId: string
  participantName: string | null
  coachId: string
  coachName: string | null
  coachNote: string | null
  status: PainFlagStatus
  createdAt: string
  handledAt: string | null
  handledByName: string | null
}

export async function listPainFlags(status: PainFlagStatus | 'all' = 'open'): Promise<AdminPainFlag[]> {
  return (await api.get<{ flags: AdminPainFlag[] }>('/admin/pain-flags', { params: { status } })).data.flags
}

export async function handlePainFlag(id: string): Promise<AdminPainFlag> {
  return (await api.post<{ flag: AdminPainFlag }>(`/admin/pain-flags/${id}/handle`)).data.flag
}
