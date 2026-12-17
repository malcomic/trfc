import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import CoachChip, { type CoachChipTone } from './CoachChip'
import { coachAvatar, coachInitials } from './coachUi'

export default function CoachPersonRow({
  to,
  name,
  detail,
  chip,
  chipTone = 'neutral',
}: {
  to: string
  name: string
  detail: string
  chip?: ReactNode
  chipTone?: CoachChipTone
}) {
  return (
    <Link
      to={to}
      className="flex flex-wrap items-center gap-3 py-3 border-t border-white/8 light:border-black/8 first:border-t-0 no-underline hover:bg-white/5 light:hover:bg-black/5 -mx-1 px-1"
    >
      <div className={coachAvatar} aria-hidden="true">
        {coachInitials(name)}
      </div>
      <div className="flex-1 min-w-0 basis-[12rem]">
        <div className="font-barlow font-semibold text-sm text-chalk light:text-chalk-light truncate">{name}</div>
        <div className="font-barlow text-xs text-fog light:text-fog-light line-clamp-2">{detail}</div>
      </div>
      {chip != null && chip !== '' && <CoachChip tone={chipTone}>{chip}</CoachChip>}
    </Link>
  )
}
