import type { ReactNode } from 'react'
import { coachCardBorder, coachCardPad, coachTitle } from './coachUi'

export default function CoachCard({
  title,
  titleRight,
  children,
  className = '',
  as: Tag = 'section',
}: {
  title?: ReactNode
  titleRight?: ReactNode
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
}) {
  return (
    <Tag className={`${coachCardBorder} ${coachCardPad} ${className}`}>
      {(title != null || titleRight != null) && (
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          {title != null && (typeof title === 'string' ? <h2 className={coachTitle}>{title}</h2> : title)}
          {titleRight}
        </div>
      )}
      {children}
    </Tag>
  )
}
