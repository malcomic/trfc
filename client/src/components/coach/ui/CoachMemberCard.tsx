import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { coachAvatar, coachCardBorder, coachInitials, coachMuted } from './coachUi'

type Props = {
  to: string
  name: string
  detail: string
  status: string
  selected?: boolean
  onToggleSelect?: () => void
  selectAriaLabel?: string
  className?: string
  trailing?: ReactNode
}

/** Figma Members list card: avatar, name/program week, status, Open member. */
export default function CoachMemberCard({
  to,
  name,
  detail,
  status,
  selected,
  onToggleSelect,
  selectAriaLabel,
  className = '',
  trailing,
}: Props) {
  return (
    <article className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 p-4 space-y-3 ${className}`}>
      <div className="flex items-start gap-3">
        {onToggleSelect && (
          <label className="pt-3 min-h-[44px] flex items-center shrink-0">
            <input
              type="checkbox"
              checked={Boolean(selected)}
              onChange={onToggleSelect}
              aria-label={selectAriaLabel ?? `Select ${name}`}
            />
          </label>
        )}
        <span className={`${coachAvatar} w-12 h-12 text-base`}>{coachInitials(name)}</span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-barlow font-semibold text-base text-chalk light:text-chalk-light truncate">
            {name}
          </p>
          <p className={`m-0 mt-1 ${coachMuted} truncate`}>{detail}</p>
        </div>
        {trailing}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 font-barlow-condensed font-bold text-[11px] tracking-widest uppercase text-fog light:text-fog-light">
          {status}
        </p>
        <Link
          to={to}
          className="font-barlow text-sm text-accent light:text-accent-light no-underline hover:underline shrink-0"
        >
          Open member →
        </Link>
      </div>
    </article>
  )
}
