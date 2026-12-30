import { query } from '../config/db.js'
import { config } from '../config/env.js'
import { sendEmail } from '../utils/emailService.js'
import {
  buildEventFeedbackEmailHTML,
  buildEventFeedbackEmailText,
} from '../utils/emailTemplates.js'

const TICK_MS = 60_000
const EMAILS_PER_TICK = 20
const STUCK_AFTER_MINUTES = 15

const RELEASE_STUCK_SQL = `
  UPDATE event_feedback_emails SET status = 'pending', claimed_at = NULL
  WHERE status = 'sending' AND claimed_at < NOW() - make_interval(mins => $1)`

const CLAIM_SQL = `
  WITH batch AS (
    SELECT event_id, user_id FROM event_feedback_emails
    WHERE status = 'pending'
    ORDER BY event_id, user_id
    LIMIT $1
    FOR UPDATE SKIP LOCKED
  )
  UPDATE event_feedback_emails e SET status = 'sending', claimed_at = NOW()
  FROM batch, events ev, users u
  WHERE e.event_id = batch.event_id AND e.user_id = batch.user_id
    AND ev.id = e.event_id AND u.id = e.user_id
  RETURNING e.event_id, e.user_id, e.email, ev.title, u.name, u.deletion_requested_at`

async function finish(eventId: string, userId: string, success: boolean, error?: string) {
  await query(
    `UPDATE event_feedback_emails
     SET status = $3, error = $4, sent_at = CASE WHEN $3 = 'sent' THEN NOW() ELSE NULL END
     WHERE event_id = $1 AND user_id = $2`,
    [eventId, userId, success ? 'sent' : 'failed', success ? null : error ?? 'Unknown email error']
  )
}

export async function runEventFeedbackEmailTick() {
  const summary = { sent: 0, failed: 0, released: 0 }
  const released = await query(RELEASE_STUCK_SQL, [STUCK_AFTER_MINUTES])
  summary.released = released.rowCount ?? 0

  const claimed = await query(CLAIM_SQL, [EMAILS_PER_TICK])
  const base = config.frontendUrl.replace(/\/$/, '')
  for (const row of claimed.rows) {
    if (row.deletion_requested_at) {
      await finish(row.event_id, row.user_id, false, 'Skipped: account closed')
      summary.failed++
      continue
    }
    const replyUrl = `${base}/dashboard/events/${row.event_id}/feedback`
    const data = { name: row.name, eventTitle: row.title, replyUrl }
    try {
      const result = await sendEmail({
        to: row.email,
        subject: `How was ${row.title}?`,
        html: buildEventFeedbackEmailHTML(data),
        text: buildEventFeedbackEmailText(data),
      })
      await finish(row.event_id, row.user_id, result.success, result.error)
      if (result.success) summary.sent++
      else summary.failed++
    } catch (error: any) {
      await finish(row.event_id, row.user_id, false, error?.message)
      summary.failed++
    }
  }
  return summary
}

let timer: NodeJS.Timeout | null = null
let isRunning = false

async function tick() {
  if (isRunning) return
  isRunning = true
  try {
    const { sent, failed } = await runEventFeedbackEmailTick()
    if (sent || failed) console.log(`Event feedback emails: ${sent} sent, ${failed} failed`)
  } catch (error: any) {
    console.error('Event feedback email check failed:', error?.message || error)
  } finally {
    isRunning = false
  }
}

export function startEventFeedbackEmailScheduler(): void {
  if (timer) return
  if (process.env.EVENT_FEEDBACK_EMAILS_ENABLED === 'false' || process.env.NODE_ENV === 'test') return
  timer = setInterval(tick, TICK_MS)
  void tick()
  console.log(`Event feedback emails scheduled (${EMAILS_PER_TICK} every 60s)`)
}
