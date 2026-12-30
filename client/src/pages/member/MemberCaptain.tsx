import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader,
  MapPin,
  MessageCircle,
  Users,
  UsersRound,
  Wallet,
  TrendingUp,
  Clock,
  BadgeCheck,
  ClipboardCheck,
  Crown,
  ScanLine,
  Search,
  Link2,
  UserPlus,
  UserX,
} from 'lucide-react'
import { cardSurface } from '../../utils/themeClasses'
import { useAuth } from '../../context/AuthContext'
import {
  exportMyTeam,
  getMyCaptainProfile,
  getMyCaptainPoints,
  getMyCaptainLeaderboard,
  getMyCaptainScorecard,
  getMyCommissions,
  getMyLinkStats,
  getMyPayouts,
  getMyReferralQr,
  getMyReferrals,
  getCaptainInbox,
  getMyTeam,
  getMyCaptainEvents,
  getMyZoneOverview,
  getTeamMessages,
  MEMBER_STATUS_OPTIONS,
  postTeamExcuse,
  postTeamFollowUp,
  postTeamMessage,
  postTeamWelcome,
  SOURCE_LABELS,
  type CaptainEventProgress,
  type CaptainChatMessage,
  type CaptainCommissionPage,
  type CaptainInboxItem,
  type CaptainLinkStats,
  type CaptainPayout,
  type CaptainProfile,
  type CaptainReferral,
  type CaptainReferralQr,
  type CaptainPointsSummary,
  type CaptainLeaderboard,
  type CaptainScorecard,
  type CaptainTeamExportRow,
  type CaptainTeamMember,
  type CaptainZoneOverview,
  type CommissionStatus,
  type MemberStatus,
} from '../../api/captains'
import { downloadCsv } from '../../utils/csv'
import { buildReferralLink } from '../../utils/referral'
import { COMMISSION_STATUS_STYLES, formatDate, formatKes, formatRate } from '../../utils/captainDisplay'
import StatTile from '../../components/dashboard/StatTile'
import DashboardTabs from '../../components/dashboard/DashboardTabs'
import MemberPageHeader from '../../components/member/MemberPageHeader'
import ScanListPanel from '../../components/attendance/ScanListPanel'
import CaptainPhotoCard from '../../components/captain/CaptainPhotoCard'
import { CaptainPostsPanel, CaptainReportsPanel, CaptainSocialPanel } from '../../components/captain/CaptainCommsPanel'
import CaptainIssuesPanel from '../../components/captain/CaptainIssuesPanel'
import { getAttendanceEvents, type AttendanceEvent } from '../../api/attendance'
import { coreProgramName } from '../../content/programs'

type Tab = 'commissions' | 'referrals' | 'team' | 'messages' | 'payouts' | 'attendance' | 'events' | 'reports' | 'posts' | 'social' | 'issues'

const TAB_LABELS: Record<Tab, string> = {
  commissions: 'Commissions',
  referrals: 'Referrals',
  team: 'Team members',
  messages: 'Messages',
  payouts: 'Payouts',
  attendance: 'Scan lists',
  events: 'Events',
  reports: 'Reports',
  posts: 'Posts',
  social: 'Social',
  issues: 'Issues',
}

const COMING_SOON_TABS = ['Finish times', 'Free program']

type ComposeKind = 'welcome' | 'follow_up'

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300

const STATUS_BADGE_STYLES: Record<MemberStatus, string> = {
  new: 'bg-sky-500/15 border-sky-500/30 text-sky-300 light:text-sky-700',
  active: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 light:text-emerald-700',
  at_risk: 'bg-amber-500/15 border-amber-500/30 text-amber-300 light:text-amber-700',
  flagged: 'bg-red-500/15 border-red-500/30 text-red-300 light:text-red-700',
  pending_removal: 'bg-red-700/20 border-red-700/40 text-red-200 light:text-red-800',
  removed: 'bg-white/10 border-white/20 text-fog light:text-fog-light',
}

const WELCOME_WA_TEXT =
  'Welcome to TRFC! I am your zone captain. Reach out anytime if you need help getting started.'
const FOLLOW_UP_WA_TEXT =
  'Hi — we missed you at the Saturday runs. Everything okay? Happy to help you get back.'

function statusLabel(status: MemberStatus, missed: number): string {
  if (status === 'at_risk') return `At risk · ${missed} Saturday${missed === 1 ? '' : 's'}`
  if (status === 'flagged') return `Flagged · ${missed} Saturday${missed === 1 ? '' : 's'}`
  if (status === 'pending_removal') return 'Pending removal'
  if (status === 'removed') return 'Removed'
  return status === 'new' ? 'New' : 'Active'
}

function openWhatsApp(phone: string, text: string) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return
  window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
}

function percent(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—'
}

function exportRowsForCsv(rows: CaptainTeamExportRow[]) {
  return rows.map((r) => ({
    Name: r.name,
    Status: statusLabel(r.status, r.missed_saturdays),
    'Saturdays attended': r.saturdays_attended,
    'Last seen': r.last_seen ?? '',
    Joined: r.signed_up_at ? r.signed_up_at.slice(0, 10) : '',
  }))
}

export default function MemberCaptain() {
  const { user } = useAuth()
  if (user && user.role !== 'captain') return <Navigate to="/dashboard" replace />
  return <CaptainContent />
}

function CaptainContent() {
  const [profile, setProfile] = useState<CaptainProfile | null>(null)
  const [qr, setQr] = useState<CaptainReferralQr | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<'zone' | 'personal' | null>(null)
  const [tab, setTab] = useState<Tab>('commissions')

  const [commissionStatus, setCommissionStatus] = useState<CommissionStatus | ''>('')
  const [commissionPage, setCommissionPage] = useState(1)
  const [commissions, setCommissions] = useState<CaptainCommissionPage | null>(null)
  const [referrals, setReferrals] = useState<CaptainReferral[] | null>(null)
  const [team, setTeam] = useState<CaptainTeamMember[] | null>(null)
  const [payouts, setPayouts] = useState<CaptainPayout[] | null>(null)
  const [attendanceEvents, setAttendanceEvents] = useState<AttendanceEvent[] | null>(null)
  const [captainEvents, setCaptainEvents] = useState<CaptainEventProgress[] | null>(null)
  const [scanEventId, setScanEventId] = useState<string | null>(null)
  const [tabLoading, setTabLoading] = useState(false)
  const [overview, setOverview] = useState<CaptainZoneOverview | null>(null)
  const [scorecard, setScorecard] = useState<CaptainScorecard | null>(null)
  const [points, setPoints] = useState<CaptainPointsSummary | null>(null)
  const [leaderboard, setLeaderboard] = useState<CaptainLeaderboard | null>(null)
  const [linkStats, setLinkStats] = useState<CaptainLinkStats | null>(null)
  const [teamSearch, setTeamSearch] = useState('')
  const [teamQuery, setTeamQuery] = useState('')
  const [teamStatus, setTeamStatus] = useState<MemberStatus | ''>('')
  const [teamAction, setTeamAction] = useState<'' | 'copy' | 'export'>('')
  const [teamNotice, setTeamNotice] = useState('')
  const [memberActionId, setMemberActionId] = useState<string | null>(null)
  const [compose, setCompose] = useState<{ member: CaptainTeamMember; kind: ComposeKind } | null>(null)
  const [composeBody, setComposeBody] = useState('')
  const [composeBusy, setComposeBusy] = useState(false)
  const [composeError, setComposeError] = useState('')
  const [excuseMember, setExcuseMember] = useState<CaptainTeamMember | null>(null)
  const [excuseReason, setExcuseReason] = useState('')
  const [excuseBusy, setExcuseBusy] = useState(false)
  const [excuseError, setExcuseError] = useState('')
  const [inbox, setInbox] = useState<CaptainInboxItem[] | null>(null)
  const [threadMemberId, setThreadMemberId] = useState<string | null>(null)
  const [threadMemberName, setThreadMemberName] = useState('')
  const [threadMessages, setThreadMessages] = useState<CaptainChatMessage[] | null>(null)
  const [threadBody, setThreadBody] = useState('')
  const [threadBusy, setThreadBusy] = useState(false)
  const [threadError, setThreadError] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const data = await getMyCaptainProfile()
        setProfile(data)
        getMyReferralQr(window.location.origin)
          .then(setQr)
          .catch(() => setQr(null))
        getMyZoneOverview()
          .then(setOverview)
          .catch(() => setOverview(null))
        getMyCaptainScorecard()
          .then(setScorecard)
          .catch(() => setScorecard(null))
        getMyCaptainPoints()
          .then(setPoints)
          .catch(() => setPoints(null))
        getMyCaptainLeaderboard()
          .then(setLeaderboard)
          .catch(() => setLeaderboard(null))
        getMyLinkStats(30)
          .then(setLinkStats)
          .catch(() => setLinkStats(null))
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to load your captain dashboard')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  useEffect(() => {
    if (!profile || tab !== 'commissions') return
    setTabLoading(true)
    getMyCommissions({ status: commissionStatus || undefined, page: commissionPage, limit: PAGE_SIZE })
      .then(setCommissions)
      .catch(() => setCommissions({ commissions: [], total: 0, page: 1, limit: PAGE_SIZE }))
      .finally(() => setTabLoading(false))
  }, [profile, tab, commissionStatus, commissionPage])

  useEffect(() => {
    if (!profile) return
    if (tab === 'referrals' && referrals === null) {
      setTabLoading(true)
      getMyReferrals()
        .then(setReferrals)
        .catch(() => setReferrals([]))
        .finally(() => setTabLoading(false))
    }
    if (tab === 'payouts' && payouts === null) {
      setTabLoading(true)
      getMyPayouts()
        .then(setPayouts)
        .catch(() => setPayouts([]))
        .finally(() => setTabLoading(false))
    }
    if (tab === 'attendance' && attendanceEvents === null) {
      setTabLoading(true)
      getAttendanceEvents()
        .then(setAttendanceEvents)
        .catch(() => setAttendanceEvents([]))
        .finally(() => setTabLoading(false))
    }
    if (tab === 'events' && captainEvents === null) {
      setTabLoading(true)
      getMyCaptainEvents()
        .then(setCaptainEvents)
        .catch(() => setCaptainEvents([]))
        .finally(() => setTabLoading(false))
    }
    if (tab === 'messages' && inbox === null && !threadMemberId) {
      setTabLoading(true)
      getCaptainInbox()
        .then((data) => setInbox(data.conversations))
        .catch(() => setInbox([]))
        .finally(() => setTabLoading(false))
    }
  }, [profile, tab, referrals, payouts, attendanceEvents, captainEvents, inbox, threadMemberId])

  useEffect(() => {
    const timer = window.setTimeout(() => setTeamQuery(teamSearch.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [teamSearch])

  useEffect(() => {
    if (!profile || tab !== 'team') return
    let cancelled = false
    setTeam(null)
    getMyTeam({ q: teamQuery || undefined, status: teamStatus || undefined })
      .then((list) => !cancelled && setTeam(list))
      .catch(() => !cancelled && setTeam([]))
    return () => {
      cancelled = true
    }
  }, [profile, tab, teamQuery, teamStatus])

  const runTeamExport = async (action: 'copy' | 'export') => {
    setTeamAction(action)
    setTeamNotice('')
    try {
      const rows = await exportMyTeam(action, { q: teamQuery || undefined, status: teamStatus || undefined })
      if (action === 'export') {
        downloadCsv(`trfc-${profile?.zone.code.toLowerCase() ?? 'zone'}-members`, exportRowsForCsv(rows))
        setTeamNotice(`Exported ${rows.length} member${rows.length === 1 ? '' : 's'}`)
      } else {
        const text = exportRowsForCsv(rows)
          .map((r) => [r.Name, r.Status, `${r['Saturdays attended']} Saturdays`, r['Last seen'] ? `last seen ${r['Last seen']}` : 'never seen'].join(' · '))
          .join('\n')
        await navigator.clipboard.writeText(text)
        setTeamNotice(`Copied ${rows.length} member${rows.length === 1 ? '' : 's'}`)
      }
    } catch {
      setTeamNotice(action === 'copy' ? 'Could not copy the list' : 'Could not export the list')
    } finally {
      setTeamAction('')
    }
  }

  const refreshTeamAndOverview = async () => {
    const [list, nextOverview] = await Promise.all([
      getMyTeam({ q: teamQuery || undefined, status: teamStatus || undefined }),
      getMyZoneOverview().catch(() => null),
    ])
    setTeam(list)
    if (nextOverview) setOverview(nextOverview)
  }

  const openCompose = (member: CaptainTeamMember, kind: ComposeKind) => {
    setCompose({ member, kind })
    setComposeBody(kind === 'welcome' ? WELCOME_WA_TEXT : FOLLOW_UP_WA_TEXT)
    setComposeError('')
  }

  const submitCompose = async () => {
    if (!compose) return
    if (!composeBody.trim()) {
      setComposeError('Write a message before sending.')
      return
    }
    setComposeBusy(true)
    setComposeError('')
    setMemberActionId(compose.member.id)
    try {
      const result =
        compose.kind === 'welcome'
          ? await postTeamWelcome(compose.member.id, composeBody)
          : await postTeamFollowUp(compose.member.id, composeBody)
      if (result.whatsapp) openWhatsApp(result.whatsapp, composeBody.trim())
      setCompose(null)
      await refreshTeamAndOverview()
      setInbox(null)
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined
      setComposeError(message || (compose.kind === 'welcome' ? 'Could not send welcome' : 'Could not send follow-up'))
    } finally {
      setComposeBusy(false)
      setMemberActionId(null)
    }
  }

  const openThread = async (memberId: string, memberName: string) => {
    setTab('messages')
    setThreadMemberId(memberId)
    setThreadMemberName(memberName)
    setThreadMessages(null)
    setThreadError('')
    setThreadBody('')
    try {
      const data = await getTeamMessages(memberId)
      setThreadMessages(data.messages)
      setThreadMemberName(data.member.name)
    } catch {
      setThreadMessages([])
      setThreadError('Could not load messages')
    }
  }

  const sendThreadReply = async () => {
    if (!threadMemberId || !threadBody.trim()) return
    setThreadBusy(true)
    setThreadError('')
    try {
      const { message } = await postTeamMessage(threadMemberId, threadBody)
      setThreadMessages((prev) => [...(prev ?? []), message])
      setThreadBody('')
      setInbox(null)
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined
      setThreadError(message || 'Could not send message')
    } finally {
      setThreadBusy(false)
    }
  }

  const backToInbox = () => {
    setThreadMemberId(null)
    setThreadMessages(null)
    setThreadBody('')
    setThreadError('')
    setInbox(null)
  }

  const zoneLink = qr?.zone.link ?? (profile ? buildReferralLink(profile.zone.referral_code) : '')
  const personalCode = qr?.personal.code ?? profile?.referral_code ?? ''
  const personalLink = qr?.personal.link ?? (personalCode ? buildReferralLink(personalCode) : '')

  const copyLink = async (kind: 'zone' | 'personal', link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(kind)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      /* clipboard unavailable */
    }
  }

  const zoneWhatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Join me at TRFC - Kenya's fitness and wellness community! Sign up with our ${profile?.zone.name ?? ''} zone link: ${zoneLink}`
  )}`
  const personalWhatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Join me at TRFC - Kenya's fitness and wellness community! Sign up with my captain link and I'll be your captain: ${personalLink}`
  )}`

  const totalPages = commissions ? Math.max(1, Math.ceil(commissions.total / PAGE_SIZE)) : 1
  const activeCaptains = Math.max(1, profile?.stats.active_captains ?? 1)

  return (
    <>
      <MemberPageHeader
        title="CAPTAIN"
        highlight="DASHBOARD"
        actions={
          <Link
            to="/dashboard/captain/scan"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-cta text-cta-ink font-barlow-condensed font-bold text-sm tracking-widest uppercase no-underline"
          >
            <ScanLine size={14} /> Scan members
          </Link>
        }
        subtitle={
          profile && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-accent/15 light:bg-accent-light/15 border border-accent/30 light:border-accent-light/30 text-accent light:text-accent-light font-barlow-condensed font-bold text-xs tracking-widest uppercase">
                <MapPin size={12} /> {profile.zone.name} · {profile.zone.code}
              </span>
              {profile.zone.is_lead && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-accent/15 light:bg-accent-light/15 border border-accent/30 light:border-accent-light/30 text-accent light:text-accent-light font-barlow-condensed font-bold text-xs tracking-widest uppercase">
                  <Crown size={12} /> Lead captain
                </span>
              )}
              <span>
                You earn {formatRate(profile.commission_rate ?? profile.zone.commission_rate)} on shop purchases by members who chose you
              </span>
            </div>
          )
        }
      />

      <div className="space-y-8">
        {loading && (
          <div className="flex justify-center py-16">
            <Loader className="w-10 h-10 animate-spin text-accent light:text-accent-light" />
          </div>
        )}
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 p-4 flex gap-3 text-red-300 text-sm">
            <AlertCircle size={18} /> {error}
          </div>
        )}

        {profile && (
          <>
            {overview && <ZoneOverviewCard overview={overview} zoneName={profile.zone.name} />}
            {points && (
              <div className={`${cardSurface} p-4 text-sm space-y-3`}>
                <h3 className="font-semibold">Captain points</h3>
                <p>
                  This month ({points.month}):{' '}
                  <strong>{points.monthScore}</strong>
                  {' / '}
                  <span className="text-fog light:text-fog-light">{points.line} safe line</span>
                  {points.monthScore < points.line && (
                    <span className="text-amber-400"> · below line</span>
                  )}
                </p>
                <p>
                  Lifetime total: <strong>{points.total}</strong>
                </p>
                {points.saturdayBonus && (
                  <p>
                    Saturday bonus this month: <strong>{points.saturdayBonus.qualified}</strong> of{' '}
                    {points.saturdayBonus.members} members attended 3 Saturdays
                    {' · '}
                    target {points.saturdayBonus.targetPercent}%
                    {points.saturdayBonus.awarded
                      ? ' · awarded'
                      : points.saturdayBonus.met
                        ? ' · on track, paid at month close'
                        : ''}
                  </p>
                )}
                {points.ladder && (
                  <>
                    <p>
                      Shop share: <strong>{formatRate(points.ladder.share)}</strong>
                      {points.ladder.nextShare != null && (
                        <>
                          {' · '}
                          {points.ladder.pointsToNextRaise} pts to {formatRate(points.ladder.nextShare)}
                        </>
                      )}
                    </p>
                    <p>
                      Ladder total: <strong>{points.ladder.ladderTotal}</strong>
                      {' · '}
                      {points.ladder.daysLeft} day{points.ladder.daysLeft === 1 ? '' : 's'} left this month
                    </p>
                    {points.ladder.latestClosed && points.ladder.latestClosed.outcome !== 'safe' && (
                      <p className="text-amber-400">
                        Last closed month ({points.ladder.latestClosed.month}): {points.ladder.latestClosed.outcome}
                      </p>
                    )}
                  </>
                )}
                {points.recent.length > 0 ? (
                  <ul className="space-y-1 max-h-48 overflow-y-auto text-fog light:text-fog-light">
                    {points.recent.slice(0, 12).map((row) => (
                      <li key={row.id} className="flex justify-between gap-3">
                        <span className="truncate">
                          {row.kind}
                          {row.note ? ` — ${row.note}` : ''}
                        </span>
                        <span className={row.points < 0 ? 'text-red-400' : 'text-emerald-400'}>
                          {row.points > 0 ? '+' : ''}
                          {row.points}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-fog light:text-fog-light">Points appear as you earn them.</p>
                )}
              </div>
            )}
            {leaderboard && (
              <div className={`${cardSurface} p-4 text-sm space-y-4`}>
                <h3 className="font-semibold">Leaderboard</h3>
                <p className="text-fog light:text-fog-light">
                  Captains on your current share ({formatRate(leaderboard.share)}). Monthly score is this Nairobi
                  month; season total starts in December 2026.
                  {leaderboard.monthPlace != null && (
                    <>
                      {' '}
                      You are place <strong>{leaderboard.monthPlace}</strong> this month
                      {leaderboard.seasonPlace != null && (
                        <>
                          {' '}
                          and place <strong>{leaderboard.seasonPlace}</strong> for the season
                        </>
                      )}
                      .
                    </>
                  )}
                </p>
                {leaderboard.practice && (
                  <p className="text-amber-400">
                    This month is a practice board. Captain of the Month bonuses start with the January 2027 close.
                  </p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="font-medium">This month ({leaderboard.month})</h4>
                    {leaderboard.monthBoard.length === 0 ? (
                      <p className="text-fog light:text-fog-light">No captains on this share yet.</p>
                    ) : (
                      <ol className="space-y-1">
                        {leaderboard.monthBoard.map((row) => (
                          <li
                            key={`month-${row.captainId}`}
                            className={`flex justify-between gap-3 ${
                              row.captainId === profile.user_id ? 'font-semibold text-accent light:text-accent-light' : ''
                            }`}
                          >
                            <span>
                              {row.monthPlace}. {row.name}
                              {row.captainId === profile.user_id ? ' (you)' : ''}
                            </span>
                            <span>{row.monthScore}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                  <div className="space-y-2">
                    <h4 className="font-medium">Season</h4>
                    {leaderboard.seasonBoard.length === 0 ? (
                      <p className="text-fog light:text-fog-light">No captains on this share yet.</p>
                    ) : (
                      <ol className="space-y-1">
                        {leaderboard.seasonBoard.map((row) => (
                          <li
                            key={`season-${row.captainId}`}
                            className={`flex justify-between gap-3 ${
                              row.captainId === profile.user_id ? 'font-semibold text-accent light:text-accent-light' : ''
                            }`}
                          >
                            <span>
                              {row.seasonPlace}. {row.name}
                              {row.captainId === profile.user_id ? ' (you)' : ''}
                            </span>
                            <span>{row.seasonTotal}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
                {leaderboard.lastClosedMonth && (
                  <div className="space-y-1">
                    <h4 className="font-medium">Captain of the Month ({leaderboard.lastClosedMonth})</h4>
                    {leaderboard.lastCotm.length === 0 ? (
                      <p className="text-fog light:text-fog-light">
                        {leaderboard.lastClosedMonth < '2027-01'
                          ? 'Practice month, no Captain of the Month bonus.'
                          : 'No Captain of the Month awards for that close.'}
                      </p>
                    ) : (
                      <ul className="space-y-1">
                        {leaderboard.lastCotm.map((row, index) => (
                          <li key={String(row.id ?? index)}>
                            Place {String(row.place)} · {String(row.captain_name ?? row.captain_id)} · +
                            {String(row.points)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
            {scorecard && (
              <div className={`${cardSurface} p-4 text-sm space-y-2`}>
                <h3 className="font-semibold">Zone scorecard (CotY)</h3>
                {scorecard.scores[0] ? (
                  <p>
                    Latest ({scorecard.scores[0].month}): total{' '}
                    <strong>{Number(scorecard.scores[0].total).toFixed(1)}</strong>
                    {' · '}attendance {Number(scorecard.scores[0].attendance_growth).toFixed(0)}
                    {' · '}new members {Number(scorecard.scores[0].new_members).toFixed(0)}
                    {' · '}feedback {Number(scorecard.scores[0].feedback).toFixed(0)}
                    {' · '}clean {Number(scorecard.scores[0].clean_scans).toFixed(0)}
                  </p>
                ) : (
                  <p className="text-fog light:text-fog-light">Scores appear after each month closes.</p>
                )}
                {scorecard.cotyAverage != null && (
                  <p>Your Jan–Jul average: <strong>{scorecard.cotyAverage}</strong></p>
                )}
                {scorecard.captainOfTheYear && (
                  <p className="text-fog light:text-fog-light">
                    CotY preview: {scorecard.captainOfTheYear.zoneName} ({scorecard.captainOfTheYear.avg})
                  </p>
                )}
              </div>
            )}

            <CaptainPhotoCard
              name={profile.name.trim().split(/\s+/)[0] || 'Captain'}
              photoUrl={profile.photo_url}
              onChanged={(photoUrl) => setProfile((p) => (p ? { ...p, photo_url: photoUrl } : p))}
            />

            <div className={`${cardSurface} p-6 grid gap-6 md:grid-cols-[1fr_auto] items-center`}>
              <div className="min-w-0">
                <h2 className="font-barlow-condensed font-bold text-xl tracking-tighter mb-1">Your zone&apos;s referral link</h2>
                <p className="text-sm text-fog light:text-fog-light mb-4">
                  Every captain in {profile.zone.name} shares this link. Everyone who signs up with it joins the zone and
                  chooses their captain. Shop commission goes to whoever they choose. Event profit share goes to the zone
                  and is paid by how many of each captain&apos;s members&apos; tickets were used
                  {activeCaptains > 1 ? ` (among ${activeCaptains} active captains)` : ''}.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    readOnly
                    value={zoneLink}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2.5 text-sm text-chalk light:text-chalk-light"
                    aria-label="Zone referral link"
                  />
                  <button
                    type="button"
                    onClick={() => void copyLink('zone', zoneLink)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-cta text-cta-ink font-barlow-condensed font-bold text-sm tracking-widest uppercase"
                  >
                    {copied === 'zone' ? <Check size={14} /> : <Copy size={14} />} {copied === 'zone' ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={zoneWhatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-barlow-condensed font-bold text-sm tracking-widest uppercase no-underline"
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </a>
                </div>
                <p className="mt-3 text-xs text-fog light:text-fog-light">
                  Zone referral code:{' '}
                  <strong className="text-chalk light:text-chalk-light tracking-wider">{profile.zone.referral_code}</strong>
                </p>
              </div>
              {qr?.zone && (
                <div className="flex flex-col items-center gap-2">
                  <img src={qr.zone.dataUrl} alt="Zone referral QR code" className="w-36 h-36 bg-white p-1" />
                  <a
                    href={qr.zone.dataUrl}
                    download={`trfc-referral-${profile.zone.referral_code}.png`}
                    className="inline-flex items-center gap-1.5 text-xs text-accent light:text-accent-light no-underline hover:underline"
                  >
                    <Download size={12} /> Download QR
                  </a>
                </div>
              )}
            </div>

            <div className={`${cardSurface} p-6 grid gap-6 md:grid-cols-[1fr_auto] items-center`}>
              <div className="min-w-0">
                <h2 className="font-barlow-condensed font-bold text-xl tracking-tighter mb-1">Your personal referral link</h2>
                <p className="text-sm text-fog light:text-fog-light mb-4">
                  Share this when you want people to join {profile.zone.name} <em>and</em> choose you as their captain. You
                  earn shop commission on their purchases, and their used event tickets count toward your share of the
                  zone&apos;s event profit.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    readOnly
                    value={personalLink}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2.5 text-sm text-chalk light:text-chalk-light"
                    aria-label="Personal referral link"
                  />
                  <button
                    type="button"
                    onClick={() => void copyLink('personal', personalLink)}
                    disabled={!personalLink}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-cta text-cta-ink font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
                  >
                    {copied === 'personal' ? <Check size={14} /> : <Copy size={14} />}{' '}
                    {copied === 'personal' ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={personalWhatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-barlow-condensed font-bold text-sm tracking-widest uppercase no-underline"
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </a>
                </div>
                {personalCode && (
                  <p className="mt-3 text-xs text-fog light:text-fog-light">
                    Your code: <strong className="text-chalk light:text-chalk-light tracking-wider">{personalCode}</strong>
                  </p>
                )}
              </div>
              {qr?.personal && (
                <div className="flex flex-col items-center gap-2">
                  <img src={qr.personal.dataUrl} alt="Personal referral QR code" className="w-36 h-36 bg-white p-1" />
                  <a
                    href={qr.personal.dataUrl}
                    download={`trfc-referral-${qr.personal.code}.png`}
                    className="inline-flex items-center gap-1.5 text-xs text-accent light:text-accent-light no-underline hover:underline"
                  >
                    <Download size={12} /> Download QR
                  </a>
                </div>
              )}
            </div>

            {linkStats && <LinkStatsCard stats={linkStats} />}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatTile label="Members who chose you" value={profile.stats.team_members ?? 0} icon={UsersRound} />
              <StatTile label="Zone referrals" value={profile.stats.referred_customers} icon={Users} />
              <StatTile label="Your pending" value={formatKes(profile.stats.my_pending_amount ?? 0)} icon={Clock} />
              <StatTile label="Your approved" value={formatKes(profile.stats.my_approved_amount ?? 0)} icon={BadgeCheck} />
              <StatTile label="Zone shares pending" value={formatKes(profile.stats.zone_pending_amount ?? 0)} icon={TrendingUp} />
              <StatTile
                label="Zone approved (total)"
                value={formatKes(profile.stats.zone_approved_amount ?? 0)}
                icon={BadgeCheck}
              />
              <StatTile label="Zone paid out" value={formatKes(profile.stats.zone_paid_amount ?? 0)} icon={Wallet} />
              <StatTile label="Paid to you" value={formatKes(profile.stats.my_paid_amount ?? 0)} icon={Wallet} />
            </div>
            <p className="-mt-4 text-xs text-fog light:text-fog-light">
              Your own commissions are paid to you in full. Zone event shares are paid by how many of your members&apos;
              tickets were used at the event
              {activeCaptains > 1 ? ` (among the zone's ${activeCaptains} active captains)` : ''}.
            </p>

            <div>
              <DashboardTabs tabs={TAB_LABELS} active={tab} onChange={setTab} comingSoon={COMING_SOON_TABS} />

              {tabLoading && (
                <div className="flex justify-center py-10">
                  <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
                </div>
              )}

              {!tabLoading && tab === 'commissions' && commissions && (
                <div className="space-y-4">
                  <div className="flex justify-end">
                    <select
                      value={commissionStatus}
                      onChange={(e) => {
                        setCommissionStatus(e.target.value as CommissionStatus | '')
                        setCommissionPage(1)
                      }}
                      className="bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm text-chalk light:text-chalk-light"
                      aria-label="Filter by status"
                    >
                      <option value="">All statuses</option>
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="paid">Paid</option>
                      <option value="reversed">Reversed</option>
                    </select>
                  </div>
                  {commissions.commissions.length === 0 ? (
                    <p className="text-center py-10 text-fog light:text-fog-light">
                      No commissions yet. Share the zone link and look after your members to start earning.
                    </p>
                  ) : (
                    commissions.commissions.map((c) => (
                      <div key={c.id} className={`${cardSurface} p-4 flex flex-wrap justify-between gap-3 items-center`}>
                        <div>
                          <p className="font-barlow-condensed font-bold text-lg">
                            {SOURCE_LABELS[c.source_type]}
                            <span className="ml-2 text-xs font-normal text-fog light:text-fog-light">
                              {c.kind === 'zone' ? 'Zone share' : 'Yours'}
                            </span>
                          </p>
                          <p className="text-sm text-fog light:text-fog-light">
                            {c.source_type === 'event_share'
                              ? `${c.event_title ?? 'Event'} · ${formatDate(c.created_at)} · ${c.used_tickets ?? 0} used referral ticket${
                                  c.used_tickets === 1 ? '' : 's'
                                }`
                              : c.source_type === 'event_host'
                                ? `${c.event_title ?? 'Event'} · ${formatDate(c.created_at)} · host share`
                                : `${c.customer_name} · ${formatDate(c.created_at)} · ${formatKes(c.base_amount)} purchase`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bebas text-2xl text-accent light:text-accent-light">{formatKes(c.amount)}</p>
                          {c.kind === 'zone' && (c.status === 'pending' || c.status === 'approved') && (
                            <p className="text-xs text-fog light:text-fog-light">
                              Zone total — your cut depends on your members&apos; used tickets
                            </p>
                          )}
                          <span className={`inline-block px-2.5 py-0.5 text-xs font-bold uppercase ${COMMISSION_STATUS_STYLES[c.status]}`}>
                            {c.status}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                  {totalPages > 1 && (
                    <div className="flex justify-center items-center gap-3 text-sm">
                      <button
                        type="button"
                        disabled={commissionPage <= 1}
                        onClick={() => setCommissionPage((p) => p - 1)}
                        className="px-3 py-1.5 border border-white/10 light:border-black/10 disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <span className="text-fog light:text-fog-light">
                        Page {commissionPage} of {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={commissionPage >= totalPages}
                        onClick={() => setCommissionPage((p) => p + 1)}
                        className="px-3 py-1.5 border border-white/10 light:border-black/10 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!tabLoading && tab === 'referrals' && referrals && (
                <div className="space-y-3">
                  {referrals.length === 0 ? (
                    <p className="text-center py-10 text-fog light:text-fog-light">No one has signed up with the zone link yet.</p>
                  ) : (
                    referrals.map((r) => (
                      <div key={r.id} className={`${cardSurface} p-4 flex flex-wrap justify-between gap-3 items-center`}>
                        <div>
                          <p className="font-barlow-condensed font-bold text-lg">{r.name}</p>
                          <p className="text-sm text-fog light:text-fog-light">Joined {formatDate(r.referred_at)}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'team' && (
                <div className="space-y-3">
                  <p className="text-sm text-fog light:text-fog-light">
                    Members in your zone and members who chose you. Follow up with them through the TRFC app. You see a WhatsApp
                    button only while that member has turned it on for you, and it must never be used for promotions. Copying
                    or exporting the list is recorded.
                  </p>
                  <div className="flex flex-wrap gap-2 items-center">
                    <label className="relative flex-1 min-w-[12rem]">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fog light:text-fog-light" />
                      <input
                        type="search"
                        value={teamSearch}
                        onChange={(e) => setTeamSearch(e.target.value)}
                        placeholder="Search by name"
                        aria-label="Search members by name"
                        className="w-full bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 pl-9 pr-3 py-2 text-sm text-chalk light:text-chalk-light"
                      />
                    </label>
                    <select
                      value={teamStatus}
                      onChange={(e) => setTeamStatus(e.target.value as MemberStatus | '')}
                      className="bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm text-chalk light:text-chalk-light"
                      aria-label="Filter by status"
                    >
                      <option value="">All statuses</option>
                      {MEMBER_STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={teamAction !== ''}
                      onClick={() => void runTeamExport('copy')}
                      className="inline-flex items-center gap-2 px-3 py-2 border border-white/10 light:border-black/10 font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
                    >
                      <Copy size={14} /> Copy list
                    </button>
                    <button
                      type="button"
                      disabled={teamAction !== ''}
                      onClick={() => void runTeamExport('export')}
                      className="inline-flex items-center gap-2 px-3 py-2 border border-white/10 light:border-black/10 font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
                    >
                      <Download size={14} /> Export CSV
                    </button>
                  </div>
                  {teamNotice && <p className="text-xs text-fog light:text-fog-light">{teamNotice}</p>}
                  {team === null ? (
                    <div className="flex justify-center py-10">
                      <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
                    </div>
                  ) : team.length === 0 ? (
                    <p className="text-center py-10 text-fog light:text-fog-light">
                      {teamQuery || teamStatus ? 'No members match these filters.' : 'No team members yet.'}
                    </p>
                  ) : (
                    team.map((member) => (
                      <div key={member.id} className={`${cardSurface} p-4 flex flex-wrap justify-between gap-3 items-start`}>
                        <div className="min-w-0 space-y-1">
                          <p className="font-barlow-condensed font-bold text-lg flex flex-wrap items-center gap-2">
                            {member.name}
                            <span
                              className={`inline-block px-2 py-0.5 text-xs font-barlow-condensed font-bold tracking-widest uppercase border ${
                                STATUS_BADGE_STYLES[member.status]
                              }`}
                            >
                              {statusLabel(member.status, member.missed_saturdays)}
                            </span>
                          </p>
                          <p className="text-sm text-fog light:text-fog-light">
                            {member.zone ?? 'No zone'} · Joined {formatDate(member.joined_at)} · {member.saturdays_attended} Saturday
                            {member.saturdays_attended === 1 ? '' : 's'} · Last seen{' '}
                            {member.last_seen ? formatDate(member.last_seen) : 'never'}
                          </p>
                          {member.excused_until && (
                            <p className="text-sm text-sky-300 light:text-sky-700">
                              Excused until {formatDate(member.excused_until)} — Saturday misses are paused.
                            </p>
                          )}
                          {member.status === 'pending_removal' && (
                            <p className="text-sm text-red-300 light:text-red-700">
                              Head Coach will decide on removal. Keep following up. If they are removed, take them
                              off WhatsApp yourself.
                            </p>
                          )}
                          {member.programs.length > 0 && (
                            <ul className="text-sm text-fog light:text-fog-light">
                              {member.programs.map((p) => (
                                <li key={p.program}>
                                  {coreProgramName(p.program)}: {p.sessions_done} session{p.sessions_done === 1 ? '' : 's'} done,{' '}
                                  {p.weeks_checked_in} week{p.weeks_checked_in === 1 ? '' : 's'} checked in
                                  {p.status !== 'active' ? ` (${p.status})` : ''}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <span
                            className={`inline-block px-2.5 py-1 text-xs font-barlow-condensed font-bold tracking-widest uppercase border ${
                              member.is_my_member
                                ? 'bg-accent/15 light:bg-accent-light/15 border-accent/30 light:border-accent-light/30 text-accent light:text-accent-light'
                                : 'bg-white/5 light:bg-black/5 border-white/10 light:border-black/10 text-fog light:text-fog-light'
                            }`}
                          >
                            {member.is_my_member ? 'Chose you' : member.joined_via === 'zone_link' ? 'Joined with zone link' : 'In your zone'}
                          </span>
                          {member.can_welcome && (
                            <button
                              type="button"
                              disabled={memberActionId === member.id || composeBusy}
                              onClick={() => openCompose(member, 'welcome')}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-barlow-condensed font-bold tracking-widest uppercase disabled:opacity-50 ${
                                member.status === 'new'
                                  ? 'bg-cta text-cta-ink'
                                  : 'border border-white/10 light:border-black/10 text-chalk light:text-chalk-light'
                              }`}
                            >
                              Welcome
                            </button>
                          )}
                          {member.can_follow_up && (
                            <button
                              type="button"
                              disabled={memberActionId === member.id || composeBusy}
                              onClick={() => openCompose(member, 'follow_up')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-amber-500/40 text-amber-200 light:text-amber-800 text-xs font-barlow-condensed font-bold tracking-widest uppercase disabled:opacity-50"
                            >
                              Follow up{member.follow_up_count > 0 ? ` (${member.follow_up_count})` : ''}
                            </button>
                          )}
                          {member.can_excuse && (
                            <button
                              type="button"
                              disabled={memberActionId === member.id || excuseBusy}
                              onClick={() => {
                                setExcuseMember(member)
                                setExcuseReason('')
                                setExcuseError('')
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-sky-500/40 text-sky-200 light:text-sky-800 text-xs font-barlow-condensed font-bold tracking-widest uppercase disabled:opacity-50"
                            >
                              Excuse
                            </button>
                          )}
                          {member.is_my_member && (
                            <button
                              type="button"
                              onClick={() => void openThread(member.id, member.name)}
                              className="inline-flex items-center gap-1.5 text-sm text-accent light:text-accent-light"
                            >
                              Message
                            </button>
                          )}
                          {member.whatsapp && (
                            <a
                              href={`https://wa.me/${member.whatsapp.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-sm text-accent light:text-accent-light no-underline hover:underline"
                            >
                              <MessageCircle size={14} /> WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {!tabLoading && tab === 'messages' && (
                <div className="space-y-3">
                  {threadMemberId ? (
                    <>
                      <button
                        type="button"
                        onClick={backToInbox}
                        className="text-sm text-accent light:text-accent-light"
                      >
                        ← Back to inbox
                      </button>
                      <h3 className="font-barlow-condensed font-bold text-lg">{threadMemberName}</h3>
                      {threadMessages === null ? (
                        <div className="flex justify-center py-10">
                          <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
                        </div>
                      ) : (
                        <>
                          {threadMessages.length === 0 ? (
                            <p className="text-center py-6 text-fog light:text-fog-light">No messages yet. Say hello below.</p>
                          ) : (
                            <ul className="m-0 p-0 list-none space-y-3 max-h-96 overflow-y-auto">
                              {threadMessages.map((m) => (
                                <li
                                  key={m.id}
                                  className={`${cardSurface} p-3 ${m.mine ? 'ml-6' : 'mr-6'}`}
                                >
                                  <div className="text-xs uppercase tracking-widest text-fog light:text-fog-light">
                                    {m.mine ? 'You' : threadMemberName} · {new Date(m.createdAt).toLocaleString()}
                                    {m.kind !== 'message' && (
                                      <span className="ml-2 normal-case tracking-normal opacity-80">{m.kind}</span>
                                    )}
                                  </div>
                                  <p className="m-0 mt-1 text-sm whitespace-pre-wrap">{m.body}</p>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="space-y-2">
                            <textarea
                              value={threadBody}
                              onChange={(e) => setThreadBody(e.target.value)}
                              rows={3}
                              placeholder="Write a message"
                              className="w-full bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm text-chalk light:text-chalk-light"
                            />
                            {threadError && <p className="text-xs text-red-300 light:text-red-700">{threadError}</p>}
                            <button
                              type="button"
                              disabled={threadBusy || !threadBody.trim()}
                              onClick={() => void sendThreadReply()}
                              className="px-4 py-2 bg-cta text-cta-ink font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
                            >
                              {threadBusy ? 'Sending…' : 'Send'}
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  ) : inbox === null ? (
                    <div className="flex justify-center py-10">
                      <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
                    </div>
                  ) : inbox.length === 0 ? (
                    <p className="text-center py-10 text-fog light:text-fog-light">
                      No conversations yet. Welcome or follow up with a team member to start one.
                    </p>
                  ) : (
                    inbox.map((item) => (
                      <button
                        key={item.conversationId}
                        type="button"
                        onClick={() => void openThread(item.memberId, item.memberName)}
                        className={`${cardSurface} p-4 w-full text-left flex flex-wrap justify-between gap-3`}
                      >
                        <div className="min-w-0">
                          <p className="font-barlow-condensed font-bold text-lg">
                            {item.memberName}
                            {item.unreadCount > 0 && (
                              <span className="ml-2 text-xs text-accent light:text-accent-light">
                                {item.unreadCount} new
                              </span>
                            )}
                          </p>
                          <p className="text-sm text-fog light:text-fog-light truncate">
                            {item.lastMessagePreview || 'No messages'}
                          </p>
                        </div>
                        <span className="text-xs text-fog light:text-fog-light">
                          {new Date(item.lastMessageAt).toLocaleDateString()}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {!tabLoading && tab === 'payouts' && payouts && (
                <div className="space-y-3">
                  {payouts.length === 0 ? (
                    <p className="text-center py-10 text-fog light:text-fog-light">
                      No payouts yet. Your approved commissions are paid to you in full, and zone event shares are paid
                      by how many of your members&apos; tickets were used. Payments go to your M-Pesa
                      {profile.payout_phone ? ` (${profile.payout_phone})` : ''}.
                    </p>
                  ) : (
                    payouts.map((p) => (
                      <div key={p.id} className={`${cardSurface} p-4 flex flex-wrap justify-between gap-3 items-center`}>
                        <div>
                          <p className="font-barlow-condensed font-bold text-lg">
                            {p.my_amount !== null ? `You got ${formatKes(p.my_amount)}` : 'Not shared with you'}
                          </p>
                          <p className="text-sm text-fog light:text-fog-light">
                            {formatDate(p.paid_at)} ·{' '}
                            {p.personal
                              ? 'Your commissions'
                              : `Zone got ${formatKes(p.amount)}${
                                  p.captain_count > 0 ? `, split by ${p.captain_count} captain${p.captain_count === 1 ? '' : 's'}` : ''
                                }`}
                            {' · '}
                            {p.commission_count} commission{p.commission_count === 1 ? '' : 's'}
                            {p.note ? ` · ${p.note}` : ''}
                          </p>
                        </div>
                        <span className="text-sm font-mono text-chalk light:text-chalk-light">{p.my_receipt || '—'}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
              {tab === 'reports' && <CaptainReportsPanel />}
              {tab === 'posts' && <CaptainPostsPanel />}
              {tab === 'social' && <CaptainSocialPanel />}
              {tab === 'issues' && <CaptainIssuesPanel />}
              {!tabLoading && tab === 'events' && captainEvents && (
                <div className="space-y-3">
                  <p className="text-sm text-fog light:text-fog-light">
                    Your paid sales, own-seat discount, and sales still needed. Costs and the planner stay with admin.
                  </p>
                  {captainEvents.length === 0 ? (
                    <p className="text-center py-10 text-fog light:text-fog-light">No published paid events yet.</p>
                  ) : (
                    captainEvents.map((ev) => (
                      <div key={ev.eventId} className={`${cardSurface} p-4`}>
                        <p className="font-barlow-condensed font-bold text-lg">{ev.title}</p>
                        <p className="text-sm text-fog light:text-fog-light">
                          {formatDate(ev.eventDate)} · {ev.sales} sales · {ev.percentOff}% off your seat
                          {ev.salesStillNeeded > 0
                            ? ` · ${ev.salesStillNeeded} still needed for free`
                            : ' · free ticket earned'}
                        </p>
                        {ev.nextLevel && (
                          <p className="text-sm text-fog light:text-fog-light mt-1">
                            Next points level at {ev.nextLevel.salesNeeded} sales · {ev.nextLevel.salesRemaining} remaining
                          </p>
                        )}
                        {ev.closed && <p className="text-xs text-fog light:text-fog-light mt-1">Ticket-target points have been awarded.</p>}
                      </div>
                    ))
                  )}
                </div>
              )}
              {!tabLoading && tab === 'attendance' && attendanceEvents && (
                <div className="space-y-3">
                  <p className="text-sm text-fog light:text-fog-light">
                    Events in your zone. After an event, confirm the scan list; anyone who came but wasn't scanned can be
                    marked present for 48 hours.
                  </p>
                  {attendanceEvents.length === 0 ? (
                    <p className="text-center py-10 text-fog light:text-fog-light">No recent events in your zone.</p>
                  ) : (
                    attendanceEvents.map((ev) => (
                      <div key={ev.id} className={`${cardSurface} p-4 flex flex-wrap justify-between gap-3 items-center`}>
                        <div>
                          <p className="font-barlow-condensed font-bold text-lg">{ev.title}</p>
                          <p className="text-sm text-fog light:text-fog-light">
                            {formatDate(ev.event_date)} · {ev.scanned}/{ev.paid} scanned
                            {ev.cancelled_at
                              ? ' · Cancelled by TRFC'
                              : ev.scan_list_confirmed_at
                                ? ` · Confirmed · ${ev.no_shows} no-show${ev.no_shows === 1 ? '' : 's'}`
                                : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setScanEventId(ev.id)}
                          className="inline-flex items-center gap-2 px-4 py-2 border border-white/10 light:border-black/10 font-barlow-condensed font-bold text-sm tracking-widest uppercase"
                        >
                          <ClipboardCheck size={14} /> Scan list
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {scanEventId && (
        <ScanListPanel
          eventId={scanEventId}
          tone="member"
          onClose={() => setScanEventId(null)}
          onChanged={() => getAttendanceEvents().then(setAttendanceEvents).catch(() => undefined)}
        />
      )}
      {excuseMember && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <div className={`${cardSurface} w-full max-w-md p-5 space-y-4`}>
            <h3 className="font-barlow-condensed font-bold text-xl tracking-tight">
              Excuse · {excuseMember.name}
            </h3>
            <p className="text-sm text-fog light:text-fog-light">
              Pauses Saturday misses for up to 4 weeks. They stay on your team.
            </p>
            <textarea
              value={excuseReason}
              onChange={(e) => setExcuseReason(e.target.value)}
              rows={3}
              placeholder="Reason for the excuse"
              className="w-full bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm text-chalk light:text-chalk-light"
            />
            {excuseError && <p className="text-xs text-red-300 light:text-red-700">{excuseError}</p>}
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                disabled={excuseBusy}
                onClick={() => setExcuseMember(null)}
                className="px-4 py-2 border border-white/10 light:border-black/10 font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={excuseBusy}
                onClick={() => {
                  void (async () => {
                    if (!excuseReason.trim()) {
                      setExcuseError('Give a short reason.')
                      return
                    }
                    setExcuseBusy(true)
                    setExcuseError('')
                    try {
                      await postTeamExcuse(excuseMember.id, { reason: excuseReason.trim() })
                      setExcuseMember(null)
                      await refreshTeamAndOverview()
                    } catch (error) {
                      const message =
                        (error as { response?: { data?: { error?: string } } })?.response?.data?.error ||
                        'Could not save the excuse.'
                      setExcuseError(message)
                    } finally {
                      setExcuseBusy(false)
                    }
                  })()
                }}
                className="px-4 py-2 bg-cta text-cta-ink font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
              >
                {excuseBusy ? 'Saving…' : 'Save excuse'}
              </button>
            </div>
          </div>
        </div>
      )}
      {compose && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <div className={`${cardSurface} w-full max-w-md p-5 space-y-4`}>
            <h3 className="font-barlow-condensed font-bold text-xl tracking-tight">
              {compose.kind === 'welcome' ? 'Welcome' : 'Follow up'} · {compose.member.name}
            </h3>
            <p className="text-sm text-fog light:text-fog-light">
              Sends in the TRFC app. If they shared WhatsApp with you, WhatsApp opens with the same text.
            </p>
            <textarea
              value={composeBody}
              onChange={(e) => setComposeBody(e.target.value)}
              rows={4}
              className="w-full bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm text-chalk light:text-chalk-light"
            />
            {composeError && <p className="text-xs text-red-300 light:text-red-700">{composeError}</p>}
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                disabled={composeBusy}
                onClick={() => setCompose(null)}
                className="px-4 py-2 border border-white/10 light:border-black/10 font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={composeBusy}
                onClick={() => void submitCompose()}
                className="px-4 py-2 bg-cta text-cta-ink font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
              >
                {composeBusy ? 'Sending…' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function ZoneOverviewCard({ overview, zoneName }: { overview: CaptainZoneOverview; zoneName: string }) {
  const maxAttended = Math.max(1, ...overview.last_four_saturdays.map((s) => s.attended))
  return (
    <div className={`${cardSurface} p-6 space-y-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-barlow-condensed font-bold text-xl tracking-tighter">{zoneName} zone overview</h2>
        <p className="text-xs text-fog light:text-fog-light">
          {overview.new_count} new · {overview.active_count} active · {overview.at_risk_count} at risk ·{' '}
          {overview.flagged_count} flagged
          {overview.pending_removal_count ? ` · ${overview.pending_removal_count} pending removal` : ''}
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-[1fr_auto] items-end">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatTile
            label={`Members · +${overview.joined_this_week} this week`}
            value={overview.total_members}
            icon={Users}
          />
          <StatTile label="Joined with the zone link" value={overview.joined_via_link} icon={UserPlus} />
          <StatTile label="No captain yet" value={overview.no_captain_count} icon={UserX} />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-fog light:text-fog-light mb-2">Last four Saturdays</p>
          {overview.last_four_saturdays.length === 0 ? (
            <p className="text-sm text-fog light:text-fog-light">No Saturday runs yet.</p>
          ) : (
            <div className="flex items-end gap-3 h-28">
              {overview.last_four_saturdays.map((s) => (
                <div key={s.date} className="flex flex-col items-center justify-end gap-1 h-full w-12">
                  <span className="text-xs font-bold">{s.attended}</span>
                  <div
                    className="w-full bg-accent light:bg-accent-light"
                    style={{ height: `${Math.max(4, (s.attended / maxAttended) * 64)}px` }}
                    aria-hidden="true"
                  />
                  <span className="text-[10px] text-fog light:text-fog-light whitespace-nowrap">
                    {new Date(`${s.date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function LinkStatsCard({ stats }: { stats: CaptainLinkStats }) {
  const rows = [
    { label: `Last ${stats.days} days`, opened: stats.opened, finished: stats.finished },
    { label: 'All time', opened: stats.opened_total, finished: stats.finished_total },
  ]
  return (
    <div className={`${cardSurface} p-6`}>
      <h2 className="font-barlow-condensed font-bold text-xl tracking-tighter mb-1 flex items-center gap-2">
        <Link2 size={18} /> Zone link results
      </h2>
      <p className="text-sm text-fog light:text-fog-light mb-4">
        Opened counts each browser once a day. Finished counts people who signed up with the zone link.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label} className="border border-white/10 light:border-black/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-fog light:text-fog-light mb-2">{r.label}</p>
            <div className="flex gap-6">
              <div>
                <p className="font-bebas text-3xl">{r.opened}</p>
                <p className="text-xs text-fog light:text-fog-light">Opened</p>
              </div>
              <div>
                <p className="font-bebas text-3xl">{r.finished}</p>
                <p className="text-xs text-fog light:text-fog-light">Finished</p>
              </div>
              <div>
                <p className="font-bebas text-3xl text-accent light:text-accent-light">{percent(r.finished, r.opened)}</p>
                <p className="text-xs text-fog light:text-fog-light">Conversion</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
