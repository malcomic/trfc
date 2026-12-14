import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Loader } from 'lucide-react'
import {
  SESSION_KIND_LABELS,
  SUNDAY_ATTENDANCE_LABELS,
  cancelCoachSession,
  createCoachSession,
  getCoachAvailability,
  getSundayOccurrence,
  getSundaySettings,
  listCoachPrograms,
  listCoachSessions,
  listSundayOccurrences,
  postSundayRecap,
  putCoachAvailability,
  putSundayAttendance,
  putSundayOccurrence,
  putSundaySettings,
  type AvailabilitySlot,
  type CoachProgramSummary,
  type CoachSession,
  type SessionKind,
  type SessionRepeat,
  type SundayAttendanceStatus,
  type SundayOccurrence,
  type SundaySettings,
} from '../../api/coaches'
import { formatShortDay } from '../../utils/joinError'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function minutesLabel(m: number) {
  const h = Math.floor(m / 60)
  const min = m % 60
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

export default function CoachSchedule() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [programs, setPrograms] = useState<CoachProgramSummary[]>([])
  const [programSlug, setProgramSlug] = useState(searchParams.get('program') || '')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [sunday, setSunday] = useState<SundaySettings | null>(null)
  const [zoomLink, setZoomLink] = useState('')
  const [agenda, setAgenda] = useState({
    week_went: '',
    wins: '',
    insights: '',
    next_week: '',
    questions: '',
  })
  const [occurrence, setOccurrence] = useState<SundayOccurrence | null>(null)
  const [members, setMembers] = useState<
    Array<{ id: string; name: string; status: SundayAttendanceStatus | null }>
  >([])
  const [recordingUrl, setRecordingUrl] = useState('')
  const [recapMessage, setRecapMessage] = useState('')
  const [sundayStatus, setSundayStatus] = useState('')

  const [sessions, setSessions] = useState<CoachSession[]>([])
  const [sessionForm, setSessionForm] = useState({
    kind: 'qa' as SessionKind,
    title: '',
    startsAt: '',
    durationMinutes: 60,
    seatLimit: 70,
    repeat: 'none' as SessionRepeat,
  })
  const [sessionStatus, setSessionStatus] = useState('')

  const [availNote, setAvailNote] = useState('')
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [availStatus, setAvailStatus] = useState('')

  const selectedProgram = useMemo(
    () => programs.find((p) => p.slug === programSlug) ?? programs[0],
    [programs, programSlug]
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([listCoachPrograms(), getCoachAvailability(), listCoachSessions()])
      .then(([progs, avail, sess]) => {
        if (cancelled) return
        setPrograms(progs)
        const slug = searchParams.get('program') || progs[0]?.slug || ''
        setProgramSlug(slug)
        setAvailNote(avail.note)
        setSlots(avail.slots)
        setSessions(sess)
      })
      .catch(() => !cancelled && setError('Could not load schedule.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, [])

  useEffect(() => {
    if (!selectedProgram) return
    let cancelled = false
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('program', selectedProgram.slug)
        return next
      },
      { replace: true }
    )
    Promise.all([getSundaySettings(selectedProgram.slug), listSundayOccurrences(selectedProgram.slug)])
      .then(async ([settings, occurrences]) => {
        if (cancelled) return
        setSunday(settings)
        setZoomLink(settings.zoomLink || '')
        setAgenda(settings.agenda)
        const nextOcc = settings.nextOccurrence || occurrences[0] || null
        setOccurrence(nextOcc)
        if (nextOcc) {
          setRecordingUrl(nextOcc.recordingUrl || '')
          const detail = await getSundayOccurrence(selectedProgram.slug, nextOcc.id)
          if (cancelled) return
          setOccurrence(detail.occurrence)
          setMembers(detail.members.map((m) => ({ id: m.id, name: m.name, status: m.status })))
        } else {
          setMembers([])
        }
      })
      .catch(() => {
        if (!cancelled) setSundayStatus('Could not load Sunday settings')
      })
    return () => {
      cancelled = true
    }
  }, [selectedProgram, setSearchParams])

  async function saveSundaySettings() {
    if (!selectedProgram) return
    setSundayStatus('Saving…')
    try {
      const saved = await putSundaySettings(selectedProgram.slug, {
        zoomLink: zoomLink.trim() || null,
        agenda,
        enabled: true,
      })
      setSunday(saved)
      setOccurrence(saved.nextOccurrence)
      setSundayStatus('Saved')
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined
      setSundayStatus(msg || 'Could not save')
    }
  }

  async function saveAttendance() {
    if (!selectedProgram || !occurrence) return
    const entries = members
      .filter((m) => m.status)
      .map((m) => ({ participantId: m.id, status: m.status as SundayAttendanceStatus }))
    if (entries.length === 0) {
      setSundayStatus('Tick at least one member')
      return
    }
    setSundayStatus('Saving attendance…')
    try {
      await putSundayAttendance(selectedProgram.slug, occurrence.id, entries, true)
      if (recordingUrl.trim()) {
        await putSundayOccurrence(selectedProgram.slug, occurrence.id, {
          recordingUrl: recordingUrl.trim(),
          markHeld: true,
        })
      }
      setSundayStatus('Attendance saved')
    } catch {
      setSundayStatus('Could not save attendance')
    }
  }

  async function sendRecap() {
    if (!selectedProgram || !occurrence) return
    setSundayStatus('Sending recap…')
    try {
      const result = await postSundayRecap(selectedProgram.slug, occurrence.id, {
        message: recapMessage || undefined,
        recordingUrl: recordingUrl.trim() || null,
      })
      setSundayStatus(`Recap sent · ${result.emailed} emails · ${result.groupsPosted} group posts`)
    } catch {
      setSundayStatus('Could not send recap')
    }
  }

  async function createSession() {
    if (!selectedProgram || !sessionForm.title.trim() || !sessionForm.startsAt) {
      setSessionStatus('Add a title and start time')
      return
    }
    setSessionStatus('Creating…')
    try {
      const created = await createCoachSession({
        programId: selectedProgram.id,
        kind: sessionForm.kind,
        title: sessionForm.title.trim(),
        startsAt: new Date(sessionForm.startsAt).toISOString(),
        durationMinutes: sessionForm.durationMinutes,
        seatLimit: sessionForm.seatLimit,
        repeat: sessionForm.repeat,
      })
      setSessions((prev) => [...prev, ...created].sort((a, b) => a.startsAt.localeCompare(b.startsAt)))
      setSessionForm((f) => ({ ...f, title: '' }))
      setSessionStatus(`Created ${created.length} session${created.length === 1 ? '' : 's'}`)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined
      setSessionStatus(msg || 'Could not create')
    }
  }

  async function saveAvailability() {
    setAvailStatus('Saving…')
    try {
      const saved = await putCoachAvailability({ note: availNote, slots })
      setSlots(saved.slots)
      setAvailNote(saved.note)
      setAvailStatus('Saved')
    } catch {
      setAvailStatus('Could not save')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading schedule…
      </div>
    )
  }

  if (error) {
    return <p className="m-0 text-red-500 font-barlow">{error}</p>
  }

  if (programs.length === 0) {
    return (
      <div className="space-y-3">
        <h1 className="m-0 font-bebas text-4xl text-chalk light:text-chalk-light">Schedule</h1>
        <p className="m-0 font-barlow text-fog light:text-fog-light">
          No programs assigned yet. Ask an admin to assign you a program.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="m-0 font-bebas text-4xl text-chalk light:text-chalk-light">Schedule</h1>
        <p className="m-0 mt-2 font-barlow text-fog light:text-fog-light">
          Sunday check-in, group sessions, and when members can expect a reply.
        </p>
        <label className="mt-4 flex flex-col gap-1 max-w-sm font-barlow text-sm text-fog light:text-fog-light">
          Program
          <select
            value={selectedProgram?.slug || ''}
            onChange={(e) => setProgramSlug(e.target.value)}
            className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="space-y-4">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Sunday check-in</h2>
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
          One Zoom call at 8 pm EAT for both women and men. Reminders go out Saturday evening and one hour
          before.
        </p>
        {occurrence && (
          <p className="m-0 font-barlow text-sm text-chalk light:text-chalk-light">
            Next call: {formatShortDay(occurrence.callDate)} · 20:00 EAT
            {sunday?.zoomLink ? '' : ' · set your Zoom link below'}
          </p>
        )}
        <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
          Zoom link
          <input
            value={zoomLink}
            onChange={(e) => setZoomLink(e.target.value)}
            placeholder="https://zoom.us/j/…"
            className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['week_went', "How everyone's week went"],
              ['wins', 'Wins of the week'],
              ['insights', 'Insights'],
              ['next_week', 'Next week preview'],
              ['questions', 'Questions'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
              {label}
              <textarea
                value={agenda[key]}
                onChange={(e) => setAgenda((a) => ({ ...a, [key]: e.target.value }))}
                rows={2}
                className="px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void saveSundaySettings()}
          className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase bg-accent text-ink light:bg-accent-light"
        >
          Save Sunday settings
        </button>

        {occurrence && members.length > 0 && (
          <div className="space-y-3 pt-4">
            <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">Attendance</h3>
            <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
              {members.map((m) => (
                <li key={m.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-3">
                  <span className="font-barlow text-sm text-chalk light:text-chalk-light">{m.name}</span>
                  <select
                    value={m.status || ''}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((row) =>
                          row.id === m.id
                            ? { ...row, status: (e.target.value || null) as SundayAttendanceStatus | null }
                            : row
                        )
                      )
                    }
                    className="min-h-[40px] px-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm"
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
            <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
              Recording URL
              <input
                value={recordingUrl}
                onChange={(e) => setRecordingUrl(e.target.value)}
                className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
              />
            </label>
            <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
              Recap message for members who missed
              <textarea
                value={recapMessage}
                onChange={(e) => setRecapMessage(e.target.value)}
                rows={2}
                className="px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void saveAttendance()}
                className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase bg-accent text-ink light:bg-accent-light"
              >
                Save attendance
              </button>
              <button
                type="button"
                onClick={() => void sendRecap()}
                className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase border border-white/20 light:border-black/20 text-chalk light:text-chalk-light"
              >
                Send recap to missed
              </button>
            </div>
          </div>
        )}
        {sundayStatus && <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">{sundayStatus}</p>}
      </section>

      <section className="space-y-4">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Sessions</h2>
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
          Live Q&amp;A, graduation, and the Saturday community run.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
            Type
            <select
              value={sessionForm.kind}
              onChange={(e) => setSessionForm((f) => ({ ...f, kind: e.target.value as SessionKind }))}
              className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
            >
              {(Object.keys(SESSION_KIND_LABELS) as SessionKind[]).map((k) => (
                <option key={k} value={k}>
                  {SESSION_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
            Title
            <input
              value={sessionForm.title}
              onChange={(e) => setSessionForm((f) => ({ ...f, title: e.target.value }))}
              className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
            />
          </label>
          <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
            Starts at
            <input
              type="datetime-local"
              value={sessionForm.startsAt}
              onChange={(e) => setSessionForm((f) => ({ ...f, startsAt: e.target.value }))}
              className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
            />
          </label>
          <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
            Repeat
            <select
              value={sessionForm.repeat}
              onChange={(e) => setSessionForm((f) => ({ ...f, repeat: e.target.value as SessionRepeat }))}
              className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
            >
              <option value="none">Does not repeat</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          onClick={() => void createSession()}
          className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase bg-accent text-ink light:bg-accent-light"
        >
          Add session
        </button>
        {sessionStatus && <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">{sessionStatus}</p>}
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {sessions
            .filter((s) => !s.cancelledAt && (!selectedProgram || s.programId === selectedProgram.id || !s.programId))
            .map((s) => (
              <li key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3">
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
                  onClick={() =>
                    void cancelCoachSession(s.id).then(() =>
                      setSessions((prev) => prev.map((row) => (row.id === s.id ? { ...row, cancelledAt: new Date().toISOString() } : row)))
                    )
                  }
                  className="font-barlow text-xs text-fog light:text-fog-light underline"
                >
                  Cancel
                </button>
              </li>
            ))}
          {sessions.filter((s) => !s.cancelledAt).length === 0 && (
            <li className="px-4 py-3 font-barlow text-sm text-fog light:text-fog-light">No upcoming sessions.</li>
          )}
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Availability</h2>
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
          Shown on the member program home so they know when to expect a reply.
        </p>
        <label className="flex flex-col gap-1 font-barlow text-sm text-fog light:text-fog-light">
          Reply note
          <input
            value={availNote}
            onChange={(e) => setAvailNote(e.target.value)}
            className="min-h-[44px] px-3 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((label, weekday) => {
            const on = slots.some((s) => s.weekday === weekday)
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setSlots((prev) => {
                    if (prev.some((s) => s.weekday === weekday)) {
                      return prev.filter((s) => s.weekday !== weekday)
                    }
                    return [...prev, { weekday, startMinute: 9 * 60, endMinute: 17 * 60 }].sort(
                      (a, b) => a.weekday - b.weekday
                    )
                  })
                }}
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
        <ul className="m-0 p-0 list-none space-y-2">
          {slots.map((slot, i) => (
            <li key={`${slot.weekday}-${slot.startMinute}-${i}`} className="font-barlow text-sm text-chalk light:text-chalk-light">
              {WEEKDAYS[slot.weekday]} {minutesLabel(slot.startMinute)}–{minutesLabel(slot.endMinute)} (Nairobi)
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => void saveAvailability()}
          className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase bg-accent text-ink light:bg-accent-light"
        >
          Save availability
        </button>
        {availStatus && <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">{availStatus}</p>}
        <p className="m-0 font-barlow text-sm">
          <Link to="/dashboard/coach/programs" className="text-accent light:text-accent-light no-underline">
            Back to programs
          </Link>
        </p>
      </section>
    </div>
  )
}
