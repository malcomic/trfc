import { Link } from 'react-router-dom'
import CoachChip, { type CoachChipTone } from './CoachChip'
import { coachAvatar, coachInitials } from './coachUi'

type Props = {
  to: string
  name: string
  detail: string
  action: string
  actionTone?: CoachChipTone
  className?: string
}

/** Priority coaching row: avatar, name/detail, action chip (REVIEW / REACH OUT). */
export default function CoachPriorityRow({
  to,
  name,
  detail,
  action,
  actionTone = 'neutral',
  className = '',
}: Props) {
  return (
    <Link
      to={to}
      className={`flex items-center gap-3 py-3 border-t border-white/8 light:border-black/8 first:border-t-0 no-underline min-h-[56px] ${className}`}
    >
      <span className={`${coachAvatar} w-11 h-11 text-sm`}>{coachInitials(name)}</span>
      <div className="flex-1 min-w-0">
        <p className="m-0 font-barlow font-semibold text-base text-chalk light:text-chalk-light truncate">
          {name}
        </p>
        <p className="m-0 mt-0.5 font-barlow text-sm text-fog light:text-fog-light truncate">{detail}</p>
      </div>
      <CoachChip tone={actionTone}>{action}</CoachChip>
    </Link>
  )
}
