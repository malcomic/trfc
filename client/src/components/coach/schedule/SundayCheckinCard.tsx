import {
  SUNDAY_ATTENDANCE_LABELS,
  type SundayAgenda,
  type SundayAttendanceStatus,
  type SundayOccurrence,
  type SundaySettings,
} from '../../../api/coaches'
import { formatShortDay } from '../../../utils/joinError'
import { CoachCard, coachMuted } from '../ui'
import {
  scheduleInput,
  scheduleLabel,
  schedulePrimaryBtn,
  scheduleQuietBtn,
  scheduleTextarea,
} from './scheduleUi'

export type { SundayAgenda }

export default function SundayCheckinCard({
  sunday,
  occurrence,
  zoomLink,
  onZoomChange,
  agenda,
  onAgendaChange,
  members,
  onMemberStatus,
  recordingUrl,
  onRecordingChange,
  recapMessage,
  onRecapChange,
  status,
  onSaveSettings,
  onSaveAttendance,
  onSendRecap,
}: {
  sunday: SundaySettings | null
  occurrence: SundayOccurrence | null
  zoomLink: string
  onZoomChange: (v: string) => void
  agenda: SundayAgenda
  onAgendaChange: (key: keyof SundayAgenda, value: string) => void
  members: Array<{ id: string; name: string; status: SundayAttendanceStatus | null }>
  onMemberStatus: (id: string, status: SundayAttendanceStatus | null) => void
  recordingUrl: string
  onRecordingChange: (v: string) => void
  recapMessage: string
  onRecapChange: (v: string) => void
  status: string
  onSaveSettings: () => void
  onSaveAttendance: () => void
  onSendRecap: () => void
}) {
  return (
    <CoachCard title="Sunday check-in">
      <p className={`m-0 mb-4 text-sm ${coachMuted}`}>
        One Zoom call at 8 pm EAT for both women and men. Reminders go out Saturday evening and one hour
        before.
      </p>
      {occurrence && (
        <p className="m-0 mb-4 font-barlow text-sm text-chalk light:text-chalk-light">
          Next call: {formatShortDay(occurrence.callDate)} · 20:00 EAT
          {sunday?.zoomLink ? '' : ' · set your Zoom link below'}
        </p>
      )}

      <label className={`${scheduleLabel} mb-3`}>
        Zoom link
        <input
          value={zoomLink}
          onChange={(e) => onZoomChange(e.target.value)}
          placeholder="https://zoom.us/j/…"
          className={scheduleInput}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2 mb-4">
        {(
          [
            ['week_went', "How everyone's week went"],
            ['wins', 'Wins of the week'],
            ['insights', 'Insights'],
            ['next_week', 'Next week preview'],
            ['questions', 'Questions'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className={scheduleLabel}>
            {label}
            <textarea
              value={agenda[key]}
              onChange={(e) => onAgendaChange(key, e.target.value)}
              rows={2}
              className={scheduleTextarea}
            />
          </label>
        ))}
      </div>

      <button type="button" onClick={onSaveSettings} className={schedulePrimaryBtn}>
        Save Sunday settings
      </button>

      {occurrence && members.length > 0 && (
        <div className="space-y-3 pt-5 mt-5 border-t border-white/10 light:border-black/10">
          <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">Attendance</h3>
          <ul className="m-0 p-0 list-none">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5 border-t border-white/8 light:border-black/8 first:border-t-0"
              >
                <span className="font-barlow text-sm text-chalk light:text-chalk-light">{m.name}</span>
                <select
                  value={m.status || ''}
                  onChange={(e) =>
                    onMemberStatus(m.id, (e.target.value || null) as SundayAttendanceStatus | null)
                  }
                  className={`${scheduleInput} sm:max-w-[14rem]`}
                >
                  <option value="">Not marked</option>
                  {(Object.keys(SUNDAY_ATTENDANCE_LABELS) as SundayAttendanceStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {SUNDAY_ATTENDANCE_LABELS[s]}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          <label className={scheduleLabel}>
            Recording URL
            <input
              value={recordingUrl}
              onChange={(e) => onRecordingChange(e.target.value)}
              className={scheduleInput}
            />
          </label>
          <label className={scheduleLabel}>
            Recap message for members who missed
            <textarea
              value={recapMessage}
              onChange={(e) => onRecapChange(e.target.value)}
              rows={2}
              className={scheduleTextarea}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onSaveAttendance} className={schedulePrimaryBtn}>
              Save attendance
            </button>
            <button type="button" onClick={onSendRecap} className={scheduleQuietBtn}>
              Send recap to missed
            </button>
          </div>
        </div>
      )}

      {status && <p className="m-0 mt-3 font-barlow text-sm text-fog light:text-fog-light">{status}</p>}
    </CoachCard>
  )
}
