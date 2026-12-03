import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader, PenSquare } from 'lucide-react'
import { getCoachInbox, type CoachConversationSummary, type InboxSummary } from '../../api/coaches'
import NewMessageDialog from '../../components/coach/NewMessageDialog'
import { INBOX_TABS, filterInbox, tabCounts, waitingFor, type InboxTab } from '../../components/coach/inboxFilters'

export default function CoachInbox() {
  const [items, setItems] = useState<CoachConversationSummary[]>([])
  const [summary, setSummary] = useState<InboxSummary | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<InboxTab>('all')
  const [search, setSearch] = useState('')
  const [composing, setComposing] = useState(false)

  const load = () =>
    getCoachInbox().then((data) => {
      setItems(data.items)
      setSummary(data.summary)
    })

  useEffect(() => {
    let cancelled = false
    getCoachInbox()
      .then((data) => {
        if (cancelled) return
        setItems(data.items)
        setSummary(data.summary)
      })
      .catch(() => !cancelled && setError('Could not load inbox.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const counts = useMemo(() => tabCounts(items, summary), [items, summary])
  const visible = useMemo(() => filterInbox(items, tab, search), [items, tab, search])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading inbox…
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="m-0 font-bebas text-4xl text-chalk light:text-chalk-light">Inbox</h1>
          <p className="m-0 mt-2 font-barlow text-fog light:text-fog-light">
            Messages with participants in your assigned programs. Aim to reply within 6 hours.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setComposing(true)}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink"
        >
          <PenSquare size={16} /> New message
        </button>
      </div>

      {error && <p className="m-0 text-red-500 font-barlow text-sm">{error}</p>}

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Inbox filter">
          {INBOX_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 min-h-[44px] font-barlow-condensed font-bold text-xs tracking-widest uppercase border ${
                tab === t.id
                  ? 'border-accent text-accent light:border-accent-light light:text-accent-light'
                  : 'border-white/15 light:border-black/15 text-fog light:text-fog-light'
              }`}
            >
              {t.label} ({counts[t.id]})
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name"
          aria-label="Search conversations"
          className="sm:ml-auto px-3 min-h-[44px] bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
        />
      </div>

      {visible.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">
          {items.length === 0 ? 'No conversations yet.' : 'Nothing matches this filter.'}
        </p>
      ) : (
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {visible.map((item) => (
            <li key={item.conversationId}>
              <Link
                to={`/dashboard/coach/programs/${item.programSlug}/participants/${item.participantId}#messages`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 no-underline hover:bg-white/5 light:hover:bg-black/5"
              >
                <div className="min-w-0">
                  <div className="font-barlow font-semibold text-chalk light:text-chalk-light">
                    {item.participantName}
                    {item.unreadCount > 0 && (
                      <span className="ml-2 text-accent light:text-accent-light text-xs font-barlow-condensed tracking-widest uppercase">
                        {item.unreadCount} new
                      </span>
                    )}
                    {item.overdue && (
                      <span className="ml-2 px-2 py-0.5 text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-red-500/20 text-red-300 light:text-red-700">
                        Overdue
                      </span>
                    )}
                  </div>
                  <div className="font-barlow text-sm text-fog light:text-fog-light truncate">
                    {item.programName} · {item.lastMessagePreview || 'No messages yet'}
                  </div>
                </div>
                <div className="font-barlow text-xs text-fog light:text-fog-light sm:text-right whitespace-nowrap">
                  {item.waitingSince && <div>Waiting {waitingFor(item.waitingSince)}</div>}
                  <div>{new Date(item.lastMessageAt).toLocaleString()}</div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {composing && (
        <NewMessageDialog
          onClose={() => setComposing(false)}
          onSent={() => {
            load().catch(() => undefined)
          }}
        />
      )}
    </div>
  )
}
