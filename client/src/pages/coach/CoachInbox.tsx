import { useEffect, useMemo, useState } from 'react'
import { Loader, PenSquare, Search } from 'lucide-react'
import { getCoachInbox, type CoachConversationSummary, type InboxSummary } from '../../api/coaches'
import NewMessageDialog from '../../components/coach/NewMessageDialog'
import { INBOX_TABS, filterInbox, tabCounts, waitingFor, type InboxTab } from '../../components/coach/inboxFilters'
import {
  CoachChip,
  CoachFilterTabs,
  CoachInboxRow,
  CoachIntroHeader,
  coachCardBorder,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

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

  const tabs = INBOX_TABS.map((t) => ({ id: t.id, label: `${t.label} (${counts[t.id]})` }))

  return (
    <div className={coachSectionGap}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CoachIntroHeader
          className="flex-1 min-w-[12rem]"
          eyebrow="Conversations that matter"
          title="Stay close to your people."
          subline="Messages with participants in your assigned programs. Aim to reply within 6 hours."
        />
        <button
          type="button"
          onClick={() => setComposing(true)}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink shrink-0"
        >
          <PenSquare size={16} /> New message
        </button>
      </div>

      {error && <p className="m-0 text-red-500 font-barlow text-sm">{error}</p>}

      <div className={`relative ${coachCardBorder} bg-ash/40 light:bg-ash-light/60`}>
        <Search
          size={18}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fog light:text-fog-light pointer-events-none"
          aria-hidden
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name"
          aria-label="Search conversations"
          className="w-full pl-11 pr-3 min-h-[44px] bg-transparent border-0 text-chalk light:text-chalk-light font-barlow text-sm outline-none"
        />
      </div>

      <CoachFilterTabs
        tabs={tabs}
        value={tab}
        onChange={(id) => setTab(id as InboxTab)}
        aria-label="Inbox filter"
      />

      {visible.length === 0 ? (
        <p className={`m-0 ${coachMuted}`}>
          {items.length === 0 ? 'No conversations yet.' : 'Nothing matches this filter.'}
        </p>
      ) : (
        <div className="space-y-2">
          {visible.map((item) => (
            <CoachInboxRow
              key={item.conversationId}
              to={`/dashboard/coach/programs/${item.programSlug}/participants/${item.participantId}#messages`}
              name={item.participantName}
              meta={`${item.programName} · ${item.lastMessagePreview || 'No messages yet'}`}
              waiting={item.waitingSince ? waitingFor(item.waitingSince) : undefined}
              when={new Date(item.lastMessageAt).toLocaleString()}
              chips={
                <>
                  {item.unreadCount > 0 && <CoachChip tone="phase">{item.unreadCount} new</CoachChip>}
                  {item.overdue && <CoachChip tone="urgent">Overdue</CoachChip>}
                </>
              }
            />
          ))}
        </div>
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
