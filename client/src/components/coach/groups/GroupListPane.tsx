import { Link } from 'react-router-dom'
import { groupTitle, type CoachGroupListItem } from '../../../api/groups'
import { coachCardBorder, coachCardPad, coachEyebrow, coachMuted } from '../ui'

export default function GroupListPane({
  groups,
  activeId,
  places,
}: {
  groups: CoachGroupListItem[]
  activeId: string
  places: { used: number; limit: number }
}) {
  return (
    <aside className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 ${coachCardPad} space-y-3`}>
      <p className={coachEyebrow}>Your groups ({groups.length})</p>
      <ul className="m-0 p-0 list-none space-y-1">
        {groups.map((g) => {
          const active = g.id === activeId
          return (
            <li key={g.id}>
              <Link
                to={`/dashboard/coach/groups/${g.id}`}
                className={`block px-3 py-2.5 no-underline transition-colors ${
                  active
                    ? 'bg-cta text-cta-ink'
                    : 'hover:bg-white/5 light:hover:bg-black/5 text-fog light:text-fog-light'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-barlow font-semibold text-sm truncate ${
                      active ? 'text-cta-ink' : 'text-chalk light:text-chalk-light'
                    }`}
                  >
                    {groupTitle(g.programName, g.gender)}
                  </span>
                  {g.unreadCount > 0 && (
                    <span
                      className={`min-w-[1.15rem] px-1.5 py-0.5 text-center text-[10px] font-barlow font-bold rounded-full leading-none ${
                        active ? 'bg-cta-ink/20 text-cta-ink' : 'bg-accent text-ink'
                      }`}
                    >
                      {g.unreadCount > 99 ? '99+' : g.unreadCount}
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 font-barlow text-xs ${
                    active ? 'text-cta-ink/80' : coachMuted
                  }`}
                >
                  {g.activeCount} active · {g.coachPostsThisWeek}/{g.coachWeeklyTarget} posts
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
      <p className={`m-0 pt-2 border-t border-white/8 light:border-black/8 text-xs ${coachMuted}`}>
        Places used: {places.used} of {places.limit}
      </p>
    </aside>
  )
}
