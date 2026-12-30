import { FormEvent, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Loader } from 'lucide-react'
import { cardSurface } from '../../utils/themeClasses'
import MemberPageHeader from '../../components/member/MemberPageHeader'
import { useAuth } from '../../context/AuthContext'
import { getMyEventFeedbackForm, submitMyEventFeedback, type EventFeedbackForm } from '../../api/eventFeedback'

export default function MemberEventFeedback() {
  const { eventId } = useParams()
  const { user } = useAuth()
  const [form, setForm] = useState<EventFeedbackForm | null>(null)
  const [error, setError] = useState('')
  const [kind, setKind] = useState<'feedback' | 'testimonial'>('feedback')
  const [message, setMessage] = useState('')
  const [rating, setRating] = useState(5)
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!eventId) return
    getMyEventFeedbackForm(eventId)
      .then(setForm)
      .catch((err: { response?: { data?: { error?: string } } }) =>
        setError(err.response?.data?.error || 'Could not load this form')
      )
  }, [eventId])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!eventId) return
    setBusy(true)
    setError('')
    try {
      await submitMyEventFeedback(eventId, {
        kind,
        message,
        memberName: user?.name,
        rating: kind === 'testimonial' ? rating : undefined,
      })
      setSaved(kind === 'testimonial' ? 'Story sent for review. Thank you.' : 'Feedback saved. Thank you.')
      setForm((prev) => (prev ? { ...prev, replied: true, replyKind: kind } : prev))
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { error?: string } } })?.response?.data
      setError(data?.error || 'Could not save your reply')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <MemberPageHeader title="EVENT FEEDBACK" subtitle="Tell us how the event went." />
      {error && !form ? (
        <div className={`${cardSurface} p-6`}>
          <p className="text-sm text-fog light:text-fog-light">{error}</p>
        </div>
      ) : !form ? (
        <div className="flex justify-center py-10">
          <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
        </div>
      ) : (
        <div className={`${cardSurface} p-5 space-y-4`}>
          <h2 className="font-barlow font-semibold text-lg">{form.title}</h2>
          {form.replied || saved ? (
            <p className="text-sm text-fog light:text-fog-light">{saved || 'You already replied for this event.'}</p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-3">
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" checked={kind === 'feedback'} onChange={() => setKind('feedback')} />
                  Feedback
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" checked={kind === 'testimonial'} onChange={() => setKind('testimonial')} />
                  Testimonial story
                </label>
              </div>
              {kind === 'testimonial' && (
                <label className="block text-sm">
                  Rating
                  <select
                    className="mt-1 w-full bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <textarea
                className="w-full min-h-[140px] bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                minLength={8}
                required
                placeholder={kind === 'testimonial' ? 'Your story for the club' : 'What went well, and what to improve'}
              />
              {error && <p className="text-sm text-red-400">{error}</p>}
              <button
                type="submit"
                disabled={busy}
                className="bg-cta text-cta-ink px-4 py-2.5 min-h-[44px] font-barlow-condensed font-black text-xs tracking-widest uppercase clip-angled hover:bg-cta/90 disabled:opacity-50"
              >
                Send reply
              </button>
            </form>
          )}
        </div>
      )}
    </>
  )
}
