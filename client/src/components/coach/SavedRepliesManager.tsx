import { useEffect, useState } from 'react'
import {
  createSavedReply,
  deleteSavedReply,
  getSavedReplies,
  updateSavedReply,
  type SavedReply,
} from '../../api/coaches'
import { coachCardBorder, coachMuted } from './ui'

const field = `${coachCardBorder} w-full px-3 py-2 bg-ash/40 light:bg-ash-light/60 text-chalk light:text-chalk-light font-barlow text-sm outline-none`
const quietButton =
  'px-3 min-h-[44px] font-barlow-condensed font-bold text-xs tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light hover:bg-white/5 light:hover:bg-black/5 transition-colors disabled:opacity-50'

interface Draft {
  id: string | null
  title: string
  body: string
}

const EMPTY: Draft = { id: null, title: '', body: '' }

/** Add, edit and delete the quick replies the coach can drop into any message. */
export default function SavedRepliesManager({ embedded = false }: { embedded?: boolean }) {
  const [replies, setReplies] = useState<SavedReply[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getSavedReplies()
      .then((rows) => !cancelled && setReplies(rows))
      .catch(() => !cancelled && setError('Could not load your saved replies.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const save = async () => {
    if (!draft) return
    try {
      setBusy(true)
      setError('')
      if (draft.id) {
        const updated = await updateSavedReply(draft.id, { title: draft.title, body: draft.body })
        setReplies((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      } else {
        const created = await createSavedReply({ title: draft.title, body: draft.body })
        setReplies((prev) => [...prev, created])
      }
      setDraft(null)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save this reply')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (reply: SavedReply) => {
    if (!window.confirm(`Delete the saved reply "${reply.title}"?`)) return
    try {
      setBusy(true)
      setError('')
      await deleteSavedReply(reply.id)
      setReplies((prev) => prev.filter((r) => r.id !== reply.id))
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not delete this reply')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3">
      {!embedded ? (
        <div>
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Saved replies</h2>
          <p className={`m-0 mt-1 text-sm ${coachMuted}`}>
            Quick messages you can drop into any chat. Write {'{first_name}'} to put the member&apos;s first name in.
          </p>
        </div>
      ) : (
        <p className={`m-0 text-sm ${coachMuted}`}>
          Quick messages you can drop into any chat. Write {'{first_name}'} for the member&apos;s first name.
        </p>
      )}

      {loading ? (
        <p className={`m-0 text-sm ${coachMuted}`}>Loading…</p>
      ) : (
        <ul className={`m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 ${coachCardBorder}`}>
          {replies.length === 0 && (
            <li className={`px-3 py-3 text-sm ${coachMuted}`}>No saved replies yet.</li>
          )}
          {replies.map((reply) => (
            <li key={reply.id} className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-barlow font-semibold text-chalk light:text-chalk-light">{reply.title}</div>
                <p className={`m-0 text-sm ${coachMuted} whitespace-pre-wrap`}>{reply.body}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setDraft({ id: reply.id, title: reply.title, body: reply.body })}
                  className={quietButton}
                >
                  Edit
                </button>
                <button type="button" disabled={busy} onClick={() => remove(reply)} className={quietButton}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {draft ? (
        <div className={`space-y-2 p-3 ${coachCardBorder}`}>
          <input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            maxLength={60}
            placeholder="Short title, for example Well done"
            aria-label="Reply title"
            className={field}
          />
          <textarea
            value={draft.body}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            maxLength={1000}
            rows={4}
            placeholder="The message"
            aria-label="Reply text"
            className={field}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Save reply'}
            </button>
            <button type="button" onClick={() => setDraft(null)} disabled={busy} className={quietButton}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setDraft(EMPTY)} disabled={loading} className={quietButton}>
          Add a reply
        </button>
      )}
      {error && <p className="m-0 text-red-500 text-sm font-barlow">{error}</p>}
    </section>
  )
}
