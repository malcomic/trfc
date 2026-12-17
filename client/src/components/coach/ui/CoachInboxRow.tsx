import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { coachCardBorder, coachMuted } from './coachUi'

type Props = {
  to: string
  name: string
  meta: string
  waiting?: string
  when?: string
  chips?: ReactNode
  className?: string
}

/** Inbox conversation row — presentation wrapper around a deep link. */
export default function CoachInboxRow({
  to,
  name,
  meta,
  waiting,
  when,
  chips,
  className = '',
}: Props) {
  return (
    <Link
      to={to}
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3.5 no-underline ${coachCardBorder} bg-ash/30 light:bg-ash-light/50 hover:bg-white/5 light:hover:bg-black/5 transition-colors ${className}`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="m-0 font-barlow font-semibold text-base text-chalk light:text-chalk-light truncate">
            {name}
          </p>
          {chips}
        </div>
        <p className={`m-0 mt-1 text-sm ${coachMuted} truncate`}>{meta}</p>
      </div>
      <div className={`text-xs sm:text-right whitespace-nowrap shrink-0 ${coachMuted}`}>
        {waiting && <div>Waiting {waiting}</div>}
        {when && <div>{when}</div>}
      </div>
    </Link>
  )
}
