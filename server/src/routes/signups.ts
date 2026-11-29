import { Router } from 'express'
import { createSignup, getSignupStatus } from '../controllers/signupsController.js'
import { authMiddleware } from '../middleware/auth.js'

const router = Router()

router.post('/', authMiddleware, createSignup)
router.get('/:id/status', getSignupStatus)

export default router
