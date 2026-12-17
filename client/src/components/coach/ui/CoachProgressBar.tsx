import { coachCardBorder } from './coachUi'

type Props = {
  label: string
  percent: number
  className?: string
}

/** Label + percent + CTA-colored track (Figma Tasks completion). */
export default function CoachProgressBar({ label, percent, className = '' }: Props) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)))
  return (
    <div className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 px-4 py-3.5 space-y-2.5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 font-barlow text-sm text-chalk light:text-chalk-light">{label}</p>
        <p className="m-0 font-barlow font-semibold text-sm text-fog light:text-fog-light tabular-nums">
          {clamped}%
        </p>
      </div>
      <div
        className="h-1 w-full bg-white/10 light:bg-black/10 overflow-hidden"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className="h-full bg-cta transition-[width] duration-300" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  )
}
