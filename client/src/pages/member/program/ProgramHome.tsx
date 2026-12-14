import { FormEvent, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { useMemberDashboard } from '../../../context/MemberDashboardContext'
import { dashboardProgramPath, programPath } from '../../../content/programs'
import { useMemberProgram } from '../../../hooks/useMemberProgram'
import { PROGRAM_COPY, programPercent, splitHeading } from '../../../content/programPages'
import { supportLink } from '../../../content/dashboard'
import { useProgramPlan } from '../../../hooks/useProgramPlan'
import MemberPageHeader from '../../../components/member/MemberPageHeader'
import CtaButton from '../../../components/programs/CtaButton'
import WeekStatusRow from '../../../components/member/program/WeekStatusRow'
import FreezeCard from '../../../components/member/program/FreezeCard'
import { formatProgramDay } from '../../../utils/joinError'
import {
  BackLink,
  BulletList,
  LoadError,
  NotEnrolledCard,
  PageSpinner,
  ProgramLockedCard,
  ProgressBar,
} from '../../../components/member/program/ProgramBits'
import { dashCard, dashHeading, dashLink, dashMuted } from '../../../components/member/dashboard/ui'
import { ctaButton } from '../../../utils/themeClasses'
import { dueCheckpoint, dueCheckpointText, type Checkpoint } from '../../../api/memberProgress'
import { getMyGroups, groupTitle, type MemberGroupSummary } from '../../../api/groups'
import {
  getBodyProgress,
  getCoachingFeedback,
  getProgramMessages,
  getProgramSchedule,
  isLockedPlan,
  postProgramMessage,
  type CoachingFeedbackItem,
  type MemberProgramSchedule,
  type ProgramCoachMessage,
} from '../../../api/programs'

const copy = PROGRAM_COPY.home

const SESSION_LABELS: Record<string, string> = {
  qa: 'Q&A',
  graduation: 'Graduation',
  saturday_run: 'Saturday run',
}

function CoachWithYouSection({ programId }: { programId: string }) {
  const [schedule, setSchedule] = useState<MemberProgramSchedule | null>(null)

  useEffect(() => {
    let cancelled = false
    getProgramSchedule(programId)
      .then((row) => !cancelled && setSchedule(row))
      .catch(() => !cancelled && setSchedule(null))
    return () => {
      cancelled = true
    }
  }, [programId])

  if (!schedule || schedule.locked) return null
  if (!schedule.sunday && !schedule.availability && schedule.sessions.length === 0) return null

  return (
    <section className={dashCard}>
      <h2 className={dashHeading}>This week with your coach</h2>
      {schedule.sunday && (
        <div className="mt-3 space-y-1">
          <p className="m-0 font-barlow text-sm text-chalk light:text-chalk-light">
            Sunday check-in · {formatProgramDay(schedule.sunday.callDate)} at 8 pm EAT
          </p>
          {schedule.sunday.zoomLink ? (
            <a
              href={schedule.sunday.zoomLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`${dashLink} inline-block`}
            >
              Join Zoom
            </a>
          ) : (
            <p className={`${dashMuted} m-0`}>Zoom link appears from Saturday noon.</p>
          )}
        </div>
      )}
      {schedule.availability && (
        <p className={`${dashMuted} mt-3`}>{schedule.availability.note}</p>
      )}
      {schedule.sessions.length > 0 && (
        <ul className="mt-3 m-0 p-0 list-none space-y-2">
          {schedule.sessions.slice(0, 3).map((s) => (
            <li key={s.id} className="font-barlow text-sm text-chalk light:text-chalk-light">
              {SESSION_LABELS[s.kind] || s.kind} · {s.title} · {new Date(s.startsAt).toLocaleString()}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function CoachFeedbackSection({ programId }: { programId: string }) {
  const [items, setItems] = useState<CoachingFeedbackItem[] | null>(null)

  useEffect(() => {
    let cancelled = false
    getCoachingFeedback(programId)
      .then((rows) => !cancelled && setItems(rows))
      .catch(() => !cancelled && setItems([]))
    return () => {
      cancelled = true
    }
  }, [programId])

  if (items === null) return null

  return (
    <section className={dashCard}>
      <h2 className={dashHeading}>Coach feedback</h2>
      {items.length === 0 ? (
        <p className={`${dashMuted} mt-3`}>No coaching feedback yet. Your coach’s notes will show up here.</p>
      ) : (
        <ul className="mt-3 m-0 p-0 list-none space-y-3">
          {items.map((item) => (
            <li key={item.id} className="border-t border-mist/40 light:border-mist-light/40 pt-3 first:border-0 first:pt-0">
              <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
                {item.coachName} · {new Date(item.createdAt).toLocaleDateString()}
              </div>
              <p className="m-0 mt-1 font-barlow text-chalk light:text-chalk-light whitespace-pre-wrap">{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** A prompt when the start, halfway or finish weigh-in is open. Shows nothing when nothing is due. */
function ProgressDueSection({ programId, slug }: { programId: string; slug: string }) {
  const [due, setDue] = useState<Checkpoint | null>(null)

  useEffect(() => {
    let cancelled = false
    getBodyProgress(programId)
      .then((state) => !cancelled && setDue(dueCheckpoint(state.checkpoints)?.checkpoint ?? null))
      .catch(() => !cancelled && setDue(null))
    return () => {
      cancelled = true
    }
  }, [programId])

  if (!due) return null

  return (
    <section className={dashCard}>
      <h2 className={dashHeading}>{dueCheckpointText(due)}</h2>
      <p className={`${dashMuted} mt-2`}>Add your weight and photos if you want to. Only you and your coach can see them.</p>
      <CtaButton to={`${dashboardProgramPath(slug)}/progress`} size="sm" className="mt-4">
        Add now
      </CtaButton>
    </section>
  )
}

function MyGroupTile({ programId, slug }: { programId: string; slug: string }) {
  const [group, setGroup] = useState<MemberGroupSummary | null>(null)

  useEffect(() => {
    let cancelled = false
    getMyGroups()
      .then((rows) => {
        if (cancelled) return
        setGroup(rows.find((g) => g.programId === programId) ?? null)
      })
      .catch(() => !cancelled && setGroup(null))
    return () => {
      cancelled = true
    }
  }, [programId])

  return (
    <section className={dashCard}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={dashHeading}>My group</h2>
        {group && group.unreadCount > 0 && (
          <span className="px-2 py-0.5 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase bg-accent text-ink">
            {group.unreadCount > 99 ? '99+' : group.unreadCount} new
          </span>
        )}
      </div>
      <p className={`${dashMuted} mt-2`}>
        {group
          ? `${groupTitle(group.programName, group.gender)} · ${group.memberCount} member${group.memberCount === 1 ? '' : 's'}`
          : 'Chat with your coach and teammates in this program.'}
      </p>
      <Link to={`${dashboardProgramPath(slug)}/group`} className={`${dashLink} inline-block mt-3`}>
        Open group chat
      </Link>
    </section>
  )
}

function MessageYourCoachSection({ programId }: { programId: string }) {
  const [messages, setMessages] = useState<ProgramCoachMessage[] | null>(null)
  const [coach, setCoach] = useState<{ userId: string; name: string } | null>(null)
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [unreadHint, setUnreadHint] = useState(false)

  const load = () =>
    getProgramMessages(programId).then((data) => {
      setCoach(data.coach)
      setMessages(data.messages)
      setUnreadHint((data.unreadCount ?? 0) > 0)
    })

  useEffect(() => {
    let cancelled = false
    getProgramMessages(programId)
      .then((data) => {
        if (cancelled) return
        setCoach(data.coach)
        setMessages(data.messages)
        setUnreadHint((data.unreadCount ?? 0) > 0)
      })
      .catch(() => {
        if (cancelled) return
        setMessages([])
        setCoach(null)
      })
    return () => {
      cancelled = true
    }
  }, [programId])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) {
      setError('Write a message before sending.')
      return
    }
    try {
      setBusy(true)
      setError('')
      await postProgramMessage(programId, body)
      setBody('')
      await load()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not send message')
    } finally {
      setBusy(false)
    }
  }

  if (messages === null) return null

  return (
    <section className={dashCard}>
      <h2 className={dashHeading}>Message your coach</h2>
      {!coach ? (
        <p className={`${dashMuted} mt-3`}>No coach assigned yet.</p>
      ) : (
        <>
          <p className={`${dashMuted} mt-2`}>
            Chat with {coach.name}
            {unreadHint ? ' · New replies waiting' : ''}
          </p>
          {messages.length === 0 ? (
            <p className={`${dashMuted} mt-3`}>No messages yet. Say hello below.</p>
          ) : (
            <ul className="mt-3 m-0 p-0 list-none space-y-3 max-h-72 overflow-y-auto">
              {messages.map((m) => (
                <li
                  key={m.id}
                  className={`border-t border-mist/40 light:border-mist-light/40 pt-3 first:border-0 first:pt-0 ${
                    m.mine ? 'pl-4' : ''
                  }`}
                >
                  <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
                    {m.mine ? 'You' : coach.name} · {new Date(m.createdAt).toLocaleString()}
                    {m.kind === 'welcome' && (
                      <span className="ml-2 px-1.5 py-0.5 normal-case tracking-normal bg-white/10 light:bg-black/10">
                        Welcome
                      </span>
                    )}
                    {m.kind === 'pain_flag' && (
                      <span className="ml-2 px-1.5 py-0.5 normal-case tracking-normal font-semibold bg-amber-500/20 text-amber-200 light:text-amber-800">
                        Important
                      </span>
                    )}
                  </div>
                  <p className="m-0 mt-1 font-barlow text-chalk light:text-chalk-light whitespace-pre-wrap">{m.body}</p>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={send} className="mt-4 space-y-3">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={3}
              placeholder={`Message ${coach.name}`}
              className="w-full px-3 py-2 bg-ash light:bg-smoke-light border border-mist/40 light:border-mist-light/40 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
            />
            {error && <p className="m-0 text-red-500 text-sm font-barlow">{error}</p>}
            <button type="submit" disabled={busy} className={`${ctaButton} disabled:opacity-50`}>
              {busy ? 'Sending…' : 'Send message'}
            </button>
          </form>
        </>
      )}
    </section>
  )
}

export default function ProgramHome() {
  const { slug } = useParams()
  const program = useMemberProgram(slug)
  const { data } = useMemberDashboard()
  const { plan, loading, error, reload } = useProgramPlan(program?.slug ?? null)

  if (!program) return <Navigate to="/dashboard/programs" replace />
  const heading = splitHeading(program.name || plan?.name || '')

  const body = () => {
    if (loading) return <PageSpinner />
    if (error?.notEnrolled) return <NotEnrolledCard programPagePath={programPath(program.slug)} />
    if (error || !plan) return <LoadError message={error?.message ?? PROGRAM_COPY.loadFailed} onRetry={reload} />
    if (isLockedPlan(plan)) {
      // A paid program before its launch day: no plan, weeks or progress, only the opening date and the coach chat.
      return (
        <div className="space-y-6">
          <ProgramLockedCard opensOn={plan.opensOn} />
          <MessageYourCoachSection programId={plan.program} />
        </div>
      )
    }

    const { progress } = plan
    const percent = programPercent(progress.checkedInWeeks.length, progress.totalWeeks)
    const captain = data?.captain ?? null
    const support = supportLink(captain)
    // Batch members can be waiting on a date, not just on their check-in.
    const openWeek = progress.openWeek ?? progress.currentWeek
    const targetWeek = Math.min(progress.currentWeek, openWeek)
    const waitingNote = progress.frozenUntil
      ? copy.frozenUntil(formatProgramDay(progress.frozenUntil))
      : progress.batch && openWeek === 0 && progress.nextWeekOpensOn
        ? copy.batchStarts(progress.batch.name, formatProgramDay(progress.nextWeekOpensOn))
        : progress.nextWeekOpensOn
          ? copy.weekOpensOn(progress.currentWeek, formatProgramDay(progress.nextWeekOpensOn))
          : null

    return (
      <div className="space-y-6">
        <section className={dashCard}>
          <h2 className={dashHeading}>{program.title || plan.name}</h2>
          <div className="mt-5">
            <ProgressBar percent={percent} label={copy.weekOf(progress.currentWeek, progress.totalWeeks)} />
          </div>
          <p className="mt-2 font-barlow font-semibold text-chalk light:text-chalk-light">
            {progress.graduated ? copy.graduatedLine : copy.weekOf(progress.currentWeek, progress.totalWeeks)}
          </p>
          {progress.batch && !progress.graduated && (
            <p className={`${dashMuted} mt-1`}>
              {progress.batch.name}
              {progress.batch.graduationDate ? ` · graduation ${formatProgramDay(progress.batch.graduationDate)}` : ''}
            </p>
          )}
          {!progress.graduated && waitingNote && <p className={`${dashMuted} mt-2`}>{waitingNote}</p>}
          {!progress.graduated && targetWeek >= 1 && (
            <CtaButton to={dashboardProgramPath(program.slug, targetWeek)} size="sm" className="mt-5">
              {copy.openWeek(targetWeek)}
            </CtaButton>
          )}
        </section>

        <ProgressDueSection programId={plan.program} slug={program.slug} />
        <MyGroupTile programId={plan.program} slug={program.slug} />
        <CoachWithYouSection programId={plan.program} />
        <CoachFeedbackSection programId={plan.program} />
        <MessageYourCoachSection programId={plan.program} />
        <section className={dashCard}>
          <h2 className={dashHeading}>Weight and photos</h2>
          <p className={`${dashMuted} mt-2`}>See what you have added, or add a new one.</p>
          <Link to={`${dashboardProgramPath(program.slug)}/progress`} className={`${dashLink} inline-block mt-3`}>
            Open weight and photos
          </Link>
        </section>
        {!progress.graduated && <FreezeCard programId={plan.program} onChanged={reload} />}

        <div className="grid gap-6 md:grid-cols-2">
          <section className={dashCard}>
            <h2 className={dashHeading}>{copy.howYourWeekWorks}</h2>
            <BulletList items={plan.howYourWeekWorks} />
          </section>
          <section className={dashCard}>
            <h2 className={dashHeading}>{copy.howWeeksOpen}</h2>
            <BulletList items={plan.howWeeksOpen} />
          </section>
        </div>

        <section className={dashCard}>
          <h2 className={dashHeading}>{copy.yourWeeks(progress.totalWeeks)}</h2>
          <ul className="mt-3 divide-y divide-mist/40 light:divide-mist-light/40">
            {plan.weeks.map((week) => (
              <WeekStatusRow
                key={week.week_number}
                week={week}
                to={dashboardProgramPath(program.slug, week.week_number)}
                opensOn={week.week_number === openWeek + 1 ? progress.nextWeekOpensOn : null}
              />
            ))}
          </ul>
        </section>

        <section className={dashCard}>
          <h2 className={dashHeading}>{plan.graduation.heading || copy.graduation}</h2>
          {plan.graduation.body && <p className="mt-3 text-fog light:text-fog-light">{plan.graduation.body}</p>}
        </section>

        <section className={dashCard}>
          <h2 className={dashHeading}>{copy.captainHeading}</h2>
          <p className={`${dashMuted} mt-2`}>{captain ? copy.captainBody(captain.name) : copy.noCaptainBody}</p>
          {captain ? (
            support.external ? (
              <a
                href={support.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-lg font-barlow font-semibold no-underline ${ctaButton}`}
              >
                <MessageCircle size={18} aria-hidden="true" /> {copy.messageCaptain}
              </a>
            ) : (
              <Link to={support.href} className={`${dashLink} inline-block mt-4`}>
                {copy.messageCaptain}
              </Link>
            )
          ) : (
            <Link to="/dashboard/zone" className={`${dashLink} inline-block mt-4`}>
              {copy.pickCaptain}
            </Link>
          )}
        </section>
      </div>
    )
  }

  return (
    <>
      <BackLink to="/dashboard">{PROGRAM_COPY.back.dashboard}</BackLink>
      <MemberPageHeader title={heading.title} highlight={heading.highlight} subtitle={program.tagline} />
      {body()}
    </>
  )
}
