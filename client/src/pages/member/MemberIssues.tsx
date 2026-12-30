import { FormEvent, useEffect, useState } from 'react'
import { Loader } from 'lucide-react'
import { cardSurface } from '../../utils/themeClasses'
import MemberPageHeader from '../../components/member/MemberPageHeader'
import { getMyIssues, submitMyIssue, type MemberIssue, type MemberIssueKind } from '../../api/issues'

function formatWhen(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export default function MemberIssues() {
  const [items, setItems] = useState<MemberIssue[] | null>(null)
  const [kind, setKind] = useState<MemberIssueKind>('feedback')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = () => {
    getMyIssues()
      .then(setItems)
      .catch(() => setItems([]))
  }

  useEffect(() => {
    reload()
  }, [])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setSaved('')
    try {
      await submitMyIssue({ kind, message })
      setMessage('')
      setSaved(
        kind === 'issue'
          ? 'Issue sent. Head Coach can see it, and your captain can too if you have one.'
          : 'Feedback sent. Thank you.'
      )
      reload()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { error?: string } } })?.response?.data
      setError(data?.error || 'Could not send your message')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <MemberPageHeader
        title="FEEDBACK"
        subtitle="Send feedback or an issue whenever you need. Issues can be marked solved."
      />
      <div className={`${cardSurface} p-5 space-y-4`}>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" checked={kind === 'feedback'} onChange={() => setKind('feedback')} />
              Feedback
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" checked={kind === 'issue'} onChange={() => setKind('issue')} />
              Issue
            </label>
          </div>
          <textarea
            className="w-full min-h-[140px] bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            minLength={10}
            maxLength={2000}
            required
            placeholder={kind === 'issue' ? 'Describe the issue' : 'Share feedback with your captain and Head Coach'}
          />
          {error && <p className="text-sm text-red-400">{error}</p>}
          {saved && <p className="text-sm text-fog light:text-fog-light">{saved}</p>}
          <button
            type="submit"
            disabled={busy}
            className="bg-cta text-cta-ink px-4 py-2.5 min-h-[44px] font-barlow-condensed font-black text-xs tracking-widest uppercase clip-angled hover:bg-cta/90 disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>

      <div className="mt-6 space-y-3">
        <h2 className="font-barlow font-semibold text-lg">Your messages</h2>
        {items === null ? (
          <div className="flex justify-center py-8">
            <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-fog light:text-fog-light">You have not sent feedback or an issue yet.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className={`${cardSurface} p-4 space-y-1`}>
              <p className="text-xs uppercase tracking-widest text-fog light:text-fog-light">
                {item.kind} · {item.kind === 'feedback' ? 'sent' : item.status} · {formatWhen(item.created_at)}
              </p>
              <p className="text-sm whitespace-pre-wrap">{item.message}</p>
              {item.captain_name && (
                <p className="text-sm text-fog light:text-fog-light">Captain {item.captain_name}</p>
              )}
            </div>
          ))
        )}
      </div>
    </>
  )
}
