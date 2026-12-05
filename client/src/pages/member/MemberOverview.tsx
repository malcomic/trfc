import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, Loader } from 'lucide-react'
import type { Event } from '../../types'
import { getEvents } from '../../api/events'
import { DASHBOARD_COPY } from '../../content/dashboard'
import { nairobiToday } from '../../utils/calendarGrid'
import { useMemberDashboard } from '../../context/MemberDashboardContext'
import WalletCard from '../../components/wallet/WalletCard'
import { isUpcoming } from '../../components/member/TicketRow'
import DashboardGreeting from '../../components/member/dashboard/DashboardGreeting'
import DashboardStats from '../../components/member/dashboard/DashboardStats'
import ProgramProgressCard from '../../components/member/dashboard/ProgramProgressCard'
import DecemberBonusesCard from '../../components/member/dashboard/DecemberBonusesCard'
import TicketsSummaryCard from '../../components/member/dashboard/TicketsSummaryCard'
import ComingUpList, { upcomingEvents } from '../../components/member/dashboard/ComingUpList'
import ExploreBanner from '../../components/member/dashboard/ExploreBanner'
import AnswersPromptCard from '../../components/member/dashboard/AnswersPromptCard'
import MemberPassCard from '../../components/member/dashboard/MemberPassCard'
import LiveQaCard from '../../components/member/membership/LiveQaCard'
import {
  BecomeMemberCard,
  MemberPerksCard,
  MemberPriceCard,
  PointsCard,
  RenewBanner,
  usePublicMembershipPrice,
} from '../../components/member/dashboard/MembershipCards'
import { renewalState } from '../../content/membership'
import WelcomeVideoModal from '../../components/member/dashboard/WelcomeVideoModal'
import ImportantAnnouncementBanner from '../../components/member/dashboard/ImportantAnnouncementBanner'
import { legacyTabPath } from '../../utils/legacyTabs'
import { getPageVideos, type PageVideo } from '../../api/pageVideos'
import { markWelcomeVideoWatched, recordWelcomeVideoShown } from '../../api/welcomeVideo'
import { getMyPoints } from '../../api/points'
import { buildReferralLink } from '../../utils/referral'
import InviteFriendSheet from '../../components/member/dashboard/InviteFriendSheet'
import {
  markInvitePromptDismissed,
  markInvitePromptShown,
  markInviteShared,
  shouldAutoOpenInvitePrompt,
} from '../../utils/invitePrompt'

export default function MemberOverview() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { data, loading, error, tickets, wallet, ticketValue, payable, openPayEvents, isMember, cancelTicket } =
    useMemberDashboard()
  const [events, setEvents] = useState<Event[] | null>(null)
  const [welcomeVideo, setWelcomeVideo] = useState<PageVideo | null>(null)
  const [openVideo, setOpenVideo] = useState<PageVideo | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteLink, setInviteLink] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const membershipPrice = usePublicMembershipPrice()
  const welcomeRequested = useRef(false)
  const welcomeDeferred = useRef(
    Boolean((location.state as { deferWelcomeAutoOpen?: boolean } | null)?.deferWelcomeAutoOpen)
  )
  const openInviteFromSuccess = useRef(
    Boolean((location.state as { openInvite?: boolean } | null)?.openInvite)
  )
  const inviteOpenHandled = useRef(false)
  const inviteTimerMs = useRef(0)
  const inviteLastTick = useRef<number | null>(null)
  // The dashboard provider clears location.state right after mount, so read it on the first render.
  const arrivedWithNotice = useRef(
    Boolean(
      (location.state as { notice?: string; joined?: string } | null)?.notice ||
        (location.state as { notice?: string; joined?: string } | null)?.joined ||
        searchParams.get('tab')
    )
  )

  useEffect(() => {
    getPageVideos('dashboard')
      .then((videos) => setWelcomeVideo(videos.dashboard_welcome ?? null))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!data || welcomeRequested.current || arrivedWithNotice.current || welcomeDeferred.current) return
    welcomeRequested.current = true
    recordWelcomeVideoShown()
      .then((result) => {
        if (result.show) setOpenVideo(result.video)
      })
      .catch(() => undefined)
  }, [data])

  const closeWelcomeVideo = useCallback(() => setOpenVideo(null), [])
  const welcomeWatched = useCallback(() => {
    markWelcomeVideoWatched().catch(() => undefined)
  }, [])

  const ensureInviteLink = useCallback(async () => {
    if (inviteLink) return inviteLink
    setInviteLoading(true)
    try {
      const points = await getMyPoints()
      const code = points.rewards.referralCode
      const built = buildReferralLink(code)
      setInviteLink(built)
      return built
    } catch {
      return ''
    } finally {
      setInviteLoading(false)
    }
  }, [inviteLink])

  const openInviteSheet = useCallback(async () => {
    const built = await ensureInviteLink()
    if (!built) return
    setInviteOpen(true)
  }, [ensureInviteLink])

  const closeInviteSheet = useCallback(() => {
    setInviteOpen(false)
    markInvitePromptDismissed()
  }, [])

  useEffect(() => {
    if (!data || inviteOpenHandled.current || !openInviteFromSuccess.current || Boolean(openVideo)) return
    inviteOpenHandled.current = true
    markInvitePromptShown()
    void openInviteSheet()
  }, [data, openVideo, openInviteSheet])

  useEffect(() => {
    if (!data || inviteOpen || Boolean(openVideo) || !shouldAutoOpenInvitePrompt()) {
      inviteLastTick.current = null
      return
    }

    const tick = () => {
      if (document.visibilityState !== 'visible') {
        inviteLastTick.current = null
        return
      }
      const now = Date.now()
      const last = inviteLastTick.current
      inviteLastTick.current = now
      if (last == null) return
      inviteTimerMs.current += now - last
      if (inviteTimerMs.current >= 60_000) {
        inviteTimerMs.current = 0
        inviteLastTick.current = null
        markInvitePromptShown(now)
        void openInviteSheet()
      }
    }

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') inviteLastTick.current = null
    }

    const interval = window.setInterval(tick, 500)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [data, inviteOpen, openVideo, openInviteSheet])

  useEffect(() => {
    if (!inviteOpen || !openVideo) return
    setInviteOpen(false)
  }, [inviteOpen, openVideo])

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (!tab) return
    navigate(legacyTabPath(tab) ?? '/dashboard', { replace: true, state: location.state })
  }, [searchParams, navigate, location.state])

  useEffect(() => {
    let cancelled = false
    getEvents()
      .then((list: Event[]) => {
        if (!cancelled) setEvents(upcomingEvents(Array.isArray(list) ? list : [], nairobiToday()))
      })
      .catch(() => {
        if (!cancelled) setEvents([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const upcomingTickets = useMemo(
    () =>
      tickets === null
        ? null
        : tickets
            .filter((t) => (t.payment_status === 'paid' || t.payment_status === 'reserved') && isUpcoming(t))
            .sort((a, b) => new Date(a.event_date!).getTime() - new Date(b.event_date!).getTime()),
    [tickets]
  )
  const nextTicket = upcomingTickets?.find((t) => t.payment_status === 'paid')
  const bookedEventIds = useMemo(() => new Set((upcomingTickets ?? []).map((t) => t.event_id)), [upcomingTickets])

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader className="w-10 h-10 animate-spin text-cta" />
      </div>
    )
  }
  if (error || !data) {
    return (
      <div className="bg-red-500/10 border border-red-500/20 p-4 flex gap-3 text-red-300 text-sm">
        <AlertCircle size={18} /> {error || 'Could not load your dashboard.'}
      </div>
    )
  }

  const statsCopy = DASHBOARD_COPY.stats

  return (
    <>
      <DashboardGreeting
        name={data.profile.name}
        membership={data.membership}
        onWatchWelcome={welcomeVideo ? () => setOpenVideo(welcomeVideo) : undefined}
      />
      <WelcomeVideoModal video={openVideo} onClose={closeWelcomeVideo} onWatched={welcomeWatched} />
      <InviteFriendSheet
        open={inviteOpen}
        link={inviteLink}
        loading={inviteLoading}
        onClose={closeInviteSheet}
        onShared={() => {
          markInviteShared()
          setInviteOpen(false)
        }}
      />

      <div className="space-y-6">
        <ImportantAnnouncementBanner />
        <div className="bg-ash light:bg-ash-light border border-mist light:border-mist-light rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="m-0 font-barlow-condensed font-bold tracking-widest uppercase text-fog light:text-fog-light">
              Invite a friend
            </p>
            <p className="m-0 mt-1 text-sm text-fog light:text-fog-light">
              Share your link. You get 10% wallet credit and your friend gets 2 extra weeks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              markInvitePromptShown()
              void openInviteSheet()
            }}
            className="min-h-[44px] px-4 rounded-full border border-gold/70 bg-[#fff4d8] text-[#6b4f13] font-semibold"
          >
            Invite
          </button>
        </div>
        <RenewBanner
          state={renewalState(data.membership)}
          until={data.membership.until}
          renewalUntil={data.membership.renewalUntil ?? null}
          renewalPrice={membershipPrice?.renewal ?? null}
        />
        <AnswersPromptCard />
        <div>
          <DashboardStats data={data} nextTicket={nextTicket} nextEvent={events?.[0]} isMember={isMember} />
          {data.stats.pending_payments > 0 && (
            <p className="text-sm text-fog light:text-fog-light mt-3">
              {statsCopy.pendingPayments(data.stats.pending_payments)}{' '}
              <Link to="/dashboard/payments" className="font-semibold text-chalk light:text-chalk-light underline underline-offset-4">
                {statsCopy.viewPayments}
              </Link>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <ProgramProgressCard />
            <DecemberBonusesCard />
            <TicketsSummaryCard tickets={upcomingTickets} onCancel={cancelTicket} />
            <ComingUpList events={events} bookedEventIds={bookedEventIds} />
          </div>
          <div className="space-y-6">
            <MemberPassCard
              userId={data.profile.id}
              member={isMember ? { founding: Boolean(data.membership.isFounding) } : null}
            />
            <WalletCard
              ticketValue={ticketValue}
              upcoming={wallet?.upcoming ?? 0}
              credits={wallet?.credits ?? []}
              creditDays={wallet?.creditDays ?? 60}
              payableCount={payable.length}
              onPayEvents={openPayEvents}
            />
            {isMember ? (
              <>
                <LiveQaCard hideWhenEmpty />
                <MemberPriceCard />
                <PointsCard />
              </>
            ) : (
              <BecomeMemberCard />
            )}
          </div>
        </div>

        {isMember && <MemberPerksCard />}
        <ExploreBanner />
      </div>
    </>
  )
}
