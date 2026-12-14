import { Router } from 'express';
import {
  enrollProgram,
  getCoachingFeedback,
  getMyPrograms,
  getProgramPlan,
  getProgramProgress,
  getProgramSchedule,
  getProgramWeek,
  setSessionProgress,
  submitCheckin,
} from '../controllers/programsController.js';
import {
  getProgramMessages,
  getProgramMessagesUnreadCount,
  postProgramMessage,
} from '../controllers/programMessagingController.js';
import { getFreeze, startFreeze } from '../controllers/programFreezeController.js';
import {
  deleteProgressConsent,
  getBodyProgress,
  getProgressPhotoUrl,
  postBodyProgress,
  postProgressConsent,
  receiveProgressPhotos,
  removeProgressEntry,
  removeProgressPhoto,
} from '../controllers/memberProgressController.js';
import { getProgramBySlug, getProgramCatalog } from '../controllers/programCatalogController.js';
import {
  getMyGroups,
  getProgramGroup,
  getProgramGroupMessages,
  postProgramGroupMessage,
  postProgramGroupReaction,
} from '../controllers/memberGroupsController.js';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/catalog', getProgramCatalog);
router.get('/by-slug/:slug', optionalAuthMiddleware, getProgramBySlug);
router.get('/mine', authMiddleware, getMyPrograms);
router.get('/groups/mine', authMiddleware, getMyGroups);
router.post('/enroll', authMiddleware, enrollProgram);
router.get('/:program/group', authMiddleware, getProgramGroup);
router.get('/:program/group/messages', authMiddleware, getProgramGroupMessages);
router.post('/:program/group/messages', authMiddleware, postProgramGroupMessage);
router.post('/:program/group/messages/:messageId/reactions', authMiddleware, postProgramGroupReaction);
router.get('/:program/coaching-feedback', authMiddleware, getCoachingFeedback);
router.get('/:program/messages/unread-count', authMiddleware, getProgramMessagesUnreadCount);
router.get('/:program/messages', authMiddleware, getProgramMessages);
router.post('/:program/messages', authMiddleware, postProgramMessage);
router.get('/:program/freeze', authMiddleware, getFreeze);
router.post('/:program/freeze', authMiddleware, startFreeze);
// Weigh-ins and photos. The path is body-progress because /progress is the check-in progress above.
router.get('/:program/body-progress', authMiddleware, getBodyProgress);
router.post('/:program/body-progress', authMiddleware, receiveProgressPhotos, postBodyProgress);
router.post('/:program/body-progress/consent', authMiddleware, postProgressConsent);
router.delete('/:program/body-progress/consent', authMiddleware, deleteProgressConsent);
router.get('/:program/body-progress/photos/:photoId/url', authMiddleware, getProgressPhotoUrl);
router.delete('/:program/body-progress/photos/:photoId', authMiddleware, removeProgressPhoto);
router.delete('/:program/body-progress/:entryId', authMiddleware, removeProgressEntry);
router.get('/:program/plan', authMiddleware, getProgramPlan);
router.get('/:program/schedule', authMiddleware, getProgramSchedule);
router.get('/:program/progress', authMiddleware, getProgramProgress);
router.get('/:program/weeks/:week', authMiddleware, getProgramWeek);
router.put('/:program/sessions/:week/:day', authMiddleware, setSessionProgress);
router.post('/:program/checkins/:week', authMiddleware, submitCheckin);

export default router;
