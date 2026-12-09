import { Router } from 'express'
import { authMiddleware, coachMiddleware } from '../middleware/auth.js'
import * as coaches from '../controllers/coachesController.js'
import * as reviews from '../controllers/coachReviewsController.js'
import * as engagement from '../controllers/coachEngagementController.js'
import * as messaging from '../controllers/coachMessagingController.js'
import * as overview from '../controllers/coachOverviewController.js'
import * as member from '../controllers/coachMemberController.js'
import * as groups from '../controllers/coachGroupsController.js'
import * as home from '../controllers/coachHomeController.js'
import * as settings from '../controllers/coachSettingsController.js'

const router = Router()

router.use(authMiddleware, coachMiddleware)

router.get('/me', coaches.getCoachMe)
router.get('/me/overview', overview.getOverview)
router.get('/me/engagement/attention', engagement.getEngagementAttention)
router.get('/me/reviews/queue', reviews.getReviewQueue)
router.get('/me/wins', home.getWins)
router.post('/me/wins/reply', home.replyToWin)
router.get('/me/members', home.getMembers)
router.get('/me/inbox', messaging.getInbox)
router.post('/me/messages/broadcast', messaging.postBroadcast)
router.get('/me/saved-replies', settings.getSavedReplies)
router.post('/me/saved-replies', settings.postSavedReply)
router.put('/me/saved-replies/:id', settings.putSavedReply)
router.delete('/me/saved-replies/:id', settings.removeSavedReply)
router.get('/me/welcome-template', settings.getWelcomeTemplateSetting)
router.put('/me/welcome-template', settings.putWelcomeTemplateSetting)
router.get('/me/inbox/unread-count', messaging.getInboxUnreadCount)
router.get('/me/groups', groups.getCoachGroups)
router.get('/me/groups/:groupId', groups.getCoachGroupDetail)
router.get('/me/groups/:groupId/messages', groups.getCoachGroupMessages)
router.post('/me/groups/:groupId/messages', groups.postCoachGroupMessage)
router.put('/me/groups/:groupId/pin', groups.putCoachGroupPin)
router.delete('/me/groups/:groupId/messages/:messageId', groups.deleteCoachGroupMessage)
router.put('/me/groups/:groupId/settings', groups.putCoachGroupSettings)
router.post('/me/groups/:groupId/messages/:messageId/reactions', groups.postCoachGroupReaction)
router.get('/me/programs', coaches.listMyPrograms)
router.get('/me/programs/:program', coaches.getMyProgram)
router.get('/me/programs/:program/participants/:userId', coaches.getMyParticipant)
router.get('/me/programs/:program/participants/:userId/messages', messaging.getThread)
router.post('/me/programs/:program/participants/:userId/messages', messaging.postThreadMessage)
router.post('/me/programs/:program/participants/:userId/pain-flag', messaging.flagPain)
router.get('/me/programs/:program/participants/:userId/reviews', reviews.listReviews)
router.put('/me/programs/:program/participants/:userId/reviews', reviews.upsertReview)
router.get('/me/programs/:program/participants/:userId/notes', member.getNotes)
router.post('/me/programs/:program/participants/:userId/notes', member.postNote)
router.put('/me/programs/:program/participants/:userId/notes/:noteId', member.putNote)
router.delete('/me/programs/:program/participants/:userId/notes/:noteId', member.removeNote)
router.get('/me/programs/:program/participants/:userId/progress', member.getMemberProgress)
router.get('/me/programs/:program/participants/:userId/feedback', reviews.listFeedback)
router.post('/me/programs/:program/participants/:userId/feedback', reviews.createFeedback)

export default router
