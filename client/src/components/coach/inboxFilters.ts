import type { CoachConversationSummary, InboxSummary, MessageKind } from '../../api/coaches'

export type InboxTab = 'all' | 'waiting' | 'overdue' | 'unread'

export const INBOX_TABS: { id: InboxTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'unread', label: 'Unread' },
]

export function filterInbox(items: CoachConversationSummary[], tab: InboxTab, search = ''): CoachConversationSummary[] {
  const term = search.trim().toLowerCase()
  return items.filter((item) => {
    if (term && !item.participantName.toLowerCase().includes(term)) return false
    switch (tab) {
      case 'waiting':
        return !!item.waitingSince
      case 'overdue':
        return !!item.overdue
      case 'unread':
        return item.unreadCount > 0
      default:
        return true
    }
  })
}

/** Counts shown on the tabs. Falls back to counting the items when the server sent no summary. */
export function tabCounts(items: CoachConversationSummary[], summary?: InboxSummary): Record<InboxTab, number> {
  return {
    all: summary?.total ?? items.length,
    waiting: summary?.waiting ?? items.filter((i) => i.waitingSince).length,
    overdue: summary?.overdue ?? items.filter((i) => i.overdue).length,
    unread: summary?.unread ?? items.filter((i) => i.unreadCount > 0).length,
  }
}

/** "3h", "2 days" for how long a member has waited, measured from `now`. */
export function waitingFor(waitingSince: string, now: Date = new Date()): string {
  const hours = Math.max(0, Math.floor((now.getTime() - new Date(waitingSince).getTime()) / (60 * 60 * 1000)))
  if (hours < 1) return 'under an hour'
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'}`
}

/** What to call a message in a thread. Plain messages need no label. */
export function messageKindLabel(kind: MessageKind | undefined, mine: boolean): string | null {
  if (kind === 'welcome') return mine ? 'Automatic welcome' : 'Welcome'
  if (kind === 'pain_flag') return 'Pain flag notice'
  return null
}
