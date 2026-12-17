import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { coachCardBorder } from './coachUi'

type Props = {
  category: string
  meta?: string
  title: string
  detail?: string
  ctaLabel: string
  to: string
  className?: string
  children?: ReactNode
}

/** Figma UP NEXT task card with full-width CTA. */
export default function CoachActionCard({
  category,
  meta,
  title,
  detail,
  ctaLabel,
  to,
  className = '',
}: Props) {
  return (
    <article className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 p-4 space-y-3 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 font-barlow-condensed font-bold text-[11px] tracking-widest uppercase text-fog light:text-fog-light">
          {category}
        </p>
        {meta != null && meta !== '' && (
          <p className="m-0 font-barlow text-xs text-fog light:text-fog-light shrink-0">{meta}</p>
        )}
      </div>
      <div>
        <h3 className="m-0 font-bebas text-2xl leading-none text-chalk light:text-chalk-light">{title}</h3>
        {detail != null && detail !== '' && (
          <p className="m-0 mt-2 font-barlow text-sm text-fog light:text-fog-light">{detail}</p>
        )}
      </div>
      <Link
        to={to}
        className="flex items-center justify-center min-h-[44px] px-3.5 font-barlow font-semibold text-sm no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5 transition-colors"
      >
        {ctaLabel}
      </Link>
    </article>
  )
}
