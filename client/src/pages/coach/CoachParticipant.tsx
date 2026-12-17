import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Loader } from 'lucide-react'
import {
  getCoachParticipant,
  getCoachThread,
  getSavedReplies,
  STAGE_LABELS,
  type CoachMessage,
  type CoachParticipantDetail,
  type SavedReply,
} from '../../api/coaches'
import FormsTab from '../../components/coach/member/FormsTab'
import MessagesTab from '../../components/coach/member/MessagesTab'
import { usePublishMemberSidebar, type MemberSidebarInfo } from '../../components/coach/member/MemberPageContext'
import { phaseBannerText } from '../../components/coach/member/memberLabels'
import { MEMBER_TABS, resolveMemberTab } from '../../components/coach/member/memberTabs'
import NotesTab from '../../components/coach/member/NotesTab'
import ProgressTab from '../../components/coach/member/ProgressTab'
import SummaryTab from '../../components/coach/member/SummaryTab'
import TrainingTab from '../../components/coach/member/TrainingTab'
import {
  CoachMemberTabGrid,
  coachAvatar,
  coachEyebrow,
  coachInitials,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

function TagChips({ data }: { data: CoachParticipantDetail }) {
  if (!data.tags || data.tags.length === 0) return null
  return (
    <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
      {data.tags.map((tag) => (
        <li
          key={tag.code}
          className="px-2 py-0.5 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase bg-amber-500/20 text-amber-200 light:text-amber-800"
        >
          {tag.label}
        </li>
      ))}
    </ul>
  )
}

export default function CoachParticipantPage() {
  const params = useParams()
  const slug = params.slug ?? ''
  const userId = params.userId ?? ''
  const { search, hash } = useLocation()
  const tab = resolveMemberTab(search, hash)

  const [data, setData] = useState<CoachParticipantDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState<CoachMessage[]>([])
  const [replies, setReplies] = useState<SavedReply[]>([])

  const reload = useCallback(() => getCoachParticipant(slug, userId).then(setData), [slug, userId])
  const reloadMessages = useCallback(
    () => getCoachThread(slug, userId).then((t) => setMessages(t.messages)),
    [slug, userId]
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    Promise.all([getCoachParticipant(slug, userId), getCoachThread(slug, userId)])
      .then(([row, thread]) => {
        if (cancelled) return
        setData(row)
        setMessages(thread.messages)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.response?.data?.error || 'Could not load this participant.')
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [slug, userId])

  useEffect(() => {
    let cancelled = false
    getSavedReplies()
      .then((rows) => !cancelled && setReplies(rows))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const sidebarInfo = useMemo<MemberSidebarInfo | null>(() => {
    if (!data) return null
    return {
      name: data.name,
      programName: data.program.name,
      programSlug: data.program.slug,
      stageLabel: data.stage ? STAGE_LABELS[data.stage] : null,
      weekLine: data.progress.graduated
        ? 'Completed'
        : `Week ${data.progress.currentWeek} of ${data.progress.totalWeeks}`,
      tags: data.tags ?? [],
      profile: data.profile ?? null,
    }
  }, [data])
  usePublishMemberSidebar(sidebarInfo)

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading member…
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-3">
        <p className="m-0 text-red-500 font-barlow">{error || 'Participant not found.'}</p>
        <Link to="/dashboard/coach/members" className="font-barlow text-accent light:text-accent-light">
          Back to members
        </Link>
      </div>
    )
  }

  const banner = phaseBannerText(data.phaseWarning, data.name)
  const tabLabel = MEMBER_TABS.find((t) => t.tab === tab)?.label ?? ''
  const stageLabel = data.stage ? STAGE_LABELS[data.stage] : 'Active'
  const sinceMonth = new Date(data.enrolledAt).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className={coachSectionGap}>
      <Link
        to="/dashboard/coach/members"
        className={`${coachEyebrow} no-underline hover:underline inline-flex`}
      >
        ← All members
      </Link>

      <div className="flex items-start gap-4">
        <span className={`${coachAvatar} w-16 h-16 text-lg shrink-0`}>{coachInitials(data.name)}</span>
        <div className="min-w-0 space-y-2">
          <h1 className="m-0 font-bebas text-4xl leading-none text-chalk light:text-chalk-light uppercase">
            {data.name}
          </h1>
          <p className={`m-0 ${coachMuted}`}>
            Member since {sinceMonth} · {stageLabel}
          </p>
          <TagChips data={data} />
          <p className={`m-0 ${coachMuted}`}>
            {data.program.name}
            {data.progress.graduated
              ? ' · Completed'
              : ` · Week ${data.progress.currentWeek} of ${data.progress.totalWeeks}`}
            {' · '}
            {data.daysSinceActivity}d since activity
          </p>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`px-4 py-3 font-barlow text-sm border ${
            data.phaseWarning === 'expired'
              ? 'border-red-400/40 bg-red-500/10 text-red-200 light:text-red-800'
              : 'border-amber-400/40 bg-amber-500/10 text-amber-100 light:text-amber-800'
          }`}
        >
          {banner}
        </div>
      )}

      <CoachMemberTabGrid route={{ slug, userId }} activeTab={tab} />

      <h2 className="sr-only">{tabLabel}</h2>

      {tab === 'summary' && <SummaryTab data={data} slug={slug} userId={userId} />}
      {tab === 'training' && <TrainingTab data={data} slug={slug} userId={userId} reload={reload} />}
      {tab === 'messages' && (
        <MessagesTab
          data={data}
          slug={slug}
          userId={userId}
          messages={messages}
          replies={replies}
          reload={reload}
          reloadMessages={reloadMessages}
        />
      )}
      {tab === 'progress' && <ProgressTab slug={slug} userId={userId} name={data.name} />}
      {tab === 'notes' && <NotesTab slug={slug} userId={userId} />}
      {tab === 'forms' && <FormsTab finder={data.finder ?? []} name={data.name} />}
    </div>
  )
}
