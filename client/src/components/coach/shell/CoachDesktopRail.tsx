import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, LogOut, type LucideIcon } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { Logo } from '../../Logo'
import { ThemeToggle } from '../../ThemeToggle'
import {
  coachMoreNav,
  coachPrimaryNav,
  isCoachNavActive,
} from '../coachNav'
import MemberMenu from '../member/MemberMenu'
import { parseMemberRoute, resolveMemberTab } from '../member/memberTabs'

const linkBase =
  'flex items-center gap-3 px-4 py-3 min-h-[44px] font-barlow-condensed font-bold text-sm tracking-widest uppercase no-underline transition-colors'
const linkIdle =
  'text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light hover:bg-white/5 light:hover:bg-black/5'
const linkActive = 'bg-cta text-cta-ink'

function NavBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="min-w-[1.15rem] px-1.5 py-0.5 text-center text-[10px] font-barlow font-bold rounded-full bg-accent text-ink light:bg-accent-light light:text-chalk leading-none">
      {count > 99 ? '99+' : count}
    </span>
  )
}

function RailLink({
  path,
  label,
  icon: Icon,
  badgeCount = 0,
  onNavigate,
}: {
  path: string
  label: string
  icon: LucideIcon
  badgeCount?: number
  onNavigate: () => void
}) {
  const { pathname } = useLocation()
  const active = isCoachNavActive(pathname, path)
  return (
    <Link
      to={path}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`${linkBase} ${active ? linkActive : linkIdle}`}
    >
      <Icon size={18} />
      <span className="flex-1">{label}</span>
      <NavBadge count={badgeCount} />
    </Link>
  )
}

type Props = {
  onNavigate: () => void
  onLogout: () => void
  inboxUnread: number
  groupsUnread: number
}

export default function CoachDesktopRail({
  onNavigate,
  onLogout,
  inboxUnread,
  groupsUnread,
}: Props) {
  const { pathname, search, hash } = useLocation()
  const { user } = useAuth()
  const memberRoute = parseMemberRoute(pathname)

  return (
    <>
      <div className="p-5 border-b border-white/5 light:border-black/8 space-y-3">
        <div className="flex items-center gap-2">
          <Logo size="sm" linkToHome onClick={onNavigate} />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bebas text-xl text-chalk light:text-chalk-light leading-none">TRFC</span>
          <span className="inline-flex items-center px-2 py-0.5 font-barlow-condensed font-bold text-[10px] tracking-widest uppercase bg-cta text-cta-ink">
            Coach
          </span>
        </div>
        {user?.name && (
          <p className="m-0 font-barlow font-semibold text-sm text-chalk light:text-chalk-light truncate">
            {user.name}
          </p>
        )}
      </div>

      {memberRoute ? (
        <MemberMenu route={memberRoute} activeTab={resolveMemberTab(search, hash)} onNavigate={onNavigate} />
      ) : (
        <nav className="flex-1 p-3 space-y-4 overflow-y-auto" aria-label="Coach">
          <div className="space-y-1">
            {coachPrimaryNav.map((item) => (
              <RailLink
                key={item.path}
                path={item.path}
                label={item.label}
                icon={item.icon}
                onNavigate={onNavigate}
              />
            ))}
          </div>

          <div className="space-y-1">
            <p className="m-0 px-4 pt-2 pb-1 font-barlow-condensed font-bold text-[11px] tracking-widest uppercase text-fog light:text-fog-light">
              More
            </p>
            {coachMoreNav.map((item) => {
              const badgeCount =
                item.path === '/dashboard/coach/inbox'
                  ? inboxUnread
                  : item.path === '/dashboard/coach/groups'
                    ? groupsUnread
                    : 0
              return (
                <RailLink
                  key={item.path}
                  path={item.path}
                  label={item.label}
                  icon={item.icon}
                  badgeCount={badgeCount}
                  onNavigate={onNavigate}
                />
              )
            })}
          </div>
        </nav>
      )}

      <div className="p-3 border-t border-white/5 light:border-black/8 space-y-1">
        <Link to="/" onClick={onNavigate} className={`${linkBase} ${linkIdle}`}>
          <ArrowLeft size={18} /> <span>Back to site</span>
        </Link>
        <div className="flex items-center gap-2 pt-1">
          <ThemeToggle />
          <button type="button" onClick={onLogout} className={`${linkBase} ${linkIdle} flex-1`}>
            <LogOut size={18} /> <span>Sign out</span>
          </button>
        </div>
      </div>
    </>
  )
}
