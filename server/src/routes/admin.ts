import { Router } from 'express'
import {
  getAdminEvents,
  getAdminProducts,
  getAdminEquipmentHire,
  getAdminTickets,
  resendAdminTicket,
} from '../controllers/adminController.js'
import {
  createEventTicketType,
  updateEventTicketType,
  deleteEventTicketType,
  regeneratePrivateTicketLink,
} from '../controllers/eventsController.js'
import {
  getAdminMedals,
  updateMedalTier,
  upsertMedalOption,
  deleteMedalOption,
  getAdminMedalPurchases,
} from '../controllers/medalsController.js'
import {
  getAdminPartnerships,
  updatePartnershipStatus,
} from '../controllers/partnershipsController.js'
import { getAdminSponsorshipTiers } from '../controllers/sponsorshipTiersController.js'
import { getAdminProductCategories } from '../controllers/productCategoriesController.js'
import {
  getAdminFlashSales,
  createFlashShareLink,
  getFlashShareLinks,
  revokeFlashShareLink,
} from '../controllers/flashSalesController.js'
import {
  getTypography,
  updateTypography,
  resetTypography,
} from '../controllers/siteSettingsController.js'
import { getAdminSignups } from '../controllers/signupsController.js'
import { getAdminFinderFunnel, getAdminFinderLeads } from '../controllers/finderController.js'
import * as reachOut from '../controllers/reachOutController.js'
import * as programs from '../controllers/adminProgramsController.js'
import * as batches from '../controllers/adminBatchesController.js'
import * as hiring from '../controllers/adminHiringController.js'
import * as adminCoaches from '../controllers/adminCoachesController.js'
import * as coachPay from '../controllers/adminCoachPayController.js'
import * as painFlags from '../controllers/adminPainFlagsController.js'
import * as membership from '../controllers/adminMembershipController.js'
import * as points from '../controllers/adminPointsController.js'
import * as captainPoints from '../controllers/adminCaptainPointsController.js'
import * as guides from '../controllers/adminGuidesController.js'
import * as decemberBonuses from '../controllers/adminDecemberBonusGuidesController.js'
import * as liveQa from '../controllers/adminLiveQaController.js'
import * as polls from '../controllers/adminPollsController.js'
import * as policies from '../controllers/policiesController.js'
import {
  getRegions,
  createRegion,
  updateRegion,
  deleteRegion,
  getAdminCaptains,
  createCaptain,
  updateCaptain,
  removeCaptain,
  replaceCaptainHandler,
  getAdminCommissions,
  approveCommissions,
  reverseCommission,
  syncCommissions,
  getAdminPayouts,
  previewPayout,
  getCaptainAccessLog,
  createPayout,
} from '../controllers/captainsController.js'
import { adminRemoveCaptainPhoto } from '../controllers/captainPhotoController.js'
import {
  createAdminCredit,
  getAdminPaymentPlans,
  getAdminWalletLedger,
  getAdminWallets,
  getTicketRulesHandler,
  updateTicketRulesHandler,
  voidAdminCredit,
} from '../controllers/adminWalletsController.js'
import { deletePageVideo, upsertPageVideo } from '../controllers/pageVideosController.js'
import { deleteSiteImage, upsertSiteImage } from '../controllers/siteImagesController.js'
import { cancelEvent } from '../controllers/attendanceController.js'
import { getEventWaitlist } from '../controllers/eventsController.js'
import {
  approveEventSettlement,
  createEventCost,
  createEventOtherRevenue,
  getEventSettlement,
  getEventFeedbackAdmin,
  sendEventFeedbackAdmin,
  removeEventCost,
  removeEventOtherRevenue,
} from '../controllers/eventSettlementController.js'
import {
  listAdminIssuesHandler,
  solveAdminIssueHandler,
} from '../controllers/memberIssuesController.js'
import {
  archiveAnnouncement,
  createAnnouncement,
  getRecipientCount,
  listAnnouncements,
  sendTestAnnouncementEmail,
} from '../controllers/announcementsController.js'
import { authMiddleware, adminMiddleware } from '../middleware/auth.js'
import * as planner from '../controllers/eventPlannerController.js'
import {
  getKpiMonthHandler,
  getKpiCaptainTableHandler,
  getKpiCaptainBoardHandler,
  getCoachKpiMonthHandler,
  getCoachKpiSplitHandler,
  putCoachKpiTargetsHandler,
  getKpiSplitHandler,
  getKpiChangesHandler,
  putKpiTargetsHandler,
  putKpiInputsHandler,
  putKpiWhatsappHandler,
  postKpiCloseHandler,
  postKpiReopenHandler,
  postCoachKpiCloseHandler,
  postCoachKpiReopenHandler,
} from '../controllers/kpiDashboardController.js'

const router = Router()

router.use(authMiddleware, adminMiddleware)

router.get('/kpi', getKpiMonthHandler)
router.get('/kpi/captains', getKpiCaptainTableHandler)
router.get('/kpi/captains/:captainId', getKpiCaptainBoardHandler)
router.get('/kpi/coaches', getCoachKpiMonthHandler)
router.get('/kpi/coaches/split', getCoachKpiSplitHandler)
router.put('/kpi/coaches/targets', putCoachKpiTargetsHandler)
router.get('/kpi/split', getKpiSplitHandler)
router.get('/kpi/changes', getKpiChangesHandler)
router.put('/kpi/targets', putKpiTargetsHandler)
router.put('/kpi/inputs', putKpiInputsHandler)
router.put('/kpi/whatsapp-sizes', putKpiWhatsappHandler)
router.post('/kpi/close', postKpiCloseHandler)
router.post('/kpi/reopen', postKpiReopenHandler)
router.post('/kpi/coaches/close', postCoachKpiCloseHandler)
router.post('/kpi/coaches/reopen', postCoachKpiReopenHandler)
router.get('/event-planner/settings', planner.getPlannerSettingsHandler)
router.put('/event-planner/settings', planner.putPlannerSettingsHandler)
router.get('/events', getAdminEvents)
router.post('/events/:id/cancel', cancelEvent)
router.get('/events/:id/planner', planner.getEventPlannerHandler)
router.put('/events/:id/planner', planner.putEventPlannerHandler)
router.post('/events/:id/planner/preview', planner.previewEventPlannerHandler)
router.post('/events/:id/planner/close', planner.closeEventPlannerHandler)
router.get('/events/:id/planner/previous', planner.previousPlannerEventsHandler)
router.post('/events/:id/planner/publish-prices', planner.publishPlannerPricesHandler)
router.post('/events/:id/planner/host-checklist', planner.verifyHostChecklistHandler)
router.get('/events/:id/waitlist', getEventWaitlist)
router.get('/events/:id/settlement', getEventSettlement)
router.get('/events/:id/feedback', getEventFeedbackAdmin)
router.post('/events/:id/feedback', sendEventFeedbackAdmin)
router.post('/events/:id/costs', createEventCost)
router.delete('/events/:id/costs/:costId', removeEventCost)
router.post('/events/:id/other-revenues', createEventOtherRevenue)
router.delete('/events/:id/other-revenues/:revenueId', removeEventOtherRevenue)
router.post('/events/:id/settlement/approve', approveEventSettlement)
router.post('/events/:eventId/ticket-types', createEventTicketType)
router.put('/events/:eventId/ticket-types/:typeId', updateEventTicketType)
router.post(
  '/events/:eventId/ticket-types/:typeId/regenerate-private-link',
  regeneratePrivateTicketLink
)
router.delete('/events/:eventId/ticket-types/:typeId', deleteEventTicketType)
router.get('/products', getAdminProducts)
router.get('/product-categories', getAdminProductCategories)
router.get('/flash-sales', getAdminFlashSales)
router.get('/flash-share-links', getFlashShareLinks)
router.post('/flash-share-links', createFlashShareLink)
router.post('/flash-share-links/:id/revoke', revokeFlashShareLink)
router.get('/equipment/hire', getAdminEquipmentHire)
router.get('/tickets', getAdminTickets)
router.post('/tickets/:id/resend', resendAdminTicket)
router.get('/medals', getAdminMedals)
router.get('/medals/purchases', getAdminMedalPurchases)
router.put('/medals/:id', updateMedalTier)
router.post('/medals/:tierId/options', upsertMedalOption)
router.put('/medals/:tierId/options', upsertMedalOption)
router.delete('/medals/:tierId/options/:optionId', deleteMedalOption)
router.get('/partnerships', getAdminPartnerships)
router.patch('/partnerships/:id', updatePartnershipStatus)
router.get('/sponsorship-tiers', getAdminSponsorshipTiers)
router.get('/signups', getAdminSignups)
router.get('/finder-leads', getAdminFinderLeads)
router.get('/finder-funnel', getAdminFinderFunnel)
router.get('/reach-out/stats', reachOut.getStats)
router.get('/reach-out/members', reachOut.getMembers)
router.get('/reach-out/members/:id/log', reachOut.getMemberLog)
router.post('/reach-out/members/:id/log', reachOut.createMemberLog)
router.get('/reach-out/export', reachOut.exportMembers)
router.get('/reach-out/saved-filters', reachOut.getSavedFilters)
router.post('/reach-out/saved-filters', reachOut.createSavedFilter)
router.delete('/reach-out/saved-filters/:id', reachOut.deleteSavedFilter)
router.get('/settings/typography', getTypography)
router.put('/settings/typography', updateTypography)
router.post('/settings/typography/reset', resetTypography)
router.get('/regions', getRegions)
router.post('/regions', createRegion)
router.put('/regions/:id', updateRegion)
router.delete('/regions/:id', deleteRegion)
router.get('/captains', getAdminCaptains)
router.post('/captains', createCaptain)
router.put('/captains/:id', updateCaptain)
router.delete('/captains/:id', removeCaptain)
router.post('/captains/:id/replace', replaceCaptainHandler)
router.delete('/captains/:id/photo', adminRemoveCaptainPhoto)
router.get('/captain-commissions', getAdminCommissions)
router.post('/captain-commissions/approve', approveCommissions)
router.post('/captain-commissions/sync', syncCommissions)
router.post('/captain-commissions/:id/reverse', reverseCommission)
router.get('/captain-payouts', getAdminPayouts)
router.get('/captain-payouts/preview', previewPayout)
router.post('/captain-payouts', createPayout)
router.get('/captain-access-log', getCaptainAccessLog)
router.get('/wallets', getAdminWallets)
router.get('/wallets/plans', getAdminPaymentPlans)
router.post('/wallets/credits', createAdminCredit)
router.post('/wallets/credits/:creditId/void', voidAdminCredit)
router.get('/ticket-rules', getTicketRulesHandler)
router.put('/ticket-rules', updateTicketRulesHandler)
router.get('/wallets/:userId', getAdminWalletLedger)
router.put('/page-videos/:slot', upsertPageVideo)
router.delete('/page-videos/:slot', deletePageVideo)
router.put('/site-images/:slot', upsertSiteImage)
router.delete('/site-images/:slot', deleteSiteImage)
router.get('/announcements', listAnnouncements)
router.post('/announcements', createAnnouncement)
router.get('/announcements/recipient-count', getRecipientCount)
router.post('/announcements/test-email', sendTestAnnouncementEmail)
router.post('/announcements/:id/archive', archiveAnnouncement)
router.get('/programs', programs.listAdminPrograms)
router.post('/programs', programs.createAdminProgram)
router.get('/programs/:id', programs.getAdminProgram)
router.get('/programs/:id/members', programs.listAdminProgramMembers)
router.put('/programs/:id/settings', programs.updateProgramSettings)
router.put('/programs/:id/draft/weeks/:week', programs.saveDraftWeek)
router.post('/programs/:id/draft/weeks/:week/move', programs.moveDraftWeek)
router.delete('/programs/:id/draft/weeks/:week', programs.removeDraftWeek)
router.post('/programs/:id/draft/weeks', programs.addDraftWeek)
router.put('/programs/:id/draft/:section', programs.saveDraftSection)
router.delete('/programs/:id/draft', programs.discardDraft)
router.get('/programs/:id/publish-check', programs.getPublishCheck)
router.post('/programs/:id/publish', programs.publishProgram)
router.post('/programs/:id/archive', programs.archiveProgram)
router.post('/programs/:id/unarchive', programs.unarchiveProgram)
router.get('/programs/:id/versions', programs.listProgramVersions)
router.post('/programs/:id/versions/:versionId/restore', programs.restoreProgramVersion)
router.get('/programs/:id/batches', batches.listBatches)
router.post('/programs/:id/batches', batches.createBatch)
router.put('/programs/:id/batches/:batchId', batches.updateBatch)
router.post('/programs/:id/batches/:batchId/cancel', batches.cancelBatch)

router.get('/policies', policies.adminListPolicies)
router.post('/policies', policies.adminCreateDraft)
router.put('/policies/:id', policies.adminUpdateDraft)
router.post('/policies/:id/publish', policies.adminPublishDraft)
router.delete('/policies/:id', policies.adminDeleteDraft)
router.get('/privacy-settings', policies.adminGetPrivacySettings)
router.put('/privacy-settings', policies.adminUpdatePrivacySettings)
router.get('/users/:id/consents', policies.adminGetUserConsents)

router.get('/hiring', hiring.listApplications)
router.get('/hiring/export', hiring.exportApplications)
router.get('/hiring/settings', hiring.getHiringSettings)
router.put('/hiring/settings', hiring.updateHiringSettings)
router.get('/hiring/:id', hiring.getApplication)
router.patch('/hiring/:id', hiring.updateApplication)
router.post('/hiring/:id/resend-invite', hiring.resendCoachInvite)
router.delete('/hiring/:id', hiring.deleteApplication)

router.get('/coaches', adminCoaches.listCoaches)
router.patch('/coaches/:userId', adminCoaches.updateCoach)
router.put('/coaches/:userId/programs', adminCoaches.setCoachPrograms)

router.get('/coach-commissions', coachPay.listCoachCommissions)
router.post('/coach-commissions/approve', coachPay.approveCoachCommissionsHandler)
router.post('/coach-commissions/:id/reverse', coachPay.reverseCoachCommissionHandler)
router.post('/coach-commissions/sync', coachPay.syncCoachCommissionsHandler)
router.get('/coach-payouts', coachPay.listCoachPayouts)
router.post('/coach-payouts', coachPay.createCoachPayoutHandler)

router.get('/pain-flags', painFlags.listPainFlags)
router.post('/pain-flags/:id/handle', painFlags.handleFlag)

router.get('/membership/summary', membership.getSummary)
router.get('/membership/members', membership.listMembers)
router.get('/membership/members/export', membership.exportMembers)
router.get('/membership/members/:userId/years', membership.getMemberYears)
router.post('/membership/grant', membership.grant)
router.get('/membership/settings', membership.getSettings)
router.put('/membership/settings', membership.updateSettings)
router.get('/membership/perks', membership.listPerks)
router.post('/membership/perks/reorder', membership.reorderPerks)
router.put('/membership/perks/:key', membership.updatePerk)
router.get('/membership/guides', guides.listGuides)
router.post('/membership/guides', guides.receiveGuideFile, guides.createGuide)
router.post('/membership/guides/reorder', guides.reorderGuides)
router.put('/membership/guides/:id', guides.receiveGuideFile, guides.updateGuide)
router.delete('/membership/guides/:id', guides.deleteGuide)
router.get('/membership/december-bonuses', decemberBonuses.listDecemberBonusGuides)
router.put(
  '/membership/december-bonuses/:n',
  decemberBonuses.receiveBonusGuideFile,
  decemberBonuses.upsertDecemberBonusGuide
)
router.delete('/membership/december-bonuses/:n', decemberBonuses.deleteDecemberBonusGuide)
router.get('/membership/live-qa', liveQa.getLiveQaAdmin)
router.put('/membership/live-qa', liveQa.updateLiveQa)
router.get('/membership/polls', polls.listPolls)
router.post('/membership/polls', polls.createPoll)
router.put('/membership/polls/:id', polls.updatePoll)
router.post('/membership/polls/:id/close', polls.closePoll)
router.delete('/membership/polls/:id', polls.deletePoll)
router.post('/membership/:id/cancel', membership.cancel)

router.get('/points/settings', points.getSettings)
router.put('/points/settings', points.putSettings)
router.post('/points/adjustments', points.postAdjustment)
router.post('/points/reward-adjustments', points.postRewardAdjustment)
router.get('/points/flags', points.listFlags)
router.post('/points/flags/:id/resolve', points.resolveFlag)
router.get('/points/missing-scans', points.listMissingScans)
router.post('/points/missing-scans/:id/decide', points.decideMissingScan)
router.get('/points/in-the-race', points.listInTheRace)
router.get('/points/awards-preview', points.getAwardsPreview)
router.post('/points/freeze', points.postFreeze)
router.post('/points/lock-zones', points.postLockZones)
router.post('/points/open-season-2', points.postOpenSeason2)
router.post('/points/zone-change', points.postZoneChange)
router.post('/points/disqualify', points.postDisqualify)
router.get('/points/disputes', points.listDisputes)
router.post('/points/disputes/:id/decide', points.decideDispute)
router.get('/points/award-entries', points.listAwardEntries)
router.post('/points/awards/winner', points.postAwardWinner)
router.get('/points/captain-scores', points.listCaptainScores)

router.get('/captain-points/settings', captainPoints.getCaptainPointsSettingsHandler)
router.put('/captain-points/settings', captainPoints.putCaptainPointsSettingsHandler)
router.get('/captain-points/ledger', captainPoints.listCaptainPointsLedgerHandler)
router.get('/captain-points/captains', captainPoints.listDutyCaptainsHandler)
router.get('/captain-points/events', captainPoints.listDutyEventsHandler)
router.get('/captain-points/events/:eventId/attendance', captainPoints.getEventAttendanceHandler)
router.post(
  '/captain-points/events/:eventId/attendance',
  captainPoints.confirmEventAttendanceHandler
)
router.get('/captain-points/meetings', captainPoints.listMeetingsHandler)
router.post('/captain-points/meetings', captainPoints.createMeetingHandler)
router.post(
  '/captain-points/meetings/:meetingId/attendance',
  captainPoints.confirmMeetingAttendanceHandler
)
router.get('/captain-points/reports', captainPoints.listReportsHandler)
router.post('/captain-points/reports', captainPoints.decideReportHandler)
router.get('/captain-points/social-posts', captainPoints.listSocialPostsHandler)
router.post('/captain-points/social-posts/:id/decide', captainPoints.decideSocialPostHandler)
router.post('/captain-points/whatsapp-sizes', captainPoints.enterWhatsappSizeHandler)
router.post('/captain-points/rule-breaks', captainPoints.recordRuleBreakHandler)
router.get('/captain-points/leaderboard', captainPoints.getCaptainLeaderboardHandler)
router.get('/captain-points/month', captainPoints.getMonthCloseHandler)
router.post('/captain-points/month/draft', captainPoints.draftMonthHandler)
router.post('/captain-points/month/close', captainPoints.closeMonthHandler)
router.get('/captain-points/raises', captainPoints.listPendingRaisesHandler)
router.post('/captain-points/raises/:id/approve', captainPoints.approveRaiseHandler)
router.post('/captain-points/raises/:id/reject', captainPoints.rejectRaiseHandler)
router.get('/captain-points/demotions', captainPoints.listDemotionReviewsHandler)
router.post('/captain-points/demotions/reviewed', captainPoints.markDemotionReviewedHandler)
router.get('/captain-points/flagged', captainPoints.listFlaggedMembersHandler)
router.post('/captain-points/removals/:id/approve', captainPoints.approveRemovalHandler)
router.post('/captain-points/removals/:id/reject', captainPoints.rejectRemovalHandler)
router.get('/captain-points/issues', listAdminIssuesHandler)
router.post('/captain-points/issues/:id/solve', solveAdminIssueHandler)

export default router
