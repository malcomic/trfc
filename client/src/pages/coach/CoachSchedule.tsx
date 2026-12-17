import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loader } from 'lucide-react'
import {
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
import AvailabilityCard from '../../components/coach/schedule/AvailabilityCard'
import SessionsCard, { type SessionFormState } from '../../components/coach/schedule/SessionsCard'
import SundayCheckinCard from '../../components/coach/schedule/SundayCheckinCard'
import { scheduleInput, scheduleLabel } from '../../components/coach/schedule/scheduleUi'
import { CoachIntroHeader, coachSectionGap } from '../../components/coach/ui'
import type { SundayAgenda } from '../../api/coaches'

export default function CoachSchedule() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [programs, setPrograms] = useState<CoachProgramSummary[]>([])
  const [programSlug, setProgramSlug] = useState(searchParams.get('program') || '')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [sunday, setSunday] = useState<SundaySettings | null>(null)
  const [zoomLink, setZoomLink] = useState('')
  const [agenda, setAgenda] = useState<SundayAgenda>({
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
  const [sessionForm, setSessionForm] = useState<SessionFormState>({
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
      <div className={coachSectionGap}>
        <CoachIntroHeader
          eyebrow="Time well spent"
          title="Your coaching calendar."
          subline="No programs assigned yet. Ask an admin to assign you a program."
        />
      </div>
    )
  }

  const visibleSessions = sessions.filter(
    (s) => !s.cancelledAt && (!selectedProgram || s.programId === selectedProgram.id || !s.programId)
  )

  return (
    <div className={coachSectionGap}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CoachIntroHeader
          className="flex-1 min-w-[12rem]"
          eyebrow="Time well spent"
          title="Your coaching calendar."
          subline="Sunday check-in, group sessions, and when members can expect a reply."
        />
        <label className={`${scheduleLabel} min-w-[12rem] shrink-0`}>
          Program
          <select
            value={selectedProgram?.slug || ''}
            onChange={(e) => setProgramSlug(e.target.value)}
            className={scheduleInput}
          >
            {programs.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <SundayCheckinCard
        sunday={sunday}
        occurrence={occurrence}
        zoomLink={zoomLink}
        onZoomChange={setZoomLink}
        agenda={agenda}
        onAgendaChange={(key, value) => setAgenda((a) => ({ ...a, [key]: value }))}
        members={members}
        onMemberStatus={(id, status) =>
          setMembers((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)))
        }
        recordingUrl={recordingUrl}
        onRecordingChange={setRecordingUrl}
        recapMessage={recapMessage}
        onRecapChange={setRecapMessage}
        status={sundayStatus}
        onSaveSettings={() => void saveSundaySettings()}
        onSaveAttendance={() => void saveAttendance()}
        onSendRecap={() => void sendRecap()}
      />

      <SessionsCard
        sessions={visibleSessions}
        form={sessionForm}
        onFormChange={(patch) => setSessionForm((f) => ({ ...f, ...patch }))}
        status={sessionStatus}
        onCreate={() => void createSession()}
        onCancel={(sessionId) =>
          void cancelCoachSession(sessionId).then(() =>
            setSessions((prev) =>
              prev.map((row) =>
                row.id === sessionId ? { ...row, cancelledAt: new Date().toISOString() } : row
              )
            )
          )
        }
      />

      <AvailabilityCard
        note={availNote}
        onNoteChange={setAvailNote}
        slots={slots}
        onToggleWeekday={(weekday) => {
          setSlots((prev) => {
            if (prev.some((s) => s.weekday === weekday)) {
              return prev.filter((s) => s.weekday !== weekday)
            }
            return [...prev, { weekday, startMinute: 9 * 60, endMinute: 17 * 60 }].sort(
              (a, b) => a.weekday - b.weekday
            )
          })
        }}
        status={availStatus}
        onSave={() => void saveAvailability()}
      />
    </div>
  )
}
