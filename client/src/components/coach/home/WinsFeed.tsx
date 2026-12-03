import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSavedReplies, replyToCoachWin, type CoachWin, type SavedReply } from '../../../api/coaches'
import SavedReplyPicker from '../SavedReplyPicker'
import { fillFirstName, winDefaultReply, winSentence } from './homeLabels'

const textarea =
  'w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'
const primaryButton =
  'px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50'
const quietButton =
  'px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light disabled:opacity-50'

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
      // Someone replied from another tab: the win is gone, so drop it.
      if (err.response?.status === 409) onReplied(win.key)
      else setError(err.response?.data?.error || 'Could not send the message')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="p-3 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-barlow font-semibold text-chalk light:text-chalk-light">{winSentence(win)}</div>
          <div className="font-barlow text-xs text-fog light:text-fog-light">
            {win.programName} · {new Date(win.at).toLocaleDateString()} ·{' '}
            <Link
              to={`/dashboard/coach/programs/${win.programId}/participants/${win.participantId}`}
              className="text-fog light:text-fog-light underline"
            >
              Open member
            </Link>
          </div>
        </div>
        {!open && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => send(winDefaultReply(win))} className={primaryButton}>
              {busy ? 'Sending…' : 'Send congrats'}
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(true)} className={quietButton}>
              Write reply
            </button>
          </div>
        )}
      </div>
      {open && (
        <div className="space-y-2">
          <SavedReplyPicker replies={replies} disabled={busy} onPick={(text) => setBody(fillFirstName(text, win.participantName))} />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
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
    </li>
  )
}

/** Good news from the last two weeks. One tap sends a short message and clears the win. */
export default function WinsFeed({ wins, onReplied }: { wins: CoachWin[]; onReplied: (key: string) => void }) {
  const [replies, setReplies] = useState<SavedReply[]>([])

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
    <section className="space-y-3">
      <div>
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Wins ({wins.length})</h2>
        <p className="m-0 mt-1 font-barlow text-sm text-fog light:text-fog-light">
          A quick word from you goes a long way. Wins stay for two weeks or until you reply.
        </p>
      </div>
      {wins.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">No new wins to celebrate right now.</p>
      ) : (
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {wins.map((win) => (
            <WinRow key={win.key} win={win} replies={replies} onReplied={onReplied} />
          ))}
        </ul>
      )}
    </section>
  )
}
