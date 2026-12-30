import { useEffect, useState } from 'react'
import CaptainsSectionTabs from '../../components/admin/CaptainsSectionTabs'
import {
  confirmEventCaptainAttendance,
  confirmMeetingAttendance,
  createCaptainMeeting,
  decideCaptainReport,
  decideSocialPost,
  enterWhatsappSize,
  listCaptainMeetings,
  listCaptainReports,
  listDutyCaptains,
  listDutyEvents,
  listPendingSocialPosts,
  recordCaptainRuleBreak,
} from '../../api/admin/captainPoints'

export default function AdminCaptainDuties() {
  const [captains, setCaptains] = useState<Array<{ id: string; name: string; zone_name: string }>>([])
  const [events, setEvents] = useState<
    Array<{ id: string; title: string; event_date: string; points_kind: string | null }>
  >([])
  const [meetings, setMeetings] = useState<Array<{ id: string; title: string; meeting_at: string }>>([])
  const [message, setMessage] = useState('')

  const [eventId, setEventId] = useState('')
  const [eventCaptainId, setEventCaptainId] = useState('')
  const [eventStatus, setEventStatus] = useState<'present' | 'absent' | 'excused'>('present')
  const [eventRole, setEventRole] = useState<'attendee' | 'lead' | 'host'>('attendee')
  const [eventWaived, setEventWaived] = useState(false)
  const [eventNote, setEventNote] = useState('')

  const [meetingAt, setMeetingAt] = useState('')
  const [meetingTitle, setMeetingTitle] = useState('Bi-weekly meeting')
  const [meetingId, setMeetingId] = useState('')
  const [meetingCaptainId, setMeetingCaptainId] = useState('')
  const [meetingStatus, setMeetingStatus] = useState<'present' | 'absent' | 'excused'>('present')
  const [meetingWaived, setMeetingWaived] = useState(false)

  const [reportCaptainId, setReportCaptainId] = useState('')
  const [periodKey, setPeriodKey] = useState('')
  const [reportStatus, setReportStatus] = useState<'on_time' | 'late' | 'missing'>('on_time')
  const [reportRows, setReportRows] = useState<
    Array<{
      captain_id: string
      captain_name: string
      zone_name: string
      status: string | null
      body: string | null
      submitted_at: string | null
    }>
  >([])
  const [socialPosts, setSocialPosts] = useState<
    Array<{
      id: string
      captain_name: string
      url: string
      note: string | null
      event_title: string | null
    }>
  >([])
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({})

  const [waCaptainId, setWaCaptainId] = useState('')
  const [waMonth, setWaMonth] = useState('')
  const [waHeadcount, setWaHeadcount] = useState('0')

  const [breakCaptainId, setBreakCaptainId] = useState('')
  const [breakSeverity, setBreakSeverity] = useState<'rule' | 'serious'>('rule')
  const [breakReason, setBreakReason] = useState('')

  const reload = () => {
    listDutyCaptains().then(setCaptains).catch(() => setCaptains([]))
    listDutyEvents().then(setEvents).catch(() => setEvents([]))
    listCaptainMeetings().then(setMeetings).catch(() => setMeetings([]))
    listPendingSocialPosts().then(setSocialPosts).catch(() => setSocialPosts([]))
  }

  const loadReports = (period?: string) => {
    listCaptainReports(period)
      .then((data) => {
        setPeriodKey(data.periodKey)
        setReportRows(data.reports)
      })
      .catch(() => setReportRows([]))
  }

  useEffect(() => {
    reload()
    loadReports()
  }, [])

  const captainOptions = (
    <>
      <option value="">Select captain</option>
      {captains.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name} ({c.zone_name})
        </option>
      ))}
    </>
  )

  return (
    <div className="space-y-8 p-6 max-w-5xl">
      <CaptainsSectionTabs />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Captain duties</h1>
        <p className="text-sm text-gray-500 mt-1">
          Head Coach confirmations: presence, meetings, reports, WhatsApp sizes, and rule breaks.
        </p>
        {message && <p className="mt-2 text-sm text-emerald-600">{message}</p>}
      </div>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Confirm event attendance</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
          >
            <option value="">Select event</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title} · {String(e.event_date).slice(0, 10)}
              </option>
            ))}
          </select>
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={eventCaptainId}
            onChange={(e) => setEventCaptainId(e.target.value)}
          >
            {captainOptions}
          </select>
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={eventStatus}
            onChange={(e) => setEventStatus(e.target.value as typeof eventStatus)}
          >
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="excused">Excused</option>
          </select>
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={eventRole}
            onChange={(e) => setEventRole(e.target.value as typeof eventRole)}
          >
            <option value="attendee">Attendee</option>
            <option value="lead">Lead</option>
            <option value="host">Host</option>
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={eventWaived} onChange={(e) => setEventWaived(e.target.checked)} />
            24h waiver (no miss penalty)
          </label>
          <input
            className="rounded border px-3 py-2 dark:bg-gray-900"
            placeholder="Note"
            value={eventNote}
            onChange={(e) => setEventNote(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
          onClick={async () => {
            if (!eventId || !eventCaptainId) return setMessage('Pick event and captain')
            try {
              await confirmEventCaptainAttendance(eventId, {
                captainId: eventCaptainId,
                status: eventStatus,
                role: eventRole,
                waived: eventWaived,
                note: eventNote || undefined,
              })
              setMessage('Event attendance saved')
            } catch {
              setMessage('Could not save event attendance')
            }
          }}
        >
          Save event attendance
        </button>
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Meetings</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="datetime-local"
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={meetingAt}
            onChange={(e) => setMeetingAt(e.target.value)}
          />
          <input
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={meetingTitle}
            onChange={(e) => setMeetingTitle(e.target.value)}
            placeholder="Title"
          />
          <button
            type="button"
            className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
            onClick={async () => {
              if (!meetingAt) return setMessage('Meeting time required')
              try {
                await createCaptainMeeting({
                  title: meetingTitle,
                  meetingAt: new Date(meetingAt).toISOString(),
                })
                setMessage('Meeting created')
                reload()
              } catch {
                setMessage('Could not create meeting')
              }
            }}
          >
            Create meeting
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={meetingId}
            onChange={(e) => setMeetingId(e.target.value)}
          >
            <option value="">Select meeting</option>
            {meetings.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} · {new Date(m.meeting_at).toLocaleString()}
              </option>
            ))}
          </select>
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={meetingCaptainId}
            onChange={(e) => setMeetingCaptainId(e.target.value)}
          >
            {captainOptions}
          </select>
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={meetingStatus}
            onChange={(e) => setMeetingStatus(e.target.value as typeof meetingStatus)}
          >
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="excused">Excused</option>
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={meetingWaived}
              onChange={(e) => setMeetingWaived(e.target.checked)}
            />
            Waiver
          </label>
        </div>
        <button
          type="button"
          className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
          onClick={async () => {
            if (!meetingId || !meetingCaptainId) return setMessage('Pick meeting and captain')
            try {
              await confirmMeetingAttendance(meetingId, {
                captainId: meetingCaptainId,
                status: meetingStatus,
                waived: meetingWaived,
              })
              setMessage('Meeting attendance saved')
            } catch {
              setMessage('Could not save meeting attendance')
            }
          }}
        >
          Save meeting attendance
        </button>
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Reports</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            className="rounded border px-3 py-2 dark:bg-gray-900"
            placeholder="Period key (e.g. 2026-12-A)"
            value={periodKey}
            onChange={(e) => setPeriodKey(e.target.value)}
          />
          <button
            type="button"
            className="rounded border px-4 py-2 text-sm"
            onClick={() => loadReports(periodKey)}
          >
            Load period
          </button>
        </div>
        <div className="space-y-3">
          {reportRows.map((row) => (
            <div key={row.captain_id} className="rounded border border-gray-200 dark:border-gray-700 p-3 space-y-2">
              <p className="text-sm font-medium">
                {row.captain_name} · {row.zone_name} · {row.status || 'not submitted'}
              </p>
              <p className="text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-300">
                {row.body || 'No report text yet.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {(['on_time', 'late', 'missing'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className="rounded bg-gray-900 text-white px-3 py-1.5 text-xs"
                    onClick={async () => {
                      try {
                        await decideCaptainReport({ captainId: row.captain_id, periodKey, status })
                        setMessage(`Marked ${row.captain_name} ${status.replace('_', ' ')}`)
                        loadReports(periodKey)
                      } catch {
                        setMessage('Could not decide report')
                      }
                    }}
                  >
                    {status === 'on_time' ? 'On time' : status === 'late' ? 'Late' : 'Missing'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={reportCaptainId}
            onChange={(e) => setReportCaptainId(e.target.value)}
          >
            {captainOptions}
          </select>
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={reportStatus}
            onChange={(e) => setReportStatus(e.target.value as typeof reportStatus)}
          >
            <option value="on_time">On time</option>
            <option value="late">Late</option>
            <option value="missing">Missing</option>
          </select>
        </div>
        <button
          type="button"
          className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
          onClick={async () => {
            if (!reportCaptainId || !periodKey) return setMessage('Captain and period required')
            try {
              await decideCaptainReport({
                captainId: reportCaptainId,
                periodKey,
                status: reportStatus,
              })
              setMessage('Report decided')
              loadReports(periodKey)
            } catch {
              setMessage('Could not decide report')
            }
          }}
        >
          Save report decision
        </button>
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Social posts</h2>
        {socialPosts.length === 0 ? (
          <p className="text-sm text-gray-500">No social posts waiting for review.</p>
        ) : (
          socialPosts.map((post) => (
            <div key={post.id} className="rounded border border-gray-200 dark:border-gray-700 p-3 space-y-2">
              <p className="text-sm font-medium">
                {post.captain_name}
                {post.event_title ? ` · ${post.event_title}` : ''}
              </p>
              <a href={post.url} className="text-sm underline break-all" target="_blank" rel="noreferrer">
                {post.url}
              </a>
              {post.note && <p className="text-sm text-gray-600 dark:text-gray-300">{post.note}</p>}
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  className="rounded bg-gray-900 text-white px-3 py-1.5 text-xs"
                  onClick={async () => {
                    try {
                      await decideSocialPost(post.id, { status: 'approved' })
                      setMessage('Social post approved')
                      reload()
                    } catch {
                      setMessage('Could not approve the social post')
                    }
                  }}
                >
                  Approve
                </button>
                <input
                  className="rounded border px-3 py-1.5 text-sm dark:bg-gray-900"
                  placeholder="Reject reason"
                  value={rejectReasons[post.id] || ''}
                  onChange={(e) => setRejectReasons((prev) => ({ ...prev, [post.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="rounded border px-3 py-1.5 text-xs"
                  onClick={async () => {
                    try {
                      await decideSocialPost(post.id, { status: 'rejected', reason: rejectReasons[post.id] })
                      setMessage('Social post rejected')
                      reload()
                    } catch {
                      setMessage('Could not reject the social post')
                    }
                  }}
                >
                  Reject
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">WhatsApp group sizes</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={waCaptainId}
            onChange={(e) => setWaCaptainId(e.target.value)}
          >
            {captainOptions}
          </select>
          <input
            type="month"
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={waMonth}
            onChange={(e) => setWaMonth(e.target.value)}
          />
          <input
            type="number"
            className="rounded border px-3 py-2 dark:bg-gray-900"
            placeholder="Headcount"
            value={waHeadcount}
            onChange={(e) => setWaHeadcount(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
          onClick={async () => {
            if (!waCaptainId || !waMonth) return setMessage('Captain and month required')
            try {
              const result = await enterWhatsappSize({
                captainId: waCaptainId,
                month: waMonth,
                headcount: Number(waHeadcount),
              })
              setMessage(
                result.awarded
                  ? `Saved — awarded share goal (${result.share.toFixed(1)}% ≥ ${result.goal}%)`
                  : `Saved — share ${result.share.toFixed(1)}% (goal ${result.goal}%)${result.already ? ' · already awarded' : ''}`
              )
            } catch {
              setMessage('Could not save WhatsApp size')
            }
          }}
        >
          Save WhatsApp size
        </button>
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Rule breaks</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={breakCaptainId}
            onChange={(e) => setBreakCaptainId(e.target.value)}
          >
            {captainOptions}
          </select>
          <select
            className="rounded border px-3 py-2 dark:bg-gray-900"
            value={breakSeverity}
            onChange={(e) => setBreakSeverity(e.target.value as typeof breakSeverity)}
          >
            <option value="rule">Rule break</option>
            <option value="serious">Serious breach</option>
          </select>
          <input
            className="rounded border px-3 py-2 dark:bg-gray-900 sm:col-span-2"
            placeholder="Reason (shown to captain)"
            value={breakReason}
            onChange={(e) => setBreakReason(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
          onClick={async () => {
            if (!breakCaptainId || breakReason.trim().length < 3) {
              return setMessage('Captain and reason required')
            }
            try {
              await recordCaptainRuleBreak({
                captainId: breakCaptainId,
                severity: breakSeverity,
                reason: breakReason,
              })
              setMessage('Rule break recorded')
              setBreakReason('')
            } catch {
              setMessage('Could not record rule break')
            }
          }}
        >
          Record rule break
        </button>
      </section>
    </div>
  )
}
