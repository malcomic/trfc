import { Link } from 'react-router-dom'
import { coachCardBorder } from './coachUi'

type Props = {
  to: string
  title: string
  subline?: string
  onNavigate?: () => void
  badgeCount?: number
  className?: string
}

export default function CoachDestinationRow({
  to,
  title,
  subline,
  onNavigate,
  badgeCount = 0,
  className = '',
}: Props) {
  const showBadge = badgeCount > 0
  return (
    <Link
      to={to}
      onClick={onNavigate}
      className={`flex items-center gap-3 px-3.5 py-3.5 min-h-[56px] no-underline ${coachCardBorder} bg-ash/40 light:bg-ash-light/60 hover:bg-white/5 light:hover:bg-black/5 transition-colors ${className}`}
    >
      <div className="flex-1 min-w-0">
        <p className="m-0 font-barlow font-semibold text-base text-chalk light:text-chalk-light truncate">
          {title}
        </p>
        {subline && (
          <p className="m-0 mt-0.5 font-barlow text-sm text-fog light:text-fog-light truncate">{subline}</p>
        )}
      </div>
      {showBadge && (
        <span className="min-w-[1.15rem] px-1.5 py-0.5 text-center text-[10px] font-barlow font-bold rounded-full bg-accent text-ink light:bg-accent-light light:text-chalk leading-none shrink-0">
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}
      <span className="text-fog light:text-fog-light font-barlow text-sm shrink-0" aria-hidden>
        →
      </span>
    </Link>
  )
}
