import { Router } from 'express'
import {
  initiateSTKPush,
  handleCallback,
  queryPaymentStatus,
  getPaymentHistory,
} from '../controllers/paymentsController.js'
import { initializePaystack, verifyPaystack } from '../controllers/paystackController.js'
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth.js'
import { validatePaymentRequest } from '../middleware/paymentValidation.js'
import {
  validateWebhookSignature,
  rateLimit,
  validateCallbackBody,
} from '../middleware/webhookSecurity.js'

const router = Router()

router.post('/mpesa/stkpush', optionalAuthMiddleware, validatePaymentRequest, initiateSTKPush)

router.post(
  '/mpesa/callback',
  rateLimit,
  validateCallbackBody,
  validateWebhookSignature,
  handleCallback
)

router.post('/paystack/initialize', authMiddleware, initializePaystack)
router.get('/paystack/verify/:reference', authMiddleware, verifyPaystack)

router.get('/status/:checkoutRequestId', optionalAuthMiddleware, queryPaymentStatus)

router.get('/history', authMiddleware, getPaymentHistory)

export default router
