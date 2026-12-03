import { Link } from 'react-router-dom'
import type { CoachOverview } from '../../../api/coaches'
import { formatWaiting } from './homeLabels'

interface ListItem {
  key: string
  to: string
  name: string
  detail: string
}

const link = (m: { programSlug: string; participantId: string }) =>
  `/dashboard/coach/programs/${m.programSlug}/participants/${m.participantId}`

function PeopleList({
  title,
  empty,
  items,
  tone = 'default',
}: {
  title: string
  empty: string
  items: ListItem[]
  tone?: 'default' | 'urgent'
}) {
  return (
    <div className="space-y-2">
      <h3
        className={`m-0 font-bebas text-xl ${
          tone === 'urgent' && items.length > 0
            ? 'text-red-300 light:text-red-700'
            : 'text-chalk light:text-chalk-light'
        }`}
      >
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">{empty}</p>
      ) : (
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {items.slice(0, 6).map((item) => (
            <li key={item.key}>
              <Link to={item.to} className="block px-3 py-2 no-underline hover:bg-white/5 light:hover:bg-black/5">
                <div className="font-barlow font-semibold text-chalk light:text-chalk-light">{item.name}</div>
                <div className="font-barlow text-xs text-fog light:text-fog-light">{item.detail}</div>
              </Link>
            </li>
          ))}
          {items.length > 6 && (
            <li className="px-3 py-2 font-barlow text-xs text-fog light:text-fog-light">
              and {items.length - 6} more
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

/** Short lists of who needs the coach: overdue replies, new, quiet, not messaged and finishing soon. */
export default function HomeLists({ lists }: { lists: CoachOverview['lists'] }) {
  const key = (m: { programId: string; participantId: string }) => `${m.programId}-${m.participantId}`
  return (
    <div className="space-y-4">
      {(lists.overdueReplies?.length ?? 0) > 0 && (
        <PeopleList
          title="Waiting for your reply too long"
          empty=""
          tone="urgent"
          items={(lists.overdueReplies ?? []).map((m) => ({
            key: key(m),
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · waiting ${formatWaiting(m.hoursWaiting)}`,
          }))}
        />
      )}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <PeopleList
          title="New this week"
          empty="No new members this week."
          items={lists.newThisWeek.map((m) => ({
            key: key(m),
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · joined ${new Date(m.enrolledAt).toLocaleDateString()}`,
          }))}
        />
        <PeopleList
          title="Quiet for 7+ days"
          empty="Nobody is quiet right now."
          items={lists.quiet.map((m) => ({
            key: key(m),
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · ${m.daysSinceActivity} days`,
          }))}
        />
        <PeopleList
          title="Not messaged lately"
          empty="You have written to everyone this week."
          items={lists.notMessaged.map((m) => ({
            key: key(m),
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · ${m.daysSinceCoachMessage} days since your last message`,
          }))}
        />
        <PeopleList
          title="Phase ending"
          empty="Nobody is close to finishing."
          items={(lists.phaseEnding ?? []).map((m) => ({
            key: key(m),
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · week ${m.week} of ${m.totalWeeks}`,
          }))}
        />
      </div>
    </div>
  )
}
