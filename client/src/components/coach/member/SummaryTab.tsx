import { Link } from 'react-router-dom'
import { STAGE_LABELS, type CoachParticipantDetail } from '../../../api/coaches'
import ComplianceCells from '../ComplianceCells'
import FlagBadges from '../FlagBadges'
import {
  CoachGlanceRow,
  CoachGlanceStat,
  coachCardBorder,
  coachEyebrow,
  coachMuted,
} from '../ui'
import { accessTierLabel, freezeText, sinceLabel } from './memberLabels'
import { memberTabHref } from './memberTabs'

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-white/5 light:border-black/8 font-barlow text-sm">
      <dt className="text-fog light:text-fog-light">{label}</dt>
      <dd className="m-0 text-chalk light:text-chalk-light text-right">{value}</dd>
    </div>
  )
}

function firstUnreviewedCheckin(data: CoachParticipantDetail) {
  return data.checkins.find((c) => !c.reviewStatus) ?? null
}

function checkinPreview(answers: Record<string, string>): string | null {
  const values = Object.values(answers).map((v) => v.trim()).filter(Boolean)
  if (values.length === 0) return null
  const text = values[0]
  return text.length > 140 ? `${text.slice(0, 137)}…` : text
}

function adherencePercent(data: CoachParticipantDetail): number {
  const done = data.completedActivities.length
  const missed = data.missedActivities.length
  const pending = data.pendingActivities.length
  const total = done + missed + pending
  if (total === 0) return done > 0 ? 100 : 0
  return Math.round((100 * done) / total)
}

export default function SummaryTab({
  data,
  slug,
  userId,
}: {
  data: CoachParticipantDetail
  slug: string
  userId: string
}) {
  const profile = data.profile
  const freeze = data.freezeStatus
  const route = { slug, userId }
  const pendingCheckin = firstUnreviewedCheckin(data)
  const preview = pendingCheckin ? checkinPreview(pendingCheckin.answers) : null
  const weeksIn = data.progress.graduated
    ? 'Done'
    : `${data.progress.currentWeek} week${data.progress.currentWeek === 1 ? '' : 's'}`
  const sessionTotal =
    data.completedActivities.length + data.pendingActivities.length + data.missedActivities.length
  const workoutLine = `${data.completedActivities.length} / ${sessionTotal || data.completedActivities.length}`

  return (
    <div className="space-y-5">
      {pendingCheckin && (
        <section className={`${coachCardBorder} bg-ash/50 light:bg-ash-light p-4 sm:p-5 space-y-3`}>
          <p className={coachEyebrow}>A moment to connect</p>
          <h2 className="m-0 font-bebas text-2xl leading-none text-chalk light:text-chalk-light">
            This week’s check-in is ready.
          </h2>
          {preview && (
            <p className={`m-0 ${coachMuted} italic`}>“{preview}”</p>
          )}
          <Link
            to={memberTabHref(route, 'training')}
            className="flex items-center justify-center min-h-[44px] px-3.5 font-barlow font-semibold text-sm no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5"
          >
            Review check-in
          </Link>
        </section>
      )}

      <CoachGlanceRow>
        <CoachGlanceStat value={workoutLine} label="Workouts" />
        <CoachGlanceStat value={`${adherencePercent(data)}%`} label="Adherence" />
        <CoachGlanceStat value={weeksIn} label="In program" />
      </CoachGlanceRow>

      <section className={`${coachCardBorder} bg-ash/50 light:bg-ash-light p-4 sm:p-5 space-y-3`}>
        <p className={coachEyebrow}>Current program</p>
        <h2 className="m-0 font-bebas text-2xl leading-none text-chalk light:text-chalk-light uppercase">
          {data.program.name}
        </h2>
        <p className={`m-0 ${coachMuted}`}>
          {data.progress.graduated
            ? 'Completed'
            : `Week ${data.progress.currentWeek} of ${data.progress.totalWeeks}`}
          {data.stage ? ` · ${STAGE_LABELS[data.stage]}` : ''}
        </p>
        <Link
          to={memberTabHref(route, 'training')}
          className="flex items-center justify-center min-h-[44px] px-3.5 font-barlow font-semibold text-sm no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5"
        >
          View training plan →
        </Link>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <Link
          to={memberTabHref(route, 'notes')}
          className="flex items-center justify-center min-h-[44px] px-3 font-barlow font-semibold text-sm no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5"
        >
          Add coach note
        </Link>
        <Link
          to={memberTabHref(route, 'progress')}
          className="flex items-center justify-center min-h-[44px] px-3 font-barlow font-semibold text-sm no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5"
        >
          View progress
        </Link>
      </div>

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
