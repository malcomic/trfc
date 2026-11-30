import type { ReactNode } from 'react'

/** Shared mobile item base: fixed peek width below md, free sizing on desktop. */
export const HOME_SCROLL_ITEM = 'flex-none w-[62%] md:min-w-0'

interface HomeScrollRowProps {
  children: ReactNode
  className?: string
}

/**
 * Horizontal swipe row below md; desktop layout via className
 * (e.g. md:flex-wrap, md:grid md:grid-cols-4).
 */
export default function HomeScrollRow({ children, className = '' }: HomeScrollRowProps) {
  return (
    <div
      className={`flex gap-3.5 overflow-x-auto md:overflow-visible pb-2 -mr-[6%] pr-[6%] md:mr-0 md:pr-0 scrollbar-none ${className}`.trim()}
    >
      {children}
    </div>
  )
}
