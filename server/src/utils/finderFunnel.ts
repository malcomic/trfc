/** Allowed Find My Program step ids (keep in sync with client FinderStepId). */
export const FINDER_FUNNEL_STEP_IDS = new Set([
  'Main',
  'Progress',
  'Truth',
  'Goal',
  'Race',
  'Version',
  'Age',
  'Height',
  'Weight',
  'PathShape',
  'Name',
  'NameMsg',
  'Photo',
  'Reply',
  'Target',
  'GoalWeight',
  'MuscleGoal',
  'FatAreas',
  'MuscleAreas',
  'Testimonial',
  'Training',
  'Thanks',
  'R1',
  'R2',
  'R3',
  'R4',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'Email',
  'EmailBack',
  'Chart',
  'L1',
  'L2',
  'L3',
  'L4',
  'L5',
  'L6',
  'MsgFlex',
  'L7',
  'L8',
  'L9',
  'L10',
  'L14',
  'L15',
  'Testimonial2',
  'L11',
  'MsgGood',
  'L12',
  'L13',
  'Children',
  'MsgCircle',
  'S1',
  'S2',
  'S3',
  'Building',
  'Building2',
  'Building3',
  'Building4',
  'Result',
  'Offer',
  'Checkout',
  'MpesaWaiting',
  'Success',
  'Failed',
])

export const FINDER_FUNNEL_EVENTS = new Set(['view', 'complete', 'abandon'] as const)

/**
 * Lifestyle/social steps skipped in the lean onboarding funnel.
 * Keep in sync with client DISABLED_FINDER_STEPS (content/finder/schema.ts).
 */
export const DISABLED_FINDER_FUNNEL_STEPS = new Set([
  'L1',
  'L2',
  'L3',
  'L4',
  'L5',
  'L6',
  'MsgFlex',
  'L8',
  'L9',
  'L10',
  'L14',
  'L15',
  'L11',
  'MsgGood',
  'L12',
  'L13',
  'MsgCircle',
  'S1',
  'S2',
  'S3',
])

export const FINDER_FUNNEL_MILESTONES = [
  'Main',
  'Email',
  'Chart',
  'Result',
  'Offer',
  'Checkout',
  'Success',
] as const

export const FINDER_FUNNEL_PHASES = new Set(['getting_started', 'your_goal', 'your_plan'])

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export type FinderFunnelEventName = 'view' | 'complete' | 'abandon'

export interface ParsedFinderFunnelEvent {
  sessionId: string
  stepId: string
  event: FinderFunnelEventName
  phase: string | null
  goal: string | null
  sex: string | null
  programId: string | null
  isReturning: boolean | null
}

function shortString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > max) return null
  return trimmed
}

/** Parse one public funnel event. Ignores unknown fields (including answers). */
export function parseFinderFunnelEvent(raw: unknown): ParsedFinderFunnelEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const body = raw as Record<string, unknown>
  const sessionId = shortString(body.sessionId, 40)
  const stepId = shortString(body.stepId, 40)
  const event = shortString(body.event, 16)
  if (!sessionId || !UUID_RE.test(sessionId)) return null
  if (!stepId || !FINDER_FUNNEL_STEP_IDS.has(stepId)) return null
  if (DISABLED_FINDER_FUNNEL_STEPS.has(stepId)) return null
  if (!event || !FINDER_FUNNEL_EVENTS.has(event as FinderFunnelEventName)) return null

  const phaseRaw = shortString(body.phase, 24)
  const phase = phaseRaw && FINDER_FUNNEL_PHASES.has(phaseRaw) ? phaseRaw : null
  const goal = shortString(body.goal, 40)
  const sexRaw = shortString(body.sex, 10)
  const sex = sexRaw === 'men' || sexRaw === 'women' ? sexRaw : null
  const programId = shortString(body.programId, 40)
  const isReturning = typeof body.isReturning === 'boolean' ? body.isReturning : null

  return {
    sessionId,
    stepId,
    event: event as FinderFunnelEventName,
    phase,
    goal,
    sex,
    programId,
    isReturning,
  }
}

export function parseFinderFunnelBatch(body: unknown): ParsedFinderFunnelEvent[] {
  const list = Array.isArray(body)
    ? body
    : body && typeof body === 'object' && Array.isArray((body as { events?: unknown }).events)
      ? (body as { events: unknown[] }).events
      : body
        ? [body]
        : []
  const out: ParsedFinderFunnelEvent[] = []
  for (const item of list.slice(0, 20)) {
    const parsed = parseFinderFunnelEvent(item)
    if (parsed) out.push(parsed)
  }
  return out
}
