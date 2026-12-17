import type { ReactNode } from 'react'
import { coachCardBorder } from './coachUi'

export default function CoachStat({
  label,
  value,
  suffix,
  note,
}: {
  label: string
  value: ReactNode
  suffix?: ReactNode
  note?: ReactNode
}) {
  return (
    <div className={`${coachCardBorder} p-4`}>
      <div className="font-barlow text-sm text-fog light:text-fog-light">{label}</div>
      <div className="mt-1 font-bebas text-3xl sm:text-[1.9rem] leading-none text-chalk light:text-chalk-light">
        {value}
        {suffix != null && (
          <span className="ml-1 font-bebas text-xl text-fog light:text-fog-light font-normal">{suffix}</span>
        )}
      </div>
      {note != null && note !== '' && (
        <div className="mt-1.5 font-barlow text-xs text-fog light:text-fog-light">{note}</div>
      )}
    </div>
  )
}

export function CoachStatGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">{children}</div>
}
