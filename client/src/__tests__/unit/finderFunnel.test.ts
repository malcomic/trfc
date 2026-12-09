import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildFinderFunnelEvent, getFinderFunnelSessionId } from '../../content/finder/funnel'

describe('getFinderFunnelSessionId', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('reuses the same session id in the tab', () => {
    const first = getFinderFunnelSessionId()
    const second = getFinderFunnelSessionId()
    expect(first).toMatch(/^[0-9a-f-]{36}$/i)
    expect(second).toBe(first)
  })
})

describe('buildFinderFunnelEvent', () => {
  it('builds a lean payload with coarse fields only', () => {
    const payload = buildFinderFunnelEvent(
      'Offer',
      'view',
      {
        answers: { goal: 'lose_fat', sex: 'women', name: 'Ada' },
        programId: 'fat-loss',
        isReturning: false,
      },
      '11111111-1111-4111-8111-111111111111'
    )
    expect(payload).toEqual({
      sessionId: '11111111-1111-4111-8111-111111111111',
      stepId: 'Offer',
      event: 'view',
      phase: 'your_plan',
      goal: 'lose_fat',
      sex: 'women',
      programId: 'fat-loss',
      isReturning: false,
    })
    expect(payload).not.toHaveProperty('answers')
  })
})
