import { Link } from 'react-router-dom'
import { MEMBER_TABS, memberTabHref, type MemberRoute, type MemberTab } from '../member/memberTabs'

type Props = {
  route: MemberRoute
  activeTab: MemberTab
  className?: string
}

/** In-page 2×3 member workspace tabs (Figma). Uses real MEMBER_TABS labels. */
export default function CoachMemberTabGrid({ route, activeTab, className = '' }: Props) {
  return (
    <nav aria-label="Member sections" className={`grid grid-cols-3 gap-2 ${className}`}>
      {MEMBER_TABS.map(({ tab, label }) => {
        const active = tab === activeTab
        return (
          <Link
            key={tab}
            to={memberTabHref(route, tab)}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center justify-center min-h-[44px] px-2 text-center font-barlow-condensed font-bold text-xs tracking-widest uppercase no-underline transition-colors border ${
              active
                ? 'bg-cta text-cta-ink border-cta'
                : 'border-white/15 light:border-black/15 text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light'
            }`}
          >
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
