import { useEffect, useState, type CSSProperties } from 'react'
import { Trophy } from 'lucide-react'

const COLORS = ['bg-cta', 'bg-white', 'bg-amber-300', 'bg-orange-400', 'bg-sky-300', 'bg-pink-400']

/** Paper confetti shapes as [width, height, rounded] at scale 1. */
const SHAPES: [number, number, string][] = [
  [6, 12, 'rounded-[1px]'],
  [8, 8, 'rounded-full'],
]
/** Far, mid and near layers: bigger pieces are nearer, so they fall faster. */
const DEPTHS = [
  { scale: 0.75, fall: 4200 },
  { scale: 1, fall: 3400 },
  { scale: 1.3, fall: 2700 },
]

/** How long the shower is mounted: the latest piece starts at 1.5 s and falls for under 5 s. */
export const CONFETTI_MS = 7000

/** One shower from the top. Start times are spread over ~1.5 s so it pours in rather than dropping as a sheet. */
const PIECES = Array.from({ length: 70 }, (_, i) => {
  const depth = DEPTHS[i % 3]!
  const [w, h, rounded] = SHAPES[(i * 7) % 2]!
  return {
    left: (i * 37 + 11) % 100,
    delay: (i * 23) % 1500,
    fall: depth.fall + ((i * 131) % 500),
    sway: 10 + ((i * 7) % 20),
    swayDuration: 1400 + ((i * 211) % 1800),
    flipDuration: 900 + ((i * 173) % 1100),
    width: Math.round(w * depth.scale),
    height: Math.round(h * depth.scale),
    rounded,
    color: COLORS[i % COLORS.length]!,
  }
})

/**
 * Paper confetti that rains down once from the top, plus a "Goal reached" badge, clipped to the photo
 * frame. Mount it with a fresh `key` each time the goal slide becomes active so it replays. With
 * reduced motion only the badge shows, without animation.
 */
export default function FinderCelebration({ reduceMotion }: { reduceMotion: boolean }) {
  const [showConfetti, setShowConfetti] = useState(true)

  // The pieces are invisible once they have fallen; drop them so nothing lingers in the page.
  useEffect(() => {
    if (reduceMotion) return
    const id = window.setTimeout(() => setShowConfetti(false), CONFETTI_MS)
    return () => window.clearTimeout(id)
  }, [reduceMotion])

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" data-testid="goal-celebration">
      {!reduceMotion &&
        showConfetti &&
        PIECES.map((piece, i) => (
          <span
            key={i}
            aria-hidden="true"
            data-confetti="fall"
            className="absolute animate-confetti-fall will-change-[top]"
            style={{
              left: `${piece.left}%`,
              animationDuration: `${piece.fall}ms`,
              animationDelay: `${piece.delay}ms`,
            }}
          >
            <span
              className="block animate-confetti-sway"
              style={
                {
                  perspective: 300,
                  '--sway': `${piece.sway}px`,
                  animationDuration: `${piece.swayDuration}ms`,
                } as CSSProperties
              }
            >
              <span
                className={`block animate-confetti-flip will-change-transform ${piece.rounded} ${piece.color}`}
                style={{
                  width: piece.width,
                  height: piece.height,
                  animationDuration: `${piece.flipDuration}ms`,
                }}
              />
            </span>
          </span>
        ))}
      <span
        className={`absolute top-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 whitespace-nowrap bg-cta text-cta-ink font-bold text-[13px] px-3 py-1.5 rounded-full shadow-lg ${
          reduceMotion ? '' : 'animate-goal-pop'
        }`}
      >
        <Trophy size={15} aria-hidden="true" /> Goal reached
      </span>
    </div>
  )
}
