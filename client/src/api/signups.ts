import api from './index'
import type { CoreProgramId } from '../content/programs'
import type { Tier } from '../content/onboarding'

export interface CreateSignupRequest {
  name: string
  phone: string
  whatsapp: string
  program: CoreProgramId
  tier: Tier
  quizAnswers?: Record<string, string>
  referralCode?: string
  /** Women or Men. Needed to join; the server falls back to the member's saved one. */
  gender?: 'woman' | 'man'
}

export interface BatchSummary {
  id: string
  name: string
  startDate: string
  graduationDate: string | null
}

export interface CreateSignupResponse {
  signupId: string
  program: CoreProgramId
  tier: Tier
  amount: number
  isReturning: boolean
  phone: string
  batch?: BatchSummary | null
}

export interface SignupStatus {
  id: string
  program: CoreProgramId
  tier: Tier
  amount: number
  payment_status: 'n/a' | 'pending' | 'paid' | 'failed'
}

export interface AdminSignup {
  id: string
  program: CoreProgramId
  tier: Tier
  is_returning: boolean
  amount: number
  payment_status: SignupStatus['payment_status']
  mpesa_receipt: string | null
  whatsapp_sent_at: string | null
  created_at: string
  user_id: string | null
  name: string | null
  phone: string | null
  whatsapp: string | null
  access_tier: string | null
  elite_expires_at: string | null
}

export interface AdminSignupFilters {
  program?: string
  tier?: string
  payment_status?: string
  from?: string
  to?: string
  /** One member's signups and payments. */
  user?: string
}

export async function createSignup(data: CreateSignupRequest): Promise<CreateSignupResponse> {
  const response = await api.post<CreateSignupResponse>('/signups', data)
  return response.data
}

export async function getSignupStatus(signupId: string): Promise<SignupStatus> {
  const response = await api.get<SignupStatus>(`/signups/${signupId}/status`)
  return response.data
}

export async function getAdminSignups(filters: AdminSignupFilters = {}): Promise<AdminSignup[]> {
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
  const response = await api.get<AdminSignup[]>('/admin/signups', { params })
  return response.data
}
