import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { coachAppHeaderMinH } from './coachUi'

type Props = {
  /** Optional right-side content; defaults to inbox bell. */
  right?: ReactNode
  className?: string
}

export default function CoachAppHeader({ right, className = '' }: Props) {
  return (
    <header
      className={`sticky top-0 z-40 flex items-center justify-between gap-3 px-4 py-3 bg-ink light:bg-ink-light border-b border-white/5 light:border-black/8 ${coachAppHeaderMinH} ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-bebas text-2xl tracking-wide text-chalk light:text-chalk-light leading-none">
          TRFC
        </span>
        <span className="inline-flex items-center px-2 py-0.5 font-barlow-condensed font-bold text-[10px] tracking-widest uppercase bg-cta text-cta-ink">
          Coach
        </span>
      </div>
      {right !== undefined ? (
        right
      ) : (
        <Link
          to="/dashboard/coach/inbox"
          className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-chalk light:text-chalk-light no-underline"
          aria-label="Inbox notifications"
        >
          <Bell size={20} strokeWidth={2} />
        </Link>
      )}
    </header>
  )
}
