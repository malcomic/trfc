import type { ReactNode } from 'react'
import { coachEyebrow, coachMuted } from './coachUi'

type Props = {
  eyebrow: string
  title: string
  subline?: ReactNode
  className?: string
}

/** Figma-style page intro: uppercase eyebrow, large Bebas title, muted subline. */
export default function CoachIntroHeader({ eyebrow, title, subline, className = '' }: Props) {
  return (
    <header className={`space-y-1.5 ${className}`}>
      <p className={coachEyebrow}>{eyebrow}</p>
      <h1 className="m-0 font-bebas text-4xl sm:text-5xl leading-none text-chalk light:text-chalk-light uppercase">
        {title}
      </h1>
      {subline != null && subline !== '' && <div className={`mt-1 ${coachMuted}`}>{subline}</div>}
    </header>
  )
}
