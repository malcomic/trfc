import { Router } from 'express'
import {
  getReferrer,
  getCaptainDirectory,
  getMyCaptainProfile,
  getMyReferrals,
  getMyTeam,
  getMyCommissions,
  getMyPayouts,
  getMyReferralQr,
  getMyOverview,
  getMyScorecard,
  getMyPoints,
  getMyLeaderboard,
  getMyReports,
  postMyReport,
  getMyMemberPosts,
  postMyMemberPost,
  getMySocialPosts,
  postMySocialPost,
  getMyEventFeedback,
  getMyCaptainEvents,
  getMyLinkStats,
  exportMyTeam,
  postTeamWelcome,
  postTeamFollowUp,
  postTeamExcuse,
  getMyInbox,
  getTeamMessages,
  postTeamMessage,
  recordLinkVisit,
} from '../controllers/captainsController.js'
import {
  receiveCaptainPhoto,
  removeMyCaptainPhoto,
  uploadMyCaptainPhoto,
} from '../controllers/captainPhotoController.js'
import {
  getMyCaptainIssuesHandler,
  solveMyCaptainIssueHandler,
} from '../controllers/memberIssuesController.js'
import { authMiddleware, captainMiddleware } from '../middleware/auth.js'
import { simpleRateLimit } from '../middleware/simpleRateLimit.js'

const router = Router()

router.get('/directory', getCaptainDirectory)
router.get('/ref/:code', getReferrer)
router.post('/ref/:code/visit', simpleRateLimit(30, 60_000), recordLinkVisit)
router.get('/me', authMiddleware, captainMiddleware, getMyCaptainProfile)
router.get('/me/overview', authMiddleware, captainMiddleware, getMyOverview)
router.get('/me/scorecard', authMiddleware, captainMiddleware, getMyScorecard)
router.get('/me/points', authMiddleware, captainMiddleware, getMyPoints)
router.get('/me/leaderboard', authMiddleware, captainMiddleware, getMyLeaderboard)
router.get('/me/reports', authMiddleware, captainMiddleware, getMyReports)
router.post('/me/reports', authMiddleware, captainMiddleware, postMyReport)
router.get('/me/posts', authMiddleware, captainMiddleware, getMyMemberPosts)
router.post('/me/posts', authMiddleware, captainMiddleware, postMyMemberPost)
router.get('/me/social-posts', authMiddleware, captainMiddleware, getMySocialPosts)
router.post('/me/social-posts', authMiddleware, captainMiddleware, postMySocialPost)
router.get('/me/event-feedback', authMiddleware, captainMiddleware, getMyEventFeedback)
router.get('/me/events', authMiddleware, captainMiddleware, getMyCaptainEvents)
router.get('/me/issues', authMiddleware, captainMiddleware, getMyCaptainIssuesHandler)
router.post('/me/issues/:id/solve', authMiddleware, captainMiddleware, solveMyCaptainIssueHandler)
router.get('/me/link-stats', authMiddleware, captainMiddleware, getMyLinkStats)
router.get('/me/referrals', authMiddleware, captainMiddleware, getMyReferrals)
router.get('/me/inbox', authMiddleware, captainMiddleware, getMyInbox)
router.get('/me/team', authMiddleware, captainMiddleware, getMyTeam)
router.get('/me/team/export', authMiddleware, captainMiddleware, exportMyTeam)
router.post('/me/team/:memberId/welcome', authMiddleware, captainMiddleware, postTeamWelcome)
router.post('/me/team/:memberId/follow-up', authMiddleware, captainMiddleware, postTeamFollowUp)
router.post('/me/team/:memberId/excuse', authMiddleware, captainMiddleware, postTeamExcuse)
router.get('/me/team/:memberId/messages', authMiddleware, captainMiddleware, getTeamMessages)
router.post('/me/team/:memberId/messages', authMiddleware, captainMiddleware, postTeamMessage)
router.get('/me/commissions', authMiddleware, captainMiddleware, getMyCommissions)
router.get('/me/payouts', authMiddleware, captainMiddleware, getMyPayouts)
router.get('/me/qr', authMiddleware, captainMiddleware, getMyReferralQr)
router.put('/me/photo', authMiddleware, captainMiddleware, receiveCaptainPhoto, uploadMyCaptainPhoto)
router.delete('/me/photo', authMiddleware, captainMiddleware, removeMyCaptainPhoto)

export default router
