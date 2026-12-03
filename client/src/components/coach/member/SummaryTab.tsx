import type { CoachParticipantDetail } from '../../../api/coaches'
import ComplianceCells from '../ComplianceCells'
import FlagBadges from '../FlagBadges'
import { accessTierLabel, freezeText, sinceLabel } from './memberLabels'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4 border border-white/10 light:border-black/10">
      <div className="font-bebas text-3xl text-chalk light:text-chalk-light">{value}</div>
      <div className="mt-1 font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">{label}</div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-white/5 light:border-black/8 font-barlow text-sm">
      <dt className="text-fog light:text-fog-light">{label}</dt>
      <dd className="m-0 text-chalk light:text-chalk-light text-right">{value}</dd>
    </div>
  )
}

export default function SummaryTab({ data }: { data: CoachParticipantDetail }) {
  const profile = data.profile
  const freeze = data.freezeStatus

  return (
    <div className="space-y-8">
      <section className="grid gap-4 sm:grid-cols-3">
        <Stat label="Completed sessions" value={String(data.completedActivities.length)} />
        <Stat label="Pending this week" value={String(data.pendingActivities.length)} />
        <Stat label="Missed earlier" value={String(data.missedActivities.length)} />
      </section>

      {data.weeks && data.weeks.length > 0 && (
        <section className="space-y-2">
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Last four weeks</h2>
          <ComplianceCells weeks={data.weeks} />
        </section>
      )}

      {data.flags && (data.flags.red > 0 || data.flags.orange > 0) && (
        <section className="space-y-2">
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Needs a look</h2>
          <FlagBadges flags={data.flags} showReasons />
        </section>
      )}

      {profile && (
        <section className="space-y-2">
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Profile</h2>
          <dl className="m-0">
            <Fact label="Access" value={accessTierLabel(profile.accessTier)} />
            <Fact label="Workouts done, all programs" value={String(profile.totalWorkouts)} />
            <Fact label="Last signed in" value={sinceLabel(profile.lastSignedInAt)} />
            <Fact label="Last message you sent" value={sinceLabel(profile.lastMessageSentAt)} />
            <Fact label="Last message received" value={sinceLabel(profile.lastMessageReceivedAt)} />
            <Fact label="Joined this program" value={new Date(data.enrolledAt).toLocaleDateString()} />
          </dl>
          <div className="pt-2">
            <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">Badges</div>
            {profile.badges.length === 0 ? (
              <p className="m-0 mt-1 font-barlow text-sm text-fog light:text-fog-light">None earned yet.</p>
            ) : (
              <ul className="m-0 mt-2 p-0 list-none flex flex-wrap gap-2">
                {profile.badges.map((b) => (
                  <li
                    key={b.code}
                    className="px-2 py-1 text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-accent/15 text-accent light:text-accent-light"
                  >
                    {b.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {freeze && (
        <section className="space-y-2">
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Freeze</h2>
          <div className="p-4 border border-white/10 light:border-black/10 font-barlow text-sm text-chalk light:text-chalk-light">
            {freezeText(freeze)}
            <p className="m-0 mt-1 text-xs text-fog light:text-fog-light">
              Members freeze their own program once, for one week. Coaches cannot freeze for them.
            </p>
          </div>
        </section>
      )}
    </div>
  )
}
