import { useEffect, useState } from 'react'

const TARGET = 70
const DURATION_MS = 1400

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function FinderThanksProgress() {
  const [percent, setPercent] = useState(0)

  useEffect(() => {
    if (prefersReducedMotion()) {
      setPercent(TARGET)
      return
    }

    let frame = 0
    const started = performance.now()

    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / DURATION_MS)
      // Ease out cubic so it feels deliberate, not linear snap.
      const eased = 1 - Math.pow(1 - t, 3)
      setPercent(Math.round(TARGET * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div className="w-full space-y-2">
      <div className="flex justify-between text-[13px] text-fog">
        <span>Building your plan</span>
        <span className="tabular-nums font-semibold text-night">{percent}%</span>
      </div>
      <div className="w-full h-2 rounded-full bg-black/10 overflow-hidden">
        <div className="h-full bg-cta rounded-full" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
