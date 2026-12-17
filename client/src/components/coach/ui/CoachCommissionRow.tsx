import { coachCardBorder, coachMuted } from './coachUi'

type Props = {
  name: string
  meta: string
  amount: string
  status: string
  className?: string
}

/** Commissions earnings breakdown row. */
export default function CoachCommissionRow({ name, meta, amount, status, className = '' }: Props) {
  return (
    <div
      className={`flex items-start justify-between gap-3 px-4 py-3.5 ${coachCardBorder} bg-ash/30 light:bg-ash-light/50 ${className}`}
    >
      <div className="min-w-0">
        <p className="m-0 font-barlow font-semibold text-base text-chalk light:text-chalk-light truncate">
          {name}
        </p>
        <p className={`m-0 mt-1 text-sm ${coachMuted} truncate`}>{meta}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="m-0 font-barlow font-semibold text-sm text-chalk light:text-chalk-light tabular-nums">
          {amount}
        </p>
        <p className={`m-0 mt-1 text-xs ${coachMuted}`}>{status}</p>
      </div>
    </div>
  )
}
