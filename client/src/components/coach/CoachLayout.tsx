import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { getCoachInboxUnreadCount } from '../../api/coaches'
import { getCoachGroups } from '../../api/groups'
import { useAuth } from '../../context/AuthContext'
import { pageRoot } from '../../utils/themeClasses'
import { CoachAppHeader, CoachBottomNav, coachShellPadBottom } from './ui'
import { MemberPageProvider } from './member/MemberPageContext'
import CoachDesktopRail from './shell/CoachDesktopRail'

export default function CoachLayout() {
  return (
    <MemberPageProvider>
      <CoachLayoutShell />
    </MemberPageProvider>
  )
}

function CoachLayoutShell() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const { logout } = useAuth()
  const [inboxUnread, setInboxUnread] = useState(0)
  const [groupsUnread, setGroupsUnread] = useState(0)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (navigationType !== 'POP') {
      mainRef.current?.scrollTo({ top: 0 })
      window.scrollTo({ top: 0 })
    }
  }, [location.pathname, navigationType])

  useEffect(() => {
    let cancelled = false
    const load = () => {
      getCoachInboxUnreadCount()
        .then((count) => !cancelled && setInboxUnread(count))
        .catch(() => !cancelled && setInboxUnread(0))
      getCoachGroups()
        .then((res) => !cancelled && setGroupsUnread(res.totalUnread))
        .catch(() => !cancelled && setGroupsUnread(0))
    }
    load()
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [location.pathname])

  if (user && user.role !== 'coach') {
    return <Navigate to="/dashboard" replace />
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const moreBadgeCount = inboxUnread + groupsUnread
  const isGroups = location.pathname.startsWith('/dashboard/coach/groups')

  return (
    <div className={`${pageRoot} flex`}>
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-ink light:bg-ink-light border-r border-white/5 light:border-black/8 sticky top-0 h-screen">
        <CoachDesktopRail
          onNavigate={() => {}}
          onLogout={handleLogout}
          inboxUnread={inboxUnread}
          groupsUnread={groupsUnread}
        />
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <div className="lg:hidden">
          <CoachAppHeader />
        </div>

        <main ref={mainRef} className="flex-1 min-w-0">
          <div
            className={
              isGroups
                ? `max-w-[1400px] mx-auto px-3 sm:px-4 lg:px-5 py-5 lg:py-6 ${coachShellPadBottom}`
                : `max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-7 ${coachShellPadBottom}`
            }
          >
            <Outlet />
          </div>
        </main>
      </div>

      <CoachBottomNav moreBadgeCount={moreBadgeCount} />
    </div>
  )
}
