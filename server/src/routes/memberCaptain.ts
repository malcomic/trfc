import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
import {
  getMyCaptainMessages,
  getMyCaptainMessagesUnreadCount,
  postMyCaptainMessage,
} from '../controllers/memberCaptainMessagingController.js'

const router = Router()

router.get('/messages/unread-count', authMiddleware, getMyCaptainMessagesUnreadCount)
router.get('/messages', authMiddleware, getMyCaptainMessages)
router.post('/messages', authMiddleware, postMyCaptainMessage)

export default router
