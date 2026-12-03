import { WEEK_STATE_LABELS, type WeekCell, type WeekState } from '../../api/coaches'

const CELL_STYLE: Record<WeekState, string> = {
  done: 'bg-green-500 text-black',
  partial: 'bg-amber-400 text-black',
  missed: 'bg-red-500 text-white',
  current: 'border-2 border-chalk light:border-chalk-light text-chalk light:text-chalk-light',
  frozen: 'bg-sky-400/60 text-black',
  not_open: 'bg-white/10 light:bg-black/10 text-fog light:text-fog-light',
}

/** Describes one week for hover text and screen readers. */
export function describeWeek(cell: WeekCell): string {
  const parts = [`Week ${cell.week}: ${WEEK_STATE_LABELS[cell.state]}`]
  if (cell.state !== 'not_open') {
    parts.push(`${cell.done} of ${cell.planned} sessions`)
    parts.push(cell.checkedIn ? 'check-in sent' : 'no check-in')
  }
  return parts.join(', ')
}

/** The last four weeks as small coloured squares: done, partly done, missed, this week, frozen or not open yet. */
export default function ComplianceCells({ weeks }: { weeks: WeekCell[] }) {
  if (weeks.length === 0) return <span className="font-barlow text-xs text-fog light:text-fog-light">No weeks yet</span>
  return (
    <ul className="m-0 p-0 list-none flex gap-1" aria-label="Last four weeks">
      {weeks.map((cell) => (
        <li
          key={cell.week}
          title={describeWeek(cell)}
          aria-label={describeWeek(cell)}
          className={`w-6 h-6 flex items-center justify-center text-[10px] font-barlow font-bold ${CELL_STYLE[cell.state]}`}
        >
          {cell.week}
        </li>
      ))}
    </ul>
  )
}
