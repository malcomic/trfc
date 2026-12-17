import type { ReactNode } from 'react'
import { coachEyebrow, coachMuted } from './coachUi'

export default function CoachPageHeader({
  eyebrow = 'TRFC Coach',
  title,
  subline,
  right,
}: {
  eyebrow?: string
  title: string
  subline?: ReactNode
  right?: ReactNode
}) {
  return (
    <header className="flex flex-wrap justify-between items-end gap-3">
      <div className="min-w-0">
        <p className={coachEyebrow}>{eyebrow}</p>
        <h1 className="m-0 mt-1 font-bebas text-4xl sm:text-5xl text-chalk light:text-chalk-light leading-none">
          {title}
        </h1>
        {subline != null && subline !== '' && <div className={`mt-2 max-w-2xl ${coachMuted}`}>{subline}</div>}
      </div>
      {right != null && <div className="shrink-0">{right}</div>}
    </header>
  )
}
