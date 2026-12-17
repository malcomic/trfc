import type { ReactNode } from 'react'
import { coachCardBorder } from './coachUi'

type StatProps = {
  value: ReactNode
  label: string
  className?: string
}

/** Compact glance cell (Figma “Today at a glance”). */
export function CoachGlanceStat({ value, label, className = '' }: StatProps) {
  return (
    <div className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 px-3 py-3 min-w-0 ${className}`}>
      <p className="m-0 font-bebas text-3xl leading-none text-chalk light:text-chalk-light tabular-nums">
        {value}
      </p>
      <p className="m-0 mt-1.5 font-barlow-condensed font-bold text-[11px] tracking-widest uppercase text-fog light:text-fog-light truncate">
        {label}
      </p>
    </div>
  )
}

export function CoachGlanceRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-3 gap-2.5 ${className}`}>{children}</div>
}
