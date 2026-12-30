import { useEffect, useState } from 'react'
import { Loader } from 'lucide-react'
import { cardSurface } from '../../utils/themeClasses'
import { getMyCaptainIssues, solveMyCaptainIssue, type MemberIssue } from '../../api/issues'
import { formatDate } from '../../utils/captainDisplay'

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function remainingLabel(createdAt: string) {
  const left = SEVEN_DAYS_MS - (Date.now() - new Date(createdAt).getTime())
  if (left <= 0) return 'Past 7 days'
  const hours = Math.floor(left / (60 * 60 * 1000))
  const days = Math.floor(hours / 24)
  if (days >= 1) return `${days} day${days === 1 ? '' : 's'} left`
  return `${Math.max(1, hours)} hour${hours === 1 ? '' : 's'} left`
}

export default function CaptainIssuesPanel() {
  const [items, setItems] = useState<MemberIssue[] | null>(null)
  const [message, setMessage] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const reload = () => {
    getMyCaptainIssues()
      .then(setItems)
      .catch(() => setItems([]))
  }

  useEffect(() => {
    reload()
  }, [])

  const solve = async (id: string) => {
    setBusyId(id)
    setMessage('')
    try {
      const result = await solveMyCaptainIssue(id)
      setMessage(result.awarded ? `Issue solved. +${result.points} points.` : 'Issue solved.')
      reload()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { error?: string } } })?.response?.data
      setMessage(data?.error || 'Could not solve this issue')
    } finally {
      setBusyId(null)
    }
  }

  if (items === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-fog light:text-fog-light">
        Member issues assigned to you. Solving an issue within 7 days of submit pays action points.
      </p>
      {message && <p className="text-sm text-fog light:text-fog-light">{message}</p>}
      {items.length === 0 ? (
        <p className="text-sm text-fog light:text-fog-light">No member feedback or issues yet.</p>
      ) : (
        items.map((item) => (
          <div key={item.id} className={`${cardSurface} p-4 space-y-2`}>
            <p className="text-xs uppercase tracking-widest text-fog light:text-fog-light">
              {item.kind} · {item.status} · {formatDate(item.created_at)}
              {item.kind === 'issue' && item.status === 'open' ? ` · ${remainingLabel(item.created_at)}` : ''}
            </p>
            <p className="text-sm font-medium">{item.member_name || 'Member'}</p>
            <p className="text-sm whitespace-pre-wrap">{item.message}</p>
            {item.kind === 'issue' && item.status === 'open' && (
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => solve(item.id)}
                className="bg-cta text-cta-ink px-4 py-2.5 min-h-[44px] font-barlow-condensed font-black text-xs tracking-widest uppercase clip-angled hover:bg-cta/90 disabled:opacity-50"
              >
                Mark solved
              </button>
            )}
          </div>
        ))
      )}
    </div>
  )
}
