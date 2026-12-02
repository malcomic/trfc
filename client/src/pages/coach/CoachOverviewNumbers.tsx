import { Link } from 'react-router-dom'
import type { CoachOverview } from '../../api/coaches'

const statCard = 'p-4 border border-white/10 light:border-black/10'
const statValue = 'font-bebas text-4xl text-chalk light:text-chalk-light leading-none'
const statLabel = 'mt-1 font-barlow text-sm text-fog light:text-fog-light'
const statSuffix = 'text-fog light:text-fog-light text-2xl'

interface ListItem {
  key: string
  to: string
  name: string
  detail: string
}

function PeopleList({ title, empty, items }: { title: string; empty: string; items: ListItem[] }) {
  return (
    <div className="space-y-2">
      <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">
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
        </ul>
      )}
    </div>
  )
}

const link = (m: { programSlug: string; participantId: string }) =>
  `/dashboard/coach/programs/${m.programSlug}/participants/${m.participantId}`

export function formatAverageReply(hours: number | null): string {
  if (hours === null) return 'No replies yet'
  return hours < 1 ? '<1h' : `${hours.toFixed(1)}h`
}

/** The numbers at the top of the coach home: places, active members, reply time, check-ins and three short lists. */
export default function CoachOverviewNumbers({ overview }: { overview: CoachOverview }) {
  const { places, members, replyTime, checkins, lists } = overview
  return (
    <section className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className={statCard}>
          <div className={statValue}>
            {places.used} <span className={statSuffix}>/ {places.limit}</span>
          </div>
          <div className={statLabel}>Places used out of {places.limit}</div>
        </div>
        <div className={statCard}>
          <div className={statValue}>{members.active}</div>
          <div className={statLabel}>
            Active · {members.byGender.woman} women, {members.byGender.man} men
          </div>
        </div>
        <div className={statCard}>
          <div className={statValue}>{formatAverageReply(replyTime.averageHours)}</div>
          <div className={statLabel}>
            Average reply · aim for {replyTime.targetHours}h
            {replyTime.overdueCount > 0 ? ` · ${replyTime.overdueCount} waiting too long` : ''}
          </div>
        </div>
        <div className={statCard}>
          <div className={statValue}>
            {checkins.done} <span className={statSuffix}>/ {checkins.due}</span>
          </div>
          <div className={statLabel}>Check-ins in the last 7 days</div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <PeopleList
          title="New this week"
          empty="No new members this week."
          items={lists.newThisWeek.map((m) => ({
            key: `${m.programId}-${m.participantId}`,
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · joined ${new Date(m.enrolledAt).toLocaleDateString()}`,
          }))}
        />
        <PeopleList
          title="Quiet for 7+ days"
          empty="Nobody is quiet right now."
          items={lists.quiet.map((m) => ({
            key: `${m.programId}-${m.participantId}`,
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · ${m.daysSinceActivity} days`,
          }))}
        />
        <PeopleList
          title="Not messaged lately"
          empty="You have written to everyone this week."
          items={lists.notMessaged.map((m) => ({
            key: `${m.programId}-${m.participantId}`,
            to: link(m),
            name: m.participantName,
            detail: `${m.programName} · ${m.daysSinceCoachMessage} days since your last message`,
          }))}
        />
      </div>
    </section>
  )
}
