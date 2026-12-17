import { Link } from 'react-router-dom'
import type { AvailabilitySlot } from '../../../api/coaches'
import { CoachCard, coachMuted } from '../ui'
import { scheduleInput, scheduleLabel, schedulePrimaryBtn } from './scheduleUi'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function minutesLabel(m: number) {
  const h = Math.floor(m / 60)
  const min = m % 60
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

export default function AvailabilityCard({
  note,
  onNoteChange,
  slots,
  onToggleWeekday,
  status,
  onSave,
}: {
  note: string
  onNoteChange: (v: string) => void
  slots: AvailabilitySlot[]
  onToggleWeekday: (weekday: number) => void
  status: string
  onSave: () => void
}) {
  return (
    <CoachCard title="Availability">
      <p className={`m-0 mb-4 text-sm ${coachMuted}`}>
        Shown on the member program home so they know when to expect a reply.
      </p>

      <label className={`${scheduleLabel} mb-4`}>
        Reply note
        <input value={note} onChange={(e) => onNoteChange(e.target.value)} className={scheduleInput} />
      </label>

      <div className="flex flex-wrap gap-2 mb-3">
        {WEEKDAYS.map((label, weekday) => {
          const on = slots.some((s) => s.weekday === weekday)
          return (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              onClick={() => onToggleWeekday(weekday)}
              className={`min-h-[40px] px-3 font-barlow-condensed font-bold text-xs tracking-widest uppercase border ${
                on
                  ? 'border-accent text-accent light:border-accent-light light:text-accent-light'
                  : 'border-white/15 light:border-black/15 text-fog light:text-fog-light'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      <ul className="m-0 mb-4 p-0 list-none space-y-2">
        {slots.map((slot, i) => (
          <li
            key={`${slot.weekday}-${slot.startMinute}-${i}`}
            className="font-barlow text-sm text-chalk light:text-chalk-light"
          >
            {WEEKDAYS[slot.weekday]} {minutesLabel(slot.startMinute)}–{minutesLabel(slot.endMinute)}{' '}
            (Nairobi)
          </li>
        ))}
      </ul>

      <button type="button" onClick={onSave} className={schedulePrimaryBtn}>
        Save availability
      </button>
      {status && <p className="m-0 mt-2 font-barlow text-sm text-fog light:text-fog-light">{status}</p>}

      <p className="m-0 mt-4 font-barlow text-sm">
        <Link to="/dashboard/coach/programs" className="text-accent light:text-accent-light no-underline">
          Back to programs
        </Link>
      </p>
    </CoachCard>
  )
}
