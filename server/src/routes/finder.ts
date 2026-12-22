import { Router } from 'express'
import {
  getFinderBatchFill,
  ingestFinderFunnel,
  lookupFinderIdentity,
  unsubscribeFinderLead,
  upsertFinderLead,
} from '../controllers/finderController.js'
import { simpleRateLimit } from '../middleware/simpleRateLimit.js'

const router = Router()

router.get('/batch-fill', simpleRateLimit(60, 10 * 60_000), getFinderBatchFill)
router.post('/lookup', simpleRateLimit(30, 10 * 60_000), lookupFinderIdentity)
router.post('/leads', simpleRateLimit(20, 10 * 60_000), upsertFinderLead)
router.post('/leads/unsubscribe', simpleRateLimit(10, 15 * 60_000), unsubscribeFinderLead)
router.post('/funnel', simpleRateLimit(120, 10 * 60_000), ingestFinderFunnel)

export default router
