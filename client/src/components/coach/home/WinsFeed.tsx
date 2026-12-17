import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSavedReplies, replyToCoachWin, type CoachWin, type SavedReply } from '../../../api/coaches'
import SavedReplyPicker from '../SavedReplyPicker'
import { CoachCard } from '../ui'
import { fillFirstName, winDefaultReply, winSentence } from './homeLabels'

const textarea =
  'w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'
const primaryButton =
  'px-3 min-h-[40px] font-barlow-condensed font-bold text-xs tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50'
const quietButton =
  'px-3 min-h-[40px] font-barlow-condensed font-bold text-xs tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light disabled:opacity-50'

function WinRow({ win, replies, onReplied }: { win: CoachWin; replies: SavedReply[]; onReplied: (key: string) => void }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const send = async (text: string) => {
    if (!text.trim()) {
      setError('Write a message before sending.')
      return
    }
    try {
      setBusy(true)
      setError('')
      await replyToCoachWin(win, fillFirstName(text, win.participantName))
      onReplied(win.key)
    } catch (err: any) {
      if (err.response?.status === 409) onReplied(win.key)
      else setError(err.response?.data?.error || 'Could not send the message')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="py-2.5 border-t border-white/8 light:border-black/8 first:border-t-0 space-y-2">
      <div className="font-barlow text-sm text-chalk light:text-chalk-light leading-snug">
        {winSentence(win)}
      </div>
      <div className="font-barlow text-xs text-fog light:text-fog-light">
        {win.programName} · {new Date(win.at).toLocaleDateString()} ·{' '}
        <Link
          to={`/dashboard/coach/programs/${win.programId}/participants/${win.participantId}`}
          className="underline"
        >
          Open
        </Link>
      </div>
      {!open ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => send(winDefaultReply(win))} className={primaryButton}>
            {busy ? 'Sending…' : 'Send congrats'}
          </button>
          <button type="button" disabled={busy} onClick={() => setOpen(true)} className={quietButton}>
            Write reply
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <SavedReplyPicker
            replies={replies}
            disabled={busy}
            onPick={(text) => setBody(fillFirstName(text, win.participantName))}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            placeholder={`Write to ${win.participantName.split(' ')[0]}`}
            aria-label={`Reply to ${win.participantName}`}
            className={textarea}
          />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => send(body)} className={primaryButton}>
              {busy ? 'Sending…' : 'Send'}
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className={quietButton}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p className="m-0 text-red-500 text-sm font-barlow">{error}</p>}
    </div>
  )
}

/** Compact wins card for the Home side column. */
export default function WinsFeed({
  wins,
  onReplied,
  compact = false,
}: {
  wins: CoachWin[]
  onReplied: (key: string) => void
  compact?: boolean
}) {
  const [replies, setReplies] = useState<SavedReply[]>([])
  const shown = compact ? wins.slice(0, 5) : wins

  useEffect(() => {
    if (wins.length === 0) return
    let cancelled = false
    getSavedReplies()
      .then((rows) => !cancelled && setReplies(rows))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [wins.length === 0])

  return (
    <CoachCard title={`Member wins${wins.length ? ` (${wins.length})` : ''}`}>
      {shown.length === 0 ? (
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">No new wins to celebrate right now.</p>
      ) : (
        <div>
          {shown.map((win) => (
            <WinRow key={win.key} win={win} replies={replies} onReplied={onReplied} />
          ))}
          {compact && wins.length > shown.length && (
            <p className="m-0 pt-2 font-barlow text-xs text-fog light:text-fog-light">
              and {wins.length - shown.length} more
            </p>
          )}
        </div>
      )}
    </CoachCard>
  )
}
