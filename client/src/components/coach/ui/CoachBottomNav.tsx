import { Link, useLocation } from 'react-router-dom'
import {
  coachMorePath,
  coachMoreTab,
  coachPrimaryNav,
  isCoachMoreActive,
  isCoachNavActive,
} from '../coachNav'

type Props = {
  moreBadgeCount?: number
}

export default function CoachBottomNav({ moreBadgeCount = 0 }: Props) {
  const { pathname } = useLocation()
  const tabs = [...coachPrimaryNav, coachMoreTab]
  const showMoreBadge = moreBadgeCount > 0

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-ink light:bg-ink-light border-t border-white/5 light:border-black/8 pb-[env(safe-area-inset-bottom,0px)]"
      aria-label="Coach primary"
    >
      <div className="flex items-stretch justify-around min-h-[56px] px-1 pt-1">
        {tabs.map((item) => {
          const Icon = item.icon
          const isMore = item.path === coachMorePath
          const active = isMore ? isCoachMoreActive(pathname) : isCoachNavActive(pathname, item.path)
          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 min-h-[44px] no-underline transition-colors ${
                active
                  ? 'text-cta'
                  : 'text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light'
              }`}
            >
              <span className="relative">
                <Icon size={20} strokeWidth={active ? 2.25 : 2} />
                {isMore && showMoreBadge && (
                  <span className="absolute -top-1 -right-2 min-w-[1rem] h-4 px-1 flex items-center justify-center text-[9px] font-barlow font-bold rounded-full bg-accent text-ink light:bg-accent-light light:text-chalk leading-none">
                    {moreBadgeCount > 99 ? '99+' : moreBadgeCount}
                  </span>
                )}
              </span>
              <span className="font-barlow-condensed font-bold text-[10px] tracking-wide uppercase leading-none">
                {item.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
