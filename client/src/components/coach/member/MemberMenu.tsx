import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useMemberSidebarInfo } from './MemberPageContext'
import { MEMBER_TABS, memberTabHref, type MemberRoute, type MemberTab } from './memberTabs'
import { sinceLabel } from './memberLabels'
import { coachCardBorder, coachEyebrow, coachMuted } from '../ui'

const linkBase =
  'flex items-center gap-3 px-4 py-3 min-h-[44px] font-barlow-condensed font-bold text-sm tracking-widest uppercase no-underline transition-colors'
const linkIdle =
  'text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light hover:bg-white/5 light:hover:bg-black/5'
const linkActive = 'bg-cta text-cta-ink'

/** Desktop rail: back to Members, profile card, member section links. */
export default function MemberMenu({
  route,
  activeTab,
  onNavigate,
}: {
  route: MemberRoute
  activeTab: MemberTab
  onNavigate: () => void
}) {
  const info = useMemberSidebarInfo()

  return (
    <nav aria-label="Member" className="flex-1 p-3 space-y-3 overflow-y-auto">
      <Link to="/dashboard/coach/members" onClick={onNavigate} className={`${linkBase} ${linkIdle}`}>
        <ArrowLeft size={18} /> <span>Members</span>
      </Link>

      <div className={`px-4 py-3 ${coachCardBorder} bg-ash/40 light:bg-ash-light/60 space-y-2`}>
        {info ? (
          <>
            <p className={`${coachEyebrow}`}>Member</p>
            <p className="m-0 font-bebas text-2xl leading-none text-chalk light:text-chalk-light break-words">
              {info.name}
            </p>
            <p className={`m-0 ${coachMuted}`}>
              {info.programName}
              {info.stageLabel && <> · {info.stageLabel}</>}
              {info.weekLine && <> · {info.weekLine}</>}
            </p>
            {info.profile && (
              <p className={`m-0 ${coachMuted}`}>
                Last signed in {sinceLabel(info.profile.lastSignedInAt).toLowerCase()}
              </p>
            )}
            {info.tags.length > 0 && (
              <ul className="m-0 p-0 list-none flex flex-wrap gap-1.5">
                {info.tags.map((t) => (
                  <li
                    key={t.code}
                    className="px-1.5 py-0.5 text-[10px] font-barlow-condensed font-bold tracking-widest uppercase bg-amber-500/15 text-amber-200 light:text-amber-800"
                  >
                    {t.label}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className={`m-0 ${coachMuted}`}>Loading member…</p>
        )}
      </div>

      <ul className="m-0 p-0 list-none space-y-1">
        {MEMBER_TABS.map(({ tab, label }) => {
          const active = tab === activeTab
          return (
            <li key={tab}>
              <Link
                to={memberTabHref(route, tab)}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={`${linkBase} ${active ? linkActive : linkIdle}`}
              >
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
