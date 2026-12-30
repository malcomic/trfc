import { useCallback, useEffect, useState } from 'react'
import { Loader, X } from 'lucide-react'
import { getEventFeedback, sendEventFeedback, type EventFeedbackSummary } from '../../api/admin/events'

export default function EventFeedbackPanel({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const [view, setView] = useState<EventFeedbackSummary | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    getEventFeedback(eventId)
      .then(setView)
      .catch((err: { response?: { data?: { error?: string } } }) =>
        setError(err.response?.data?.error || 'Failed to load event feedback')
      )
  }, [eventId])

  useEffect(load, [load])

  const send = async () => {
    setBusy(true)
    setError('')
    try {
      await sendEventFeedback(eventId)
      load()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { error?: string } } })?.response?.data
      setError(data?.error || 'Could not send the feedback email')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-gray-900 p-5 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Event feedback email</h2>
            <p className="text-sm text-gray-500">{view?.event.title || 'Loading…'}</p>
          </div>
          <button type="button" onClick={onClose} className="p-2" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!view ? (
          <div className="flex justify-center py-8">
            <Loader className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <>
            {view.send ? (
              <p className="text-sm text-gray-700 dark:text-gray-300">
                Sent {new Date(view.send.sent_at).toLocaleString()} · scanned {view.send.scanned_count} · emailed{' '}
                {view.send.emailed_count} · replies {view.replyCount}
              </p>
            ) : (
              <p className="text-sm text-gray-700 dark:text-gray-300">
                Send a login link to scanned members who have an email. One send per event.
              </p>
            )}
            {!view.send && (
              <button
                type="button"
                onClick={send}
                disabled={busy}
                className="rounded bg-gray-900 text-white px-4 py-2 text-sm disabled:opacity-50"
              >
                Send feedback email
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
