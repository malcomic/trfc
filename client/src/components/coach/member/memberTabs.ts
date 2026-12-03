export type MemberTab = 'summary' | 'training' | 'messages' | 'progress' | 'notes' | 'forms'

export const MEMBER_TABS: { tab: MemberTab; label: string }[] = [
  { tab: 'summary', label: 'Summary' },
  { tab: 'training', label: 'Training' },
  { tab: 'messages', label: 'Messages' },
  { tab: 'progress', label: 'Progress' },
  { tab: 'notes', label: 'Notes' },
  { tab: 'forms', label: 'Forms' },
]

const TAB_CODES = new Set<string>(MEMBER_TABS.map((t) => t.tab))

export interface MemberRoute {
  slug: string
  userId: string
}

/**
 * The member page lives at `/dashboard/coach/programs/:slug/participants/:userId` and, as a shorter
 * alias, `/dashboard/coach/members/:slug/:userId`. Anything else is a normal coach page.
 */
export function parseMemberRoute(pathname: string): MemberRoute | null {
  const long = pathname.match(/^\/dashboard\/coach\/programs\/([^/]+)\/participants\/([^/]+)\/?$/)
  if (long) return { slug: decodeURIComponent(long[1]), userId: decodeURIComponent(long[2]) }
  const short = pathname.match(/^\/dashboard\/coach\/members\/([^/]+)\/([^/]+)\/?$/)
  if (short) return { slug: decodeURIComponent(short[1]), userId: decodeURIComponent(short[2]) }
  return null
}

/** The open section, from `?tab=`. Old links ending in `#messages` still open Messages. */
export function resolveMemberTab(search: string, hash = ''): MemberTab {
  const requested = new URLSearchParams(search).get('tab')
  if (requested && TAB_CODES.has(requested)) return requested as MemberTab
  if (hash === '#messages') return 'messages'
  return 'summary'
}

export function memberTabHref(route: MemberRoute, tab: MemberTab): string {
  const base = `/dashboard/coach/members/${encodeURIComponent(route.slug)}/${encodeURIComponent(route.userId)}`
  return tab === 'summary' ? base : `${base}?tab=${tab}`
}
