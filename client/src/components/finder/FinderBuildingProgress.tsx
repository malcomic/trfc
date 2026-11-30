import { useEffect, useRef, useState } from 'react'
import type { FinderStepId } from '../../content/finder/types'

const ROW_LABELS = [
  'Checking your weight and goal',
  'Matching you to {program}',
  'Working out your pace',
  'Setting your dates',
  'Writing your plan',
] as const

const STAGE_PERCENTS: Record<'Building' | 'Building2' | 'Building3' | 'Building4', number[]> = {
  Building: [100, 100, 27, 0, 0],
  Building2: [100, 100, 100, 60, 0],
  Building3: [100, 100, 100, 100, 40],
  Building4: [100, 100, 100, 100, 100],
}

const PREV_STAGE: Record<'Building' | 'Building2' | 'Building3' | 'Building4', number[]> = {
  Building: [0, 0, 0, 0, 0],
  Building2: STAGE_PERCENTS.Building,
  Building3: STAGE_PERCENTS.Building2,
  Building4: STAGE_PERCENTS.Building3,
}

/** ~1.5s per row when animating a full 0→100 fill. */
const MS_PER_PERCENT = 15

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function animateValue(
  from: number,
  to: number,
  onUpdate: (value: number) => void
): Promise<void> {
  if (from === to) {
    onUpdate(to)
    return Promise.resolve()
  }
  const delta = Math.abs(to - from)
  const duration = Math.max(400, delta * MS_PER_PERCENT)
  const started = performance.now()
  const direction = to > from ? 1 : -1

  return new Promise((resolve) => {
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const value = Math.round(from + direction * delta * eased)
      onUpdate(value)
      if (t < 1) requestAnimationFrame(tick)
      else {
        onUpdate(to)
        resolve()
      }
    }
    requestAnimationFrame(tick)
  })
}

export default function FinderBuildingProgress({
  stepId,
  programName = 'your program',
}: {
  stepId: Extract<FinderStepId, 'Building' | 'Building2' | 'Building3' | 'Building4'>
  programName?: string
}) {
  const [percents, setPercents] = useState<number[]>(() => [...PREV_STAGE[stepId]])
  const runId = useRef(0)

  useEffect(() => {
    const id = ++runId.current
    const from = [...PREV_STAGE[stepId]]
    const to = [...STAGE_PERCENTS[stepId]]

    if (prefersReducedMotion()) {
      setPercents(to)
      return
    }

    setPercents(from)

    ;(async () => {
      const next = [...from]
      for (let i = 0; i < to.length; i++) {
        if (runId.current !== id) return
        if (next[i] === to[i]) continue
        await animateValue(next[i]!, to[i]!, (value) => {
          if (runId.current !== id) return
          next[i] = value
          setPercents([...next])
        })
        next[i] = to[i]!
        if (runId.current === id) setPercents([...next])
      }
    })()

    return () => {
      runId.current += 1
    }
  }, [stepId])

  return (
    <div className="w-full flex flex-col gap-3.5 mt-2">
      {ROW_LABELS.map((template, i) => {
        const pct = percents[i] ?? 0
        const label = template.replace('{program}', programName)
        const active = pct > 0
        const done = pct >= 100
        return (
          <div key={template} className="text-left">
            <div className="flex justify-between text-[14px] mb-1">
              <span
                className={
                  done ? 'font-semibold text-night' : active ? 'font-medium text-night' : 'font-medium text-fog'
                }
              >
                {label}
              </span>
              <span className="text-fog tabular-nums">{pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-black/10 overflow-hidden">
              <div className="h-full rounded-full bg-cta" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
