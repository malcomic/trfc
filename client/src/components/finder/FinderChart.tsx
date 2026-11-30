import { useEffect, useState } from 'react'
import type { GoalWindow } from '../../content/finder/goalWindow'

/** Animated goal timeline; respects prefers-reduced-motion. */
export default function FinderChart({
  goalWindow,
  label,
}: {
  goalWindow?: GoalWindow | null
  label?: string
}) {
  const [reduceMotion, setReduceMotion] = useState(false)
  const [drawn, setDrawn] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduceMotion(mq.matches)
    const onChange = () => setReduceMotion(mq.matches)
    mq.addEventListener?.('change', onChange)
    const t = window.setTimeout(() => setDrawn(true), reduceMotion ? 0 : 80)
    return () => {
      mq.removeEventListener?.('change', onChange)
      window.clearTimeout(t)
    }
  }, [reduceMotion])

  const hasKg =
    typeof goalWindow?.startKg === 'number' &&
    typeof goalWindow?.goalKg === 'number' &&
    goalWindow.startKg !== goalWindow.goalKg

  const topKg = hasKg ? Math.max(goalWindow!.startKg!, goalWindow!.goalKg!) : 100
  const bottomKg = hasKg ? Math.min(goalWindow!.startKg!, goalWindow!.goalKg!) : 60
  const midKg = hasKg ? (topKg + bottomKg) / 2 : 80

  const yFor = (kg: number) => {
    if (!hasKg) return 40
    const t = (kg - bottomKg) / (topKg - bottomKg || 1)
    return 72 - t * 54
  }

  const startY = hasKg ? yFor(goalWindow!.startKg!) : 72
  const endY = hasKg ? yFor(goalWindow!.goalKg!) : 18
  const path = `M 28 ${startY} C 70 ${startY - 8}, 120 ${(startY + endY) / 2}, 160 ${(startY + endY) / 2 - 4} S 200 ${endY + 4}, 220 ${endY}`
  const area = `${path} L 220 78 L 28 78 Z`

  const title = goalWindow?.headline || label || 'Your goal window'
  const footnote =
    goalWindow?.footnote || 'Dates firm up from your start photo, goal, and training days.'

  return (
    <div className="w-full rounded-xl border border-cta/35 bg-gradient-to-b from-cta/15 to-transparent p-4">
      <p className="m-0 mb-3 text-sm text-night font-semibold sr-only">{title}</p>
      <svg viewBox="0 0 240 90" className="w-full h-auto" role="img" aria-label={title}>
        <line x1="28" y1="78" x2="232" y2="78" stroke="#0b0b0b" strokeOpacity="0.12" />
        <line x1="28" y1="12" x2="28" y2="78" stroke="#0b0b0b" strokeOpacity="0.12" />
        {hasKg && (
          <>
            <text x="4" y={yFor(topKg) + 4} className="fill-fog" fontSize="8">
              {Math.round(topKg)}
            </text>
            <text x="4" y={yFor(midKg) + 4} className="fill-fog" fontSize="8">
              {Math.round(midKg)}
            </text>
            <text x="4" y={yFor(bottomKg) + 4} className="fill-fog" fontSize="8">
              {Math.round(bottomKg)}
            </text>
          </>
        )}
        <path
          d={area}
          fill="#FFC83D"
          fillOpacity={drawn || reduceMotion ? 0.18 : 0}
          style={{ transition: reduceMotion ? undefined : 'fill-opacity 0.8s ease 0.3s' }}
        />
        <path
          d={path}
          fill="none"
          stroke="#FFC83D"
          strokeWidth="3"
          strokeLinecap="round"
          style={{
            strokeDasharray: reduceMotion ? undefined : 280,
            strokeDashoffset: drawn || reduceMotion ? 0 : 280,
            transition: reduceMotion ? undefined : `stroke-dashoffset ${drawn ? '1.1s' : '0s'} ease-out`,
          }}
        />
        <circle
          cx="220"
          cy={endY}
          r="5"
          fill="#FFC83D"
          className={drawn || reduceMotion ? 'opacity-100' : 'opacity-0'}
          style={{ transition: reduceMotion ? undefined : 'opacity 0.4s ease 0.9s' }}
        />
      </svg>
      <p className="m-0 mt-2 text-[13px] text-fog leading-relaxed">{footnote}</p>
      <p className="m-0 mt-2 text-[13px] text-fog">Next, we look at your training week and habits.</p>
    </div>
  )
}
