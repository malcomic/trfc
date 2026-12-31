import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  ScrollRestoration,
  useLocation,
} from 'react-router-dom'
import { useEffect, useRef } from 'react'
import PrivateRoute from './components/PrivateRoute'
import PublicLayout from './components/PublicLayout'
import AdminLayout from './components/AdminLayout'
import Home from './pages/Home'
import About from './pages/About'
import Events from './pages/Events'
import EventDetail from './pages/EventDetail'
import EventCheckout from './pages/EventCheckout'
import PrivateTicketLink from './pages/PrivateTicketLink'
import TicketConfirmation from './pages/TicketConfirmation'
import FindTickets from './pages/FindTickets'
import MedalDetail from './pages/MedalDetail'
import MedalCheckout from './pages/MedalCheckout'
import MedalConfirmation from './pages/MedalConfirmation'
import Medals from './pages/Medals'
import Shop from './pages/Shop'
import ShopCategory from './pages/ShopCategory'
import ProductDetail from './pages/ProductDetail'
import FlashSales from './pages/FlashSales'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import OrderConfirmation from './pages/OrderConfirmation'
import ReceiptVerify from './pages/ReceiptVerify'
import EquipmentHire from './pages/EquipmentHire'
import EquipmentCheckout from './pages/EquipmentCheckout'
import HireConfirmation from './pages/HireConfirmation'
import Register from './pages/Register'
import RegisterComplete from './pages/RegisterComplete'
import Join from './pages/Join'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import AdminLogin from './pages/AdminLogin'
import Gallery from './pages/Gallery'
import Programs from './pages/Programs'
import ProgramPage from './pages/ProgramPage'
import FindMyProgram from './pages/FindMyProgram'
import FinderFlow from './pages/FinderFlow'
import Testimonials from './pages/Testimonials'
import Contact from './pages/Contact'
import Privacy from './pages/Privacy'
import Terms from './pages/Terms'
import PrivacyApplicants from './pages/PrivacyApplicants'
import ConsentGate from './components/policy/ConsentGate'
import Partnerships from './pages/Partnerships'
import CoachHiring from './pages/CoachHiring'
import NotFound from './pages/NotFound'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminAnalytics from './pages/AdminAnalytics'
import AdminReports from './pages/AdminReports'
import AdminKpiDashboard from './pages/admin/AdminKpiDashboard'
import AdminEvents from './pages/admin/AdminEvents'
import AdminEventPlanner from './pages/admin/AdminEventPlanner'
import AdminProducts from './pages/admin/AdminProducts'
import AdminProductCategories from './pages/admin/AdminProductCategories'
import AdminFlashSales from './pages/admin/AdminFlashSales'
import AdminGallery from './pages/admin/AdminGallery'
import AdminPageVideos from './pages/admin/AdminPageVideos'
import AdminSiteImages from './pages/admin/AdminSiteImages'
import AdminOrders from './pages/admin/AdminOrders'
import AdminUsers from './pages/admin/AdminUsers'
import AdminTestimonials from './pages/admin/AdminTestimonials'
import AdminEquipment from './pages/admin/AdminEquipment'
import AdminTickets from './pages/admin/AdminTickets'
import AdminPartnerships from './pages/admin/AdminPartnerships'
import AdminSponsorshipTiers from './pages/admin/AdminSponsorshipTiers'
import AdminSignups from './pages/admin/AdminSignups'
import AdminFinderLeads from './pages/admin/AdminFinderLeads'
import AdminFinderFunnel from './pages/admin/AdminFinderFunnel'
import AdminReachOut from './pages/admin/AdminReachOut'
import AdminWallets from './pages/admin/AdminWallets'
import AdminMedals from './pages/admin/AdminMedals'
import AdminAppearance from './pages/admin/AdminAppearance'
import AdminScan from './pages/admin/AdminScan'
import AdminCaptains from './pages/admin/AdminCaptains'
import AdminCaptainPoints from './pages/admin/AdminCaptainPoints'
import AdminCaptainDuties from './pages/admin/AdminCaptainDuties'
import AdminCaptainMonthClose from './pages/admin/AdminCaptainMonthClose'
import AdminCaptainFlagged from './pages/admin/AdminCaptainFlagged'
import AdminCaptainIssues from './pages/admin/AdminCaptainIssues'
import AdminCaptainLeaderboard from './pages/admin/AdminCaptainLeaderboard'
import AdminRegions from './pages/admin/AdminRegions'
import AdminAnnouncements from './pages/admin/AdminAnnouncements'
import AdminPrograms from './pages/admin/AdminPrograms'
import AdminProgramEditor from './pages/admin/AdminProgramEditor'
import AdminProgramMembers from './pages/admin/AdminProgramMembers'
import AdminHiring from './pages/admin/AdminHiring'
import AdminCoaches from './pages/admin/AdminCoaches'
import AdminPainFlags from './pages/admin/AdminPainFlags'
import AdminMembership from './pages/admin/AdminMembership'
import AdminPoints from './pages/admin/AdminPoints'
import CoachActivate from './pages/CoachActivate'
import CoachLayout from './components/coach/CoachLayout'
import CoachOverview from './pages/coach/CoachOverview'
import CoachInbox from './pages/coach/CoachInbox'
import CoachMembers from './pages/coach/CoachMembers'
import CoachPrograms from './pages/coach/CoachPrograms'
import CoachProgramDetailPage from './pages/coach/CoachProgramDetail'
import CoachParticipantPage from './pages/coach/CoachParticipant'
import CoachGroupsPage from './pages/coach/CoachGroups'
import CoachSchedule from './pages/coach/CoachSchedule'
import CoachWeek from './pages/coach/CoachWeek'
import CoachPay from './pages/coach/CoachPay'
import CoachProfile from './pages/coach/CoachProfile'
import CoachMore from './pages/coach/CoachMore'
import AdminPolicies from './pages/admin/AdminPolicies'
import AdminPrivacySettings from './pages/admin/AdminPrivacySettings'
import Unsubscribe from './pages/Unsubscribe'
import MemberNotifications from './pages/member/MemberNotifications'
import MemberEventFeedback from './pages/member/MemberEventFeedback'
import MemberIssues from './pages/member/MemberIssues'
import MemberPrivacy from './pages/member/MemberPrivacy'
import MemberLayout from './components/member/MemberLayout'
import MemberOverview from './pages/member/MemberOverview'
import MemberCalendar from './pages/member/MemberCalendar'
import MemberTickets from './pages/member/MemberTickets'
import MemberWallet from './pages/member/MemberWallet'
import MemberMedals from './pages/member/MemberMedals'
import MemberPayments from './pages/member/MemberPayments'
import MemberProfilePage from './pages/member/MemberProfilePage'
import MemberCaptain from './pages/member/MemberCaptain'
import MemberCaptainScan from './pages/member/MemberCaptainScan'
import MemberCaptainMessages from './pages/member/MemberCaptainMessages'
import MemberPrograms from './pages/member/MemberPrograms'
import ProgramHome from './pages/member/program/ProgramHome'
import ProgramWeek from './pages/member/program/ProgramWeek'
import ProgramSession from './pages/member/program/ProgramSession'
import ProgramCheckin from './pages/member/program/ProgramCheckin'
import ProgramProgress from './pages/member/program/ProgramProgress'
import ProgramGroupChat from './pages/member/program/ProgramGroupChat'
import MemberZone from './pages/member/MemberZone'
import MemberMembership from './pages/member/MemberMembership'
import MemberPoints from './pages/member/MemberPoints'
import MemberGuides from './pages/member/MemberGuides'
import MemberVote from './pages/member/MemberVote'
import { captureReferralFromUrl, getVisitorId } from './utils/referral'
import { recordReferralVisit } from './api/captains'
import { identifyTikTokUser } from './utils/tiktokPixel'
import { useAuth } from './context/AuthContext'

function TikTokIdentify() {
  const { user } = useAuth()
  useEffect(() => {
    if (!user) return
    identifyTikTokUser({ email: user.email, phone: user.phone, externalId: user.id })
  }, [user?.id, user?.email, user?.phone])
  return null
}

function TikTokPixelTracker() {
  const location = useLocation()
  const lastPageRef = useRef<string | null>(null)

  useEffect(() => {
    const page = `${location.pathname}${location.search}${location.hash}`
    const lastGlobalPage = (window as any).__ttq_last_page as string | undefined

    // Guard against React 18 StrictMode double-invoking effects in development.
    if (lastGlobalPage === page || lastPageRef.current === page) return

    lastPageRef.current = page
    ;(window as any).__ttq_last_page = page

    window.ttq?.page?.()
  }, [location.pathname, location.search, location.hash])

  return null
}

function ReferralCapture() {
  const { search } = useLocation()
  useEffect(() => {
    const code = captureReferralFromUrl(search)
    if (!code) return
    const visitorId = getVisitorId()
    if (visitorId) recordReferralVisit(code, visitorId)
  }, [search])
  return null
}

function RootLayout() {
  return (
    <>
      <ScrollRestoration />
      <TikTokIdentify />
      <TikTokPixelTracker />
      <ReferralCapture />
      <ConsentGate />
      <Outlet />
    </>
  )
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<RootLayout />}>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin/scan"
          element={
            <PrivateRoute roles={['admin', 'scanner']} loginPath="/admin/login">
              <AdminScan />
            </PrivateRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <PrivateRoute role="admin" loginPath="/admin/login">
              <AdminLayout />
            </PrivateRoute>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="kpi" element={<AdminKpiDashboard />} />
          <Route path="events" element={<AdminEvents />} />
          <Route path="events/:id/planner" element={<AdminEventPlanner />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="products/categories" element={<AdminProductCategories />} />
          <Route path="products/flash-sales" element={<AdminFlashSales />} />
          <Route path="gallery" element={<AdminGallery />} />
          <Route path="page-videos" element={<AdminPageVideos />} />
          <Route path="site-images" element={<AdminSiteImages />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="announcements" element={<AdminAnnouncements />} />
          <Route path="programs" element={<AdminPrograms />} />
          <Route path="programs/:id" element={<AdminProgramEditor />} />
          <Route path="programs/:id/members" element={<AdminProgramMembers />} />
          <Route path="testimonials" element={<AdminTestimonials />} />
          <Route path="equipment" element={<AdminEquipment />} />
          <Route path="tickets" element={<AdminTickets />} />
          <Route path="medals" element={<AdminMedals />} />
          <Route path="partnerships" element={<AdminPartnerships />} />
          <Route path="sponsorship-tiers" element={<AdminSponsorshipTiers />} />
          <Route path="signups" element={<AdminSignups />} />
          <Route path="finder-leads" element={<AdminFinderLeads />} />
          <Route path="finder-funnel" element={<AdminFinderFunnel />} />
          <Route path="reach-out" element={<AdminReachOut />} />
          <Route path="hiring" element={<AdminHiring />} />
          <Route path="coaches" element={<AdminCoaches />} />
          <Route path="pain-flags" element={<AdminPainFlags />} />
          <Route path="membership" element={<AdminMembership />} />
          <Route path="points" element={<AdminPoints />} />
          <Route path="policies" element={<AdminPolicies />} />
          <Route path="privacy-settings" element={<AdminPrivacySettings />} />
          <Route path="wallets" element={<AdminWallets />} />
          <Route path="appearance" element={<AdminAppearance />} />
          <Route path="captains" element={<AdminCaptains />} />
          <Route path="captains/regions" element={<AdminRegions />} />
          <Route path="captains/points" element={<AdminCaptainPoints />} />
          <Route path="captains/duties" element={<AdminCaptainDuties />} />
          <Route path="captains/month-close" element={<AdminCaptainMonthClose />} />
          <Route path="captains/leaderboard" element={<AdminCaptainLeaderboard />} />
          <Route path="captains/flagged" element={<AdminCaptainFlagged />} />
          <Route path="captains/issues" element={<AdminCaptainIssues />} />
          <Route path="zones" element={<AdminRegions standalone />} />
        </Route>

        <Route
          path="/dashboard/coach"
          element={
            <PrivateRoute roles={['coach']}>
              <CoachLayout />
            </PrivateRoute>
          }
        >
          <Route index element={<CoachOverview />} />
          <Route path="programs" element={<CoachPrograms />} />
          <Route path="programs/:slug" element={<CoachProgramDetailPage />} />
          <Route path="programs/:slug/participants/:userId" element={<CoachParticipantPage />} />
          <Route path="members" element={<CoachMembers />} />
          <Route path="members/:slug/:userId" element={<CoachParticipantPage />} />
          <Route path="groups" element={<CoachGroupsPage />} />
          <Route path="schedule" element={<CoachSchedule />} />
          <Route path="week" element={<CoachWeek />} />
          <Route path="pay" element={<CoachPay />} />
          <Route path="groups/:groupId" element={<CoachGroupsPage />} />
          <Route path="inbox" element={<CoachInbox />} />
          <Route path="profile" element={<CoachProfile />} />
          <Route path="more" element={<CoachMore />} />
          <Route path="*" element={<Navigate to="/dashboard/coach" replace />} />
        </Route>

        <Route
          path="/dashboard"
          element={
            <PrivateRoute>
              <MemberLayout />
            </PrivateRoute>
          }
        >
          <Route index element={<MemberOverview />} />
          <Route path="calendar" element={<MemberCalendar />} />
          <Route path="tickets" element={<MemberTickets />} />
          <Route path="wallet" element={<MemberWallet />} />
          <Route path="medals" element={<MemberMedals />} />
          <Route path="payments" element={<MemberPayments />} />
          <Route path="profile" element={<MemberProfilePage />} />
          <Route path="captain" element={<MemberCaptain />} />
          <Route path="captain/scan" element={<MemberCaptainScan />} />
          <Route path="captain-messages" element={<MemberCaptainMessages />} />
          <Route path="programs" element={<MemberPrograms />} />
          <Route path="programs/:slug" element={<ProgramHome />} />
          <Route path="programs/:slug/progress" element={<ProgramProgress />} />
          <Route path="programs/:slug/group" element={<ProgramGroupChat />} />
          <Route path="programs/:slug/week/:week" element={<ProgramWeek />} />
          <Route path="programs/:slug/week/:week/day/:day" element={<ProgramSession />} />
          <Route path="programs/:slug/week/:week/check-in" element={<ProgramCheckin />} />
          <Route path="zone" element={<MemberZone />} />
          <Route path="membership" element={<MemberMembership />} />
          <Route path="points" element={<MemberPoints />} />
          <Route path="guides" element={<MemberGuides />} />
          <Route path="vote" element={<MemberVote />} />
          <Route path="notifications" element={<MemberNotifications />} />
          <Route path="events/:eventId/feedback" element={<MemberEventFeedback />} />
          <Route path="issues" element={<MemberIssues />} />
          <Route path="privacy" element={<MemberPrivacy />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
        <Route path="/account" element={<Navigate to="/dashboard" replace />} />
        <Route path="/account/tickets" element={<Navigate to="/dashboard/tickets" replace />} />
        <Route path="/account/payments" element={<Navigate to="/dashboard/payments" replace />} />
        <Route path="/account/medals" element={<Navigate to="/dashboard/medals" replace />} />
        <Route path="/account/*" element={<Navigate to="/dashboard" replace />} />
        <Route path="/captain" element={<Navigate to="/dashboard/captain" replace />} />

        <Route path="/find-my-program/start" element={<FinderFlow />} />

        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/partnerships" element={<Partnerships />} />
          <Route path="/coach-with-us" element={<CoachHiring />} />
          <Route path="/work-with-us" element={<Navigate to="/coach-with-us" replace />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/:eventId/checkout" element={<EventCheckout />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/t/:token" element={<PrivateTicketLink />} />
          <Route path="/ticket-confirmation/:checkoutRequestId" element={<TicketConfirmation />} />
          <Route path="/find-tickets" element={<FindTickets />} />
          <Route path="/medals" element={<Medals />} />
          <Route path="/medals/:slug/checkout" element={<MedalCheckout />} />
          <Route path="/medals/:slug" element={<MedalDetail />} />
          <Route path="/medal-confirmation/:checkoutRequestId" element={<MedalConfirmation />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/programs" element={<Programs />} />
          <Route path="/programs/:slug" element={<ProgramPage />} />
          <Route path="/find-my-program" element={<FindMyProgram />} />
          <Route path="/testimonials" element={<Testimonials />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/privacy/applicants" element={<PrivacyApplicants />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/shop/c/:slug" element={<ShopCategory />} />
          <Route path="/shop/:id" element={<ProductDetail />} />
          <Route path="/flash-sales" element={<FlashSales />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/order-confirmation/:orderId" element={<OrderConfirmation />} />
          <Route path="/receipt/:orderId" element={<ReceiptVerify />} />
          <Route path="/equipment" element={<EquipmentHire />} />
          <Route path="/equipment/checkout" element={<EquipmentCheckout />} />
          <Route path="/hire-confirmation/:id" element={<HireConfirmation />} />
          <Route path="/register" element={<Register />} />
          <Route path="/register/complete" element={<RegisterComplete />} />
          <Route path="/join" element={<Join />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/coach/activate" element={<CoachActivate />} />
          <Route path="/unsubscribe" element={<Unsubscribe />} />
        </Route>

        <Route path="*" element={<NotFound />} />
    </Route>
  ),
  {
    future: {
      v7_relativeSplatPath: true,
    },
  },
)

function App() {
  return <RouterProvider router={router} future={{ v7_startTransition: true }} />
}

export default App
