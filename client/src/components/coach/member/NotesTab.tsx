import { FormEvent, useEffect, useState } from 'react'
import { Loader } from 'lucide-react'
import { addCoachNote, editCoachNote, getCoachNotes, removeCoachNote, type CoachNote } from '../../../api/coaches'

const NOTE_MAX_LENGTH = 2000

const inputClass =
  'w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'

/** Private notes. Only the coach who wrote a note can see it. The member never does. */
export default function NotesTab({ slug, userId }: { slug: string; userId: string }) {
  const [notes, setNotes] = useState<CoachNote[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')

  useEffect(() => {
    let cancelled = false
    setNotes(null)
    getCoachNotes(slug, userId)
      .then((rows) => !cancelled && setNotes(rows))
      .catch((err) => !cancelled && setLoadError(err.response?.data?.error || 'Could not load your notes.'))
    return () => {
      cancelled = true
    }
  }, [slug, userId])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) {
      setError('Write a note first.')
      return
    }
    try {
      setBusy(true)
      setError('')
      const note = await addCoachNote(slug, userId, draft)
      setNotes((prev) => [note, ...(prev ?? [])])
      setDraft('')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save the note')
    } finally {
      setBusy(false)
    }
  }

  const saveEdit = async (id: string) => {
    try {
      setBusy(true)
      setError('')
      const note = await editCoachNote(slug, userId, id, editDraft)
      setNotes((prev) => (prev ?? []).map((n) => (n.id === id ? note : n)))
      setEditingId(null)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save the note')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: string) => {
    if (!window.confirm('Delete this note?')) return
    try {
      setBusy(true)
      setError('')
      await removeCoachNote(slug, userId, id)
      setNotes((prev) => (prev ?? []).filter((n) => n.id !== id))
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not delete the note')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Notes</h2>
        <p className="m-0 mt-1 font-barlow text-sm text-fog light:text-fog-light">
          Private to you. The member and other coaches cannot see these. The member can ask for a copy of their data, and
          that includes notes about them, so write only what you would be happy for them to read.
        </p>
      </div>

      <form onSubmit={add} className="space-y-3">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          aria-label="New note"
          placeholder="Write a note about this member"
          className={inputClass}
        />
        <div className="flex items-center justify-between gap-3">
          <button
            type="submit"
            disabled={busy}
            className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
          >
            Save note
          </button>
          <span className="font-barlow text-xs text-fog light:text-fog-light">
            {draft.length}/{NOTE_MAX_LENGTH}
          </span>
        </div>
      </form>
      {error && <p className="m-0 text-red-500 text-sm font-barlow">{error}</p>}

      {loadError ? (
        <p className="m-0 text-red-500 font-barlow">{loadError}</p>
      ) : notes === null ? (
        <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
          <Loader className="animate-spin" size={16} /> Loading notes…
        </div>
      ) : notes.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">No notes yet.</p>
      ) : (
        <ul className="m-0 p-0 list-none space-y-3">
          {notes.map((n) => (
            <li key={n.id} className="p-4 border border-white/10 light:border-black/10">
              <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
                {new Date(n.createdAt).toLocaleString()}
                {n.updatedAt !== n.createdAt && ' · edited'}
              </div>
              {editingId === n.id ? (
                <div className="mt-2 space-y-2">
                  <textarea
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    rows={3}
                    maxLength={NOTE_MAX_LENGTH}
                    aria-label="Edit note"
                    className={inputClass}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => saveEdit(n.id)}
                      className="px-3 min-h-[36px] text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 min-h-[36px] text-xs font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="m-0 mt-2 font-barlow text-chalk light:text-chalk-light whitespace-pre-wrap">{n.body}</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(n.id)
                        setEditDraft(n.body)
                      }}
                      className="px-3 min-h-[36px] text-xs font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => remove(n.id)}
                      className="px-3 min-h-[36px] text-xs font-barlow-condensed font-bold tracking-widest uppercase border border-red-400/40 text-red-300 light:text-red-700 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
