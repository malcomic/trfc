import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  Home,
  Inbox,
  LayoutGrid,
  MessageSquare,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export interface CoachNavItem {
  path: string
  label: string
  icon: LucideIcon
  /** Short description for More hub destination rows. */
  subline?: string
}

export const coachMorePath = '/dashboard/coach/more'

export function isCoachNavActive(pathname: string, path: string) {
  if (path === '/dashboard/coach') return pathname === '/dashboard/coach' || pathname === '/dashboard/coach/'
  return pathname === path || pathname.startsWith(path + '/')
}

/** Bottom-tab / desktop primary destinations (Figma: Today, Tasks, Members, Programs). */
export const coachPrimaryNav: CoachNavItem[] = [
  { path: '/dashboard/coach', label: 'Today', icon: Home, subline: 'Your daily coaching overview' },
  { path: '/dashboard/coach/week', label: 'Tasks', icon: ClipboardCheck, subline: 'Check-ins and follow-ups' },
  { path: '/dashboard/coach/members', label: 'Members', icon: Users, subline: 'Your assigned members' },
  { path: '/dashboard/coach/programs', label: 'Programs', icon: BookOpen, subline: 'Explore and assign training' },
]

/** Secondary destinations shown under More (desktop rail + More hub). */
export const coachMoreNav: CoachNavItem[] = [
  { path: '/dashboard/coach/groups', label: 'Groups', icon: MessageSquare, subline: 'Group chats and community' },
  { path: '/dashboard/coach/schedule', label: 'Schedule', icon: Calendar, subline: 'Sunday check-in and sessions' },
  { path: '/dashboard/coach/inbox', label: 'Inbox', icon: Inbox, subline: 'Private member messages' },
  { path: '/dashboard/coach/pay', label: 'Commissions', icon: Wallet, subline: 'Earnings and payment status' },
  { path: '/dashboard/coach/profile', label: 'Settings', icon: Settings, subline: 'Profile, welcome message, replies' },
]

/** Figma Coach menu “COACHING” list order (primary + commissions, then app-only extras). */
export const coachMoreHubDestinations: CoachNavItem[] = [
  ...coachPrimaryNav,
  { path: '/dashboard/coach/pay', label: 'Commissions', icon: Wallet, subline: 'Earnings and payment status' },
  ...coachMoreNav.filter((i) => i.path !== '/dashboard/coach/pay' && i.path !== '/dashboard/coach/profile'),
]

/** Flat list for tests and any consumer that needs every destination path. */
export const coachNavItems: CoachNavItem[] = [...coachPrimaryNav, ...coachMoreNav]

/** True when pathname is the More hub or any secondary More destination. */
export function isCoachMoreActive(pathname: string): boolean {
  if (pathname === coachMorePath || pathname.startsWith(coachMorePath + '/')) return true
  return coachMoreNav.some((item) => isCoachNavActive(pathname, item.path))
}

/** Bottom-nav More tab item (not a real page path for active matching — use isCoachMoreActive). */
export const coachMoreTab: CoachNavItem = {
  path: coachMorePath,
  label: 'More',
  icon: LayoutGrid,
}
