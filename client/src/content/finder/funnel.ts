import type { FinderAnswers, FinderPhase, FinderStepId } from './types'
import { phaseFor } from './schema'

const SESSION_KEY = 'trfc_finder_session'

export type FinderFunnelEventName = 'view' | 'complete' | 'abandon'

export interface FinderFunnelEventPayload {
  sessionId: string
  stepId: FinderStepId
  event: FinderFunnelEventName
  phase: FinderPhase
  goal?: string
  sex?: 'men' | 'women'
  programId?: string
  isReturning?: boolean
}

export interface FinderFunnelContext {
  answers: FinderAnswers
  programId?: string | null
  isReturning?: boolean
}

/** Stable anonymous session id for this browser tab. */
export function getFinderFunnelSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY)
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing
    const id = crypto.randomUUID()
    sessionStorage.setItem(SESSION_KEY, id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

export function buildFinderFunnelEvent(
  stepId: FinderStepId,
  event: FinderFunnelEventName,
  ctx: FinderFunnelContext,
  sessionId = getFinderFunnelSessionId()
): FinderFunnelEventPayload {
  const payload: FinderFunnelEventPayload = {
    sessionId,
    stepId,
    event,
    phase: phaseFor(stepId),
  }
  if (ctx.answers.goal) payload.goal = ctx.answers.goal
  if (ctx.answers.sex === 'men' || ctx.answers.sex === 'women') payload.sex = ctx.answers.sex
  if (ctx.programId) payload.programId = ctx.programId
  if (typeof ctx.isReturning === 'boolean') payload.isReturning = ctx.isReturning
  return payload
}
