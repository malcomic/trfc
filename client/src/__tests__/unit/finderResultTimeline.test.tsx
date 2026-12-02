import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import FinderResultTimeline, { RESULT_HOLD_MS } from '../../components/finder/FinderResultTimeline'
import { CONFETTI_MS } from '../../components/finder/FinderCelebration'
import type { ResultSlide } from '../../content/finder/storySlides'

const slides: ResultSlide[] = ['Today', 'Halfway', 'Goal'].map((badge) => ({
  src: `/img/${badge}.jpg`,
  badge,
  caption: `${badge} caption`,
  alt: badge,
}))

function mockReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

const active = () =>
  [0, 1, 2].find((i) => screen.getByTestId(`timeline-slide-${i}`).getAttribute('data-active') === 'true')

const railProgress = () => screen.getByTestId('timeline-rail-fill').getAttribute('data-progress')

/** Timers are chained through React effects, so advance one hold per act. */
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

describe('FinderResultTimeline', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockReducedMotion(false)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('holds each slide, then moves on and drives the bar', () => {
    render(<FinderResultTimeline slides={slides} />)
    expect(active()).toBe(0)
    expect(railProgress()).toBe('0')

    advance(RESULT_HOLD_MS[0] - 1)
    expect(active()).toBe(0)
    advance(1)
    expect(active()).toBe(1)
    expect(railProgress()).toBe('0.5')

    advance(RESULT_HOLD_MS[1])
    expect(active()).toBe(2)
    expect(railProgress()).toBe('1')
  })

  it('celebrates only on the goal slide and pauses there before looping', () => {
    render(<FinderResultTimeline slides={slides} />)
    expect(screen.queryByTestId('goal-celebration')).toBeNull()

    advance(RESULT_HOLD_MS[0])
    advance(RESULT_HOLD_MS[1])
    expect(active()).toBe(2)
    expect(screen.getByTestId('goal-celebration')).toBeTruthy()
    expect(screen.getByText('Goal reached')).toBeTruthy()

    advance(RESULT_HOLD_MS[2] - 1)
    expect(active()).toBe(2)
    advance(1)
    expect(active()).toBe(0)
    expect(screen.queryByTestId('goal-celebration')).toBeNull()
  })

  it('jumps to a slide when its label is tapped', () => {
    render(<FinderResultTimeline slides={slides} />)
    fireEvent.click(screen.getByRole('button', { name: /^Goal/ }))
    expect(active()).toBe(2)
    expect(screen.getByTestId('goal-celebration')).toBeTruthy()
  })

  it('shows kg values on the labels only when the goal window has them', () => {
    const { rerender } = render(<FinderResultTimeline slides={slides} />)
    expect(screen.queryByText(/80 kg/)).toBeNull()
    rerender(
      <FinderResultTimeline
        slides={slides}
        goalWindow={{ startKg: 80, halfwayKg: 75, goalKg: 70, footnote: '' } as never}
      />
    )
    expect(screen.getByText(/80 kg/)).toBeTruthy()
    expect(screen.getByText(/70 kg/)).toBeTruthy()
  })

  it('does not auto-advance with reduced motion and shows a static goal badge', () => {
    mockReducedMotion(true)
    render(<FinderResultTimeline slides={slides} />)
    advance(60000)
    expect(active()).toBe(0)

    fireEvent.click(screen.getByRole('button', { name: /^Goal/ }))
    expect(active()).toBe(2)
    const badge = screen.getByText('Goal reached')
    expect(badge.className).not.toMatch(/animate-goal-pop/)
    expect(document.querySelectorAll('[data-confetti]')).toHaveLength(0)
  })

  it('rains paper confetti from the top once, staggered, then clears it', () => {
    render(<FinderResultTimeline slides={slides} />)
    fireEvent.click(screen.getByRole('button', { name: /^Goal/ }))

    const falling = Array.from(document.querySelectorAll<HTMLElement>('[data-confetti="fall"]'))
    expect(falling.length).toBeGreaterThanOrEqual(60)
    expect(document.querySelectorAll('[data-confetti="burst"]')).toHaveLength(0)
    // Pieces start spread over the first ~1.5 s and fall at different speeds.
    const delays = falling.map((el) => parseInt(el.style.animationDelay, 10))
    expect(Math.min(...delays)).toBe(0)
    expect(Math.max(...delays)).toBeLessThanOrEqual(1500)
    expect(new Set(falling.map((el) => el.style.animationDuration)).size).toBeGreaterThan(5)

    // After the shower the pieces are removed, but the badge stays while the goal slide is up.
    advance(CONFETTI_MS + 100)
    expect(document.querySelectorAll('[data-confetti]')).toHaveLength(0)
    expect(screen.getByText('Goal reached')).toBeTruthy()
  })
})
