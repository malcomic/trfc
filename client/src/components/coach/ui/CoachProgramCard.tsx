import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { coachCardBorder, coachEyebrow, coachMuted } from './coachUi'

type Props = {
  to: string
  title: string
  eyebrow?: string
  blurb?: string
  meta?: string
  footer?: ReactNode
  variant?: 'featured' | 'compact'
  ctaLabel?: string
  className?: string
}

/** Programs list card — featured (large cover) or compact. */
export default function CoachProgramCard({
  to,
  title,
  eyebrow = 'TRFC assigned',
  blurb,
  meta,
  footer,
  variant = 'compact',
  ctaLabel = 'Open program →',
  className = '',
}: Props) {
  const featured = variant === 'featured'
  return (
    <article className={`${coachCardBorder} overflow-hidden bg-ash/40 light:bg-ash-light/60 ${className}`}>
      {featured && (
        <div className="h-28 sm:h-32 bg-gradient-to-br from-cta/30 via-ash to-ink light:from-cta/40 light:via-ash-light light:to-smoke-light" />
      )}
      <div className={`p-4 sm:p-5 space-y-3 ${featured ? '' : ''}`}>
        <p className={coachEyebrow}>{eyebrow}</p>
        <h2 className="m-0 font-bebas text-2xl sm:text-3xl leading-none text-chalk light:text-chalk-light uppercase">
          {title}
        </h2>
        {blurb && <p className={`m-0 ${coachMuted}`}>{blurb}</p>}
        {meta && <p className={`m-0 text-sm ${coachMuted}`}>{meta}</p>}
        {footer}
        <Link
          to={to}
          className="flex items-center justify-center min-h-[44px] px-3.5 font-barlow font-semibold text-sm no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5 transition-colors"
        >
          {ctaLabel}
        </Link>
      </div>
    </article>
  )
}
