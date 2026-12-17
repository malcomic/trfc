import type { ReactNode } from 'react'

export interface CoachKvItem {
  label: ReactNode
  value: ReactNode
  muted?: boolean
}

export default function CoachKvList({ items }: { items: CoachKvItem[] }) {
  return (
    <div className="space-y-0">
      {items.map((item, i) => (
        <div
          key={i}
          className={`flex justify-between gap-3 font-barlow text-sm py-1.5 ${
            item.muted ? 'text-fog light:text-fog-light' : 'text-chalk light:text-chalk-light'
          }`}
        >
          <span className="min-w-0">{item.label}</span>
          <span className={`shrink-0 font-semibold ${item.muted ? '' : 'text-chalk light:text-chalk-light'}`}>
            {item.value}
          </span>
        </div>
      ))}
    </div>
  )
}
