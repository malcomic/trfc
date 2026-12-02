import { useEffect, useRef, useState } from 'react'
import type { FinderStepId } from '../../content/finder/types'

const ROW_LABELS = [
  'Checking your weight and goal',
  'Matching you to {program}',
  'Working out your pace',
  'Setting your dates',
  'Writing your plan',
] as const

export type BuildingStepId = Extract<FinderStepId, 'Building' | 'Building2' | 'Building3' | 'Building4'>

/**
 * Where each screen leaves the bars. The last screen always has real work left: "Setting your dates"
 * stays at 50% and "Writing your plan" at 0% until it, so both fill in front of the user. Men skip
 * Building2 and Building3 and simply carry on from wherever Building left off.
 */
export const STAGE_PERCENTS: Record<BuildingStepId, number[]> = {
  Building: [100, 100, 27, 0, 0],
  Building2: [100, 100, 100, 15, 0],
  Building3: [100, 100, 100, 50, 0],
  Building4: [100, 100, 100, 100, 100],
}

/** Bars shown when a screen first loads (for example after a refresh mid-flow). */
export const PREV_STAGE: Record<BuildingStepId, number[]> = {
  Building: [0, 0, 0, 0, 0],
  Building2: STAGE_PERCENTS.Building,
  Building3: STAGE_PERCENTS.Building2,
  Building4: STAGE_PERCENTS.Building3,
}

/** About 4 s for a full 0 to 100 fill. */
export const MS_PER_PERCENT = 40
/** Even a small step stays on screen long enough to read. */
export const MIN_SEGMENT_MS = 600
/** Pause between one row finishing and the next starting. */
export const ROW_GAP_MS = 250

export interface BuildingSegment {
  row: number
  from: number
  to: number
  duration: number
}

/**
 * Plan how to get from the bars on screen to a stage's targets. Rows that need to go down snap
 * straight to their target (for example after going back); rows that go up animate one after
 * another, top to bottom.
 */
export function planBuildingSegments(
  current: number[],
  target: number[]
): { start: number[]; segments: BuildingSegment[] } {
  const start = current.map((value, row) => Math.min(value, target[row] ?? value))
  const segments: BuildingSegment[] = []
  target.forEach((to, row) => {
    const from = start[row] ?? 0
    if (to <= from) return
    segments.push({
      row,
      from,
      to,
      duration: Math.max(MIN_SEGMENT_MS, (to - from) * MS_PER_PERCENT),
    })
  })
  return { start, segments }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function animateValue(
  from: number,
  to: number,
  duration: number,
  onUpdate: (value: number) => void,
  cancelled: () => boolean
): Promise<void> {
  const started = performance.now()
  return new Promise((resolve) => {
    const tick = (now: number) => {
      if (cancelled()) return resolve()
      const t = Math.min(1, (now - started) / duration)
      // Ease in and out so the fill reads as steady work instead of rushing at the start.
      const eased = (1 - Math.cos(Math.PI * t)) / 2
      onUpdate(Math.round(from + (to - from) * eased))
      if (t < 1) requestAnimationFrame(tick)
      else {
        onUpdate(to)
        resolve()
      }
    }
    requestAnimationFrame(tick)
  })
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

export default function FinderBuildingProgress({
  stepId,
  programName = 'your program',
  onComplete,
}: {
  stepId: BuildingStepId
  programName?: string
  /** Called once this screen's bars have reached their targets. */
  onComplete?: () => void
}) {
  const [percents, setPercents] = useState<number[]>(() => [...PREV_STAGE[stepId]])
  /** What is on screen right now, so the next screen carries on from here instead of resetting. */
  const current = useRef<number[]>([...PREV_STAGE[stepId]])
  const runId = useRef(0)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  useEffect(() => {
    const id = ++runId.current
    const cancelled = () => runId.current !== id
    const target = STAGE_PERCENTS[stepId]

    if (prefersReducedMotion()) {
      current.current = [...target]
      setPercents([...target])
      onCompleteRef.current?.()
      return () => {
        runId.current += 1
      }
    }

    const { start, segments } = planBuildingSegments(current.current, target)
    current.current = [...start]
    setPercents([...start])

    ;(async () => {
      for (let i = 0; i < segments.length; i++) {
        if (i > 0) {
          await wait(ROW_GAP_MS)
          if (cancelled()) return
        }
        const { row, from, to, duration } = segments[i]!
        await animateValue(
          from,
          to,
          duration,
          (value) => {
            if (cancelled()) return
            current.current[row] = value
            setPercents([...current.current])
          },
          cancelled
        )
        if (cancelled()) return
        current.current[row] = to
        setPercents([...current.current])
      }
      if (!cancelled()) onCompleteRef.current?.()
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
