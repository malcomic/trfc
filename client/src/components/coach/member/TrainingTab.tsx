import { FormEvent, useState } from 'react'
import { postCoachFeedback, upsertCoachReview, type CoachParticipantDetail, type ReviewStatus } from '../../../api/coaches'
import ReviewControls from './ReviewControls'

/** What the member has trained and checked in, with the coach's reviews and feedback. Read only for the training itself. */
export default function TrainingTab({
  data,
  slug,
  userId,
  reload,
}: {
  data: CoachParticipantDetail
  slug: string
  userId: string
  reload: () => Promise<unknown>
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [feedbackBody, setFeedbackBody] = useState('')
  const [feedbackError, setFeedbackError] = useState('')
  const [feedbackBusy, setFeedbackBusy] = useState(false)

  const saveReview = async (
    key: string,
    payload: { activityType: 'session' | 'checkin'; week: number; day?: number | null; status: ReviewStatus; note?: string }
  ) => {
    setBusyKey(key)
    try {
      await upsertCoachReview(slug, userId, payload)
      await reload()
    } finally {
      setBusyKey(null)
    }
  }

  const submitFeedback = async (e: FormEvent) => {
    e.preventDefault()
    if (!feedbackBody.trim()) {
      setFeedbackError('Write a short note before sending.')
      return
    }
    try {
      setFeedbackBusy(true)
      setFeedbackError('')
      await postCoachFeedback(slug, userId, { body: feedbackBody })
      setFeedbackBody('')
      await reload()
    } catch (err: any) {
      setFeedbackError(err.response?.data?.error || 'Could not send feedback')
    } finally {
      setFeedbackBusy(false)
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Completed activities</h2>
        {data.completedActivities.length === 0 ? (
          <p className="m-0 font-barlow text-fog light:text-fog-light">None yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none space-y-3 font-barlow text-sm">
            {data.completedActivities.map((a) => {
              const key = `session:${a.week}:${a.day}`
              return (
                <li key={key} className="px-3 py-3 border border-white/10 light:border-black/10">
                  <div className="text-chalk light:text-chalk-light font-semibold">
                    Week {a.week}, day {a.day}
                    {a.rounds_done > 0 ? ` · ${a.rounds_done} rounds` : ''}
                  </div>
                  <ReviewControls
                    status={a.reviewStatus}
                    note={a.reviewNote}
                    busy={busyKey === key}
                    onSave={(status, note) => saveReview(key, { activityType: 'session', week: a.week, day: a.day, status, note })}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {data.missedActivities.length > 0 && (
        <section className="space-y-2">
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Missed earlier</h2>
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
            {data.missedActivities.map((m) => `Week ${m.week}, day ${m.day}`).join(' · ')}
          </p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Check-ins</h2>
        {data.checkins.length === 0 ? (
          <p className="m-0 font-barlow text-fog light:text-fog-light">No check-ins submitted yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none space-y-3">
            {data.checkins.map((c) => {
              const key = `checkin:${c.week}`
              return (
                <li key={key} className="p-4 border border-white/10 light:border-black/10">
                  <div className="font-barlow font-semibold text-chalk light:text-chalk-light">
                    Week {c.week} · {new Date(c.submittedAt).toLocaleString()}
                  </div>
                  <dl className="mt-2 space-y-1 font-barlow text-sm text-fog light:text-fog-light">
                    {Object.entries(c.answers || {}).map(([k, value]) => (
                      <div key={k}>
                        <dt className="inline font-semibold capitalize">{k}: </dt>
                        <dd className="inline m-0">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <ReviewControls
                    status={c.reviewStatus}
                    note={c.reviewNote}
                    busy={busyKey === key}
                    onSave={(status, note) => saveReview(key, { activityType: 'checkin', week: c.week, status, note })}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Coaching feedback</h2>
        <form onSubmit={submitFeedback} className="space-y-3">
          <textarea
            value={feedbackBody}
            onChange={(e) => setFeedbackBody(e.target.value)}
            rows={4}
            placeholder="Encouragement, tips, or next-step guidance for this participant"
            className="w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
          />
          {feedbackError && <p className="m-0 text-red-500 text-sm font-barlow">{feedbackError}</p>}
          <button
            type="submit"
            disabled={feedbackBusy}
            className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
          >
            {feedbackBusy ? 'Sending…' : 'Send feedback'}
          </button>
        </form>

        {data.feedback.length === 0 ? (
          <p className="m-0 font-barlow text-fog light:text-fog-light">No feedback yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none space-y-3">
            {data.feedback.map((f) => (
              <li key={f.id} className="p-4 border border-white/10 light:border-black/10">
                <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
                  {new Date(f.createdAt).toLocaleString()}
                </div>
                <p className="m-0 mt-2 font-barlow text-chalk light:text-chalk-light whitespace-pre-wrap">{f.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
