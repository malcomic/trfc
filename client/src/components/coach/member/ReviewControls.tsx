import { useEffect, useState } from 'react'
import { REVIEW_STATUS_LABELS, type ReviewStatus } from '../../../api/coaches'

const REVIEW_ACTIONS: ReviewStatus[] = ['reviewed', 'needs_clarification', 'flagged']

export function ReviewStatusChip({ status }: { status: ReviewStatus | null }) {
  if (!status) {
    return (
      <span className="inline-block px-2 py-0.5 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase bg-white/10 light:bg-black/10 text-fog light:text-fog-light">
        Unreviewed
      </span>
    )
  }
  const tone =
    status === 'flagged'
      ? 'bg-red-500/20 text-red-300 light:text-red-700'
      : status === 'needs_clarification'
        ? 'bg-amber-500/20 text-amber-200 light:text-amber-800'
        : 'bg-emerald-500/20 text-emerald-200 light:text-emerald-800'
  return (
    <span className={`inline-block px-2 py-0.5 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase ${tone}`}>
      {REVIEW_STATUS_LABELS[status]}
    </span>
  )
}

export default function ReviewControls({
  status,
  note,
  busy,
  onSave,
}: {
  status: ReviewStatus | null
  note: string | null
  busy: boolean
  onSave: (status: ReviewStatus, note: string) => Promise<void>
}) {
  const [draftNote, setDraftNote] = useState(note ?? '')
  const [error, setError] = useState('')

  useEffect(() => {
    setDraftNote(note ?? '')
  }, [note, status])

  const save = async (next: ReviewStatus) => {
    try {
      setError('')
      await onSave(next, draftNote)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save review')
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <ReviewStatusChip status={status} />
        {REVIEW_ACTIONS.map((action) => (
          <button
            key={action}
            type="button"
            disabled={busy}
            onClick={() => save(action)}
            className={`px-3 min-h-[36px] text-xs font-barlow-condensed font-bold tracking-widest uppercase border disabled:opacity-50 ${
              status === action
                ? 'border-accent text-accent light:border-accent-light light:text-accent-light'
                : 'border-white/15 light:border-black/15 text-fog light:text-fog-light'
            }`}
          >
            {REVIEW_STATUS_LABELS[action]}
          </button>
        ))}
      </div>
      <textarea
        value={draftNote}
        onChange={(e) => setDraftNote(e.target.value)}
        rows={2}
        placeholder="Optional note for this review"
        className="w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
      />
      {error && <p className="m-0 text-red-500 text-xs font-barlow">{error}</p>}
    </div>
  )
}
