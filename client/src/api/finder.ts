import api from './index'
import type { Tier } from '../content/onboarding'

export interface FinderLookupRequest {
  email?: string
  phone?: string
}

export interface FinderLookupResponse {
  isReturning: boolean
  email?: string | null
  phone?: string | null
}

/** Check whether email/phone already belongs to a TRFC account. Does not create anything. */
export async function lookupFinderIdentity(body: FinderLookupRequest): Promise<FinderLookupResponse> {
  const response = await api.post('/finder/lookup', body)
  return response.data
}

export interface FinderLeadRequest {
  email: string
  name?: string
  program?: string
}

/** Upsert a lean unpaid-finisher lead at Offer. Fire-and-forget from the client. */
export async function upsertFinderLead(body: FinderLeadRequest): Promise<void> {
  await api.post('/finder/leads', body)
}

export async function unsubscribeFinderLead(token: string): Promise<void> {
  await api.post('/finder/leads/unsubscribe', { token })
}

export interface FinderCheckoutRequest {
  name: string
  phone: string
  email?: string
  whatsapp?: string
  program: string
  tier: Tier
  quizAnswers: Record<string, unknown>
}

export async function createFinderCheckout(body: FinderCheckoutRequest) {
  const response = await api.post('/signups', {
    name: body.name,
    phone: body.phone,
    whatsapp: body.whatsapp ?? body.phone,
    program: body.program,
    tier: body.tier,
    quizAnswers: body.quizAnswers,
  })
  return response.data as {
    signupId: string
    program: string
    tier: Tier
    amount: number
    isReturning: boolean
    phone: string
  }
}
