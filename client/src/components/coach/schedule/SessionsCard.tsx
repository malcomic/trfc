import {
  SESSION_KIND_LABELS,
  type CoachSession,
  type SessionKind,
  type SessionRepeat,
} from '../../../api/coaches'
import { CoachCard, coachMuted } from '../ui'
import { scheduleInput, scheduleLabel, schedulePrimaryBtn } from './scheduleUi'

export type SessionFormState = {
  kind: SessionKind
  title: string
  startsAt: string
  durationMinutes: number
  seatLimit: number
  repeat: SessionRepeat
}

export default function SessionsCard({
  sessions,
  form,
  onFormChange,
  status,
  onCreate,
  onCancel,
}: {
  sessions: CoachSession[]
  form: SessionFormState
  onFormChange: (patch: Partial<SessionFormState>) => void
  status: string
  onCreate: () => void
  onCancel: (sessionId: string) => void
}) {
  const active = sessions.filter((s) => !s.cancelledAt)

  return (
    <CoachCard title="Sessions">
      <p className={`m-0 mb-4 text-sm ${coachMuted}`}>
        Live Q&amp;A, graduation, and the Saturday community run.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 mb-4">
        <label className={scheduleLabel}>
          Type
          <select
            value={form.kind}
            onChange={(e) => onFormChange({ kind: e.target.value as SessionKind })}
            className={scheduleInput}
          >
            {(Object.keys(SESSION_KIND_LABELS) as SessionKind[]).map((k) => (
              <option key={k} value={k}>
                {SESSION_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className={scheduleLabel}>
          Title
          <input
            value={form.title}
            onChange={(e) => onFormChange({ title: e.target.value })}
            className={scheduleInput}
          />
        </label>
        <label className={scheduleLabel}>
          Starts at
          <input
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => onFormChange({ startsAt: e.target.value })}
            className={scheduleInput}
          />
        </label>
        <label className={scheduleLabel}>
          Repeat
          <select
            value={form.repeat}
            onChange={(e) => onFormChange({ repeat: e.target.value as SessionRepeat })}
            className={scheduleInput}
          >
            <option value="none">Does not repeat</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
      </div>

      <button type="button" onClick={onCreate} className={schedulePrimaryBtn}>
        Add session
      </button>
      {status && <p className="m-0 mt-2 font-barlow text-sm text-fog light:text-fog-light">{status}</p>}

      <ul className="m-0 mt-4 p-0 list-none">
        {active.map((s) => (
          <li
            key={s.id}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 border-t border-white/8 light:border-black/8 first:border-t-0"
          >
            <div>
              <div className="font-barlow text-sm text-chalk light:text-chalk-light">
                {SESSION_KIND_LABELS[s.kind]} · {s.title}
              </div>
              <div className="font-barlow text-xs text-fog light:text-fog-light">
                {new Date(s.startsAt).toLocaleString()} · {s.durationMinutes} min
                {s.seatLimit ? ` · ${s.seatLimit} seats` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onCancel(s.id)}
              className="font-barlow text-xs text-fog light:text-fog-light underline"
            >
              Cancel
            </button>
          </li>
        ))}
        {active.length === 0 && (
          <li className="py-3 font-barlow text-sm text-fog light:text-fog-light border-t border-white/8 light:border-black/8">
            No upcoming sessions.
          </li>
        )}
      </ul>
    </CoachCard>
  )
}
