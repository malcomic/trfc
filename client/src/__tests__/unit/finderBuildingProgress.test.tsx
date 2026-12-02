import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import FinderBuildingProgress, {
  MIN_SEGMENT_MS,
  MS_PER_PERCENT,
  PREV_STAGE,
  STAGE_PERCENTS,
  planBuildingSegments,
} from '../../components/finder/FinderBuildingProgress'

describe('planBuildingSegments', () => {
  it('animates rows that go up, top to bottom, at a slow pace', () => {
    const { start, segments } = planBuildingSegments([0, 0, 0, 0, 0], STAGE_PERCENTS.Building)
    expect(start).toEqual([0, 0, 0, 0, 0])
    expect(segments.map((s) => s.row)).toEqual([0, 1, 2])
    expect(segments[0]).toMatchObject({ from: 0, to: 100, duration: 100 * MS_PER_PERCENT })
    expect(segments[0]!.duration).toBeGreaterThanOrEqual(3500)
  })

  it('keeps small steps on screen long enough to read', () => {
    const { segments } = planBuildingSegments([100, 100, 100, 50, 0], [100, 100, 100, 55, 0])
    expect(segments).toHaveLength(1)
    expect(segments[0]!.duration).toBe(MIN_SEGMENT_MS)
  })

  it('snaps rows down instead of animating backwards', () => {
    const { start, segments } = planBuildingSegments([100, 100, 100, 50, 0], STAGE_PERCENTS.Building)
    expect(start).toEqual([100, 100, 27, 0, 0])
    expect(segments).toHaveLength(0)
  })

  it('leaves both of the last two rows to animate on the final screen, for women and men', () => {
    // Women arrive from Building3, men straight from Building.
    for (const arrival of [STAGE_PERCENTS.Building3, STAGE_PERCENTS.Building]) {
      const { segments } = planBuildingSegments(arrival, STAGE_PERCENTS.Building4)
      const rows = segments.map((s) => s.row)
      expect(rows).toContain(3)
      expect(rows).toContain(4)
      const second = segments.find((s) => s.row === 3)!
      const last = segments.find((s) => s.row === 4)!
      expect(second.to - second.from).toBeGreaterThanOrEqual(50)
      expect(last.from).toBe(0)
    }
  })

  it('never shows the last row filled before the final screen', () => {
    for (const stage of ['Building', 'Building2', 'Building3'] as const) {
      expect(STAGE_PERCENTS[stage][4]).toBe(0)
    }
    expect(PREV_STAGE.Building4).toEqual(STAGE_PERCENTS.Building3)
  })
})

function mockReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

const pct = (label: RegExp) => Number(screen.getByText(label).parentElement!.textContent!.match(/(\d+)%/)![1])

/** Advance in 250 ms chunks so the chained row timers get to schedule between renders. */
const step = async (ms: number) => {
  for (let elapsed = 0; elapsed < ms; elapsed += 250) {
    await act(async () => {
      vi.advanceTimersByTime(250)
    })
  }
}

describe('FinderBuildingProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    mockReducedMotion(false)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('fills the last two rows one after the other on the final screen, then completes once', async () => {
    const onComplete = vi.fn()
    render(<FinderBuildingProgress stepId="Building4" onComplete={onComplete} />)
    expect(pct(/Setting your dates/)).toBe(50)
    expect(pct(/Writing your plan/)).toBe(0)

    await step(1000)
    const midDates = pct(/Setting your dates/)
    expect(midDates).toBeGreaterThan(50)
    expect(midDates).toBeLessThan(100)
    expect(pct(/Writing your plan/)).toBe(0)
    expect(onComplete).not.toHaveBeenCalled()

    await step(2500)
    expect(pct(/Setting your dates/)).toBe(100)
    expect(pct(/Writing your plan/)).toBeLessThan(100)
    expect(onComplete).not.toHaveBeenCalled()

    await step(6000)
    expect(pct(/Writing your plan/)).toBe(100)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('carries on from the bars on screen when the men skip straight to the final screen', async () => {
    const { rerender } = render(<FinderBuildingProgress stepId="Building" />)
    await step(10_500)
    expect(pct(/Working out your pace/)).toBe(27)
    expect(pct(/Setting your dates/)).toBe(0)

    rerender(<FinderBuildingProgress stepId="Building4" />)
    // Rows 3 and 4 do not snap to 100: they fill in front of the user.
    expect(pct(/Working out your pace/)).toBe(27)
    await step(1000)
    expect(pct(/Working out your pace/)).toBeGreaterThan(27)
    expect(pct(/Working out your pace/)).toBeLessThan(100)
    expect(pct(/Setting your dates/)).toBe(0)
    expect(pct(/Writing your plan/)).toBe(0)
  }, 30_000)

  it('completes immediately with reduced motion', async () => {
    mockReducedMotion(true)
    const onComplete = vi.fn()
    render(<FinderBuildingProgress stepId="Building4" onComplete={onComplete} />)
    await act(async () => {})
    expect(pct(/Writing your plan/)).toBe(100)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})
