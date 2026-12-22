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

export interface FinderLeadResponse {
  id: string
  email: string
  name: string | null
  program: string | null
}

/** Upsert a lean unpaid-finisher lead at Offer. */
export async function upsertFinderLead(body: FinderLeadRequest): Promise<FinderLeadResponse> {
  const response = await api.post('/finder/leads', body)
  return response.data
}

export async function unsubscribeFinderLead(token: string): Promise<void> {
  await api.post('/finder/leads/unsubscribe', { token })
}

export interface FinderFunnelEventBody {
  sessionId: string
  stepId: string
  event: 'view' | 'complete' | 'abandon'
  phase?: string
  goal?: string
  sex?: string
  programId?: string
  isReturning?: boolean
}

/** Fire-and-forget anonymous step event. Prefer sendBeacon on page hide. */
export async function postFinderFunnelEvent(body: FinderFunnelEventBody): Promise<void> {
  await api.post('/finder/funnel', body)
}

/** Best-effort send when the tab is closing (no await). */
export function beaconFinderFunnelEvent(body: FinderFunnelEventBody): void {
  try {
    const base = api.defaults.baseURL || '/api'
    const url = `${String(base).replace(/\/$/, '')}/finder/funnel`
    const blob = new Blob([JSON.stringify(body)], { type: 'application/json' })
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(url, blob)
      return
    }
  } catch {
    /* fall through */
  }
  void postFinderFunnelEvent(body).catch(() => undefined)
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

export type FinderBatchFillUnavailable = { available: false }

export type FinderBatchFillAvailable = {
  available: true
  batchId: string
  name: string
  startDate: string
  limit: number
  taken: number
  left: number
  percent: number
  full: boolean
}

export type FinderBatchFillResponse = FinderBatchFillUnavailable | FinderBatchFillAvailable

/** Live places fill for the open batch of a program (Offer bar). */
export async function getFinderBatchFill(programId: string): Promise<FinderBatchFillResponse> {
  const response = await api.get('/finder/batch-fill', { params: { programId } })
  return response.data
}
