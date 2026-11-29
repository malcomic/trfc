import type { OfferCountdown } from '../../hooks/useOfferCountdown'

interface OfferCountdownCellsProps {
  countdown: OfferCountdown
  size?: 'sm' | 'md'
}

export default function OfferCountdownCells({ countdown, size = 'sm' }: OfferCountdownCellsProps) {
  const cell =
    size === 'md'
      ? 'bg-night/80 light:bg-black/80 border border-white/15 rounded-md px-2.5 py-1.5 text-sm'
      : 'bg-night/80 light:bg-black/80 border border-white/15 rounded px-1.5 py-0.5 text-xs'
  const parts: [string, string][] = [
    [countdown.dd, 'd'],
    [countdown.hh, 'h'],
    [countdown.mm, 'm'],
    [countdown.ss, 's'],
  ]
  return (
    <span className="inline-flex gap-1.5 font-bold tabular-nums text-white">
      {parts.map(([value, unit]) => (
        <span key={unit} className={cell}>
          <b className="font-inherit">{value}</b>
          {unit}
        </span>
      ))}
    </span>
  )
}
