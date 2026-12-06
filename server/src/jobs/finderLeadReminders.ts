import { query } from '../config/db.js'
import { PROGRAM_NAMES, isProgramId } from '../config/onboarding.js'
import { sendEmail } from '../utils/emailService.js'
import {
  FINDER_LEAD_REMINDER_SUBJECTS,
  buildFinderLeadReminderEmailHTML,
  buildFinderLeadReminderEmailText,
  siteUrl,
  type FinderLeadReminderStage,
} from '../utils/emailTemplates.js'
import { signFinderLeadUnsubscribeToken } from '../utils/finderLeads.js'

/** Hours after lead created_at when each reminder is due. */
export const FINDER_LEAD_REMINDER_STAGES: Array<{ stage: FinderLeadReminderStage; afterHours: number }> = [
  { stage: 1, afterHours: 24 },
  { stage: 2, afterHours: 72 },
]

const TICK_MS = 60_000
const MAX_SENDS_PER_TICK = 50

export interface FinderLeadReminderTickResult {
  sent: number
  failed: number
}

/** Which stage is due for a lead created at `createdAt`, given how many reminders were already sent. */
export function dueFinderLeadReminderStage(
  createdAt: Date,
  reminderCount: number,
  now: Date
): FinderLeadReminderStage | null {
  if (reminderCount >= 2) return null
  const elapsedHours = (now.getTime() - createdAt.getTime()) / 3_600_000
  const next = FINDER_LEAD_REMINDER_STAGES.find((s) => s.stage === reminderCount + 1)
  if (!next) return null
  return elapsedHours >= next.afterHours ? next.stage : null
}

async function claimStage(leadId: string, expectedCount: number): Promise<boolean> {
  const result = await query(
    `UPDATE finder_leads
     SET reminder_count = reminder_count + 1,
         last_reminded_at = NOW()
     WHERE id = $1
       AND reminder_count = $2
       AND converted_at IS NULL
       AND unsubscribed_at IS NULL
     RETURNING id`,
    [leadId, expectedCount]
  )
  return Boolean(result.rows[0])
}

async function rollbackClaim(leadId: string, expectedCountAfterFail: number): Promise<void> {
  await query(
    `UPDATE finder_leads
     SET reminder_count = $2
     WHERE id = $1 AND reminder_count = $2 + 1`,
    [leadId, expectedCountAfterFail]
  )
}

function programLabel(program: string | null): string | null {
  if (!program) return null
  return isProgramId(program) ? PROGRAM_NAMES[program] : program
}

export async function runFinderLeadReminderTick(now = new Date()): Promise<FinderLeadReminderTickResult> {
  const summary: FinderLeadReminderTickResult = { sent: 0, failed: 0 }

  const candidates = await query(
    `SELECT id, email, name, program, created_at, reminder_count
     FROM finder_leads
     WHERE converted_at IS NULL
       AND unsubscribed_at IS NULL
       AND reminder_count < 2
       AND (
         (reminder_count = 0 AND created_at <= $1::timestamptz - INTERVAL '24 hours')
         OR (reminder_count = 1 AND created_at <= $1::timestamptz - INTERVAL '72 hours')
       )
     ORDER BY created_at ASC
     LIMIT $2`,
    [now.toISOString(), MAX_SENDS_PER_TICK]
  )

  for (const row of candidates.rows) {
    if (summary.sent + summary.failed >= MAX_SENDS_PER_TICK) break

    const createdAt = new Date(row.created_at)
    const reminderCount = Number(row.reminder_count) || 0
    const stage = dueFinderLeadReminderStage(createdAt, reminderCount, now)
    if (!stage) continue

    const claimed = await claimStage(row.id, reminderCount)
    if (!claimed) continue

    const data = {
      name: typeof row.name === 'string' ? row.name : null,
      programName: programLabel(typeof row.program === 'string' ? row.program : null),
      resumeUrl: siteUrl('/find-my-program/start'),
      unsubscribeToken: signFinderLeadUnsubscribeToken(row.id),
    }

    const result = await sendEmail({
      to: row.email,
      subject: FINDER_LEAD_REMINDER_SUBJECTS[stage],
      html: buildFinderLeadReminderEmailHTML(stage, data),
      text: buildFinderLeadReminderEmailText(stage, data),
    })

    if (result.success) {
      summary.sent++
    } else {
      await rollbackClaim(row.id, reminderCount)
      summary.failed++
    }
  }

  return summary
}

let timer: ReturnType<typeof setInterval> | null = null
let isRunning = false

async function tick() {
  if (isRunning) return
  isRunning = true
  try {
    const { sent, failed } = await runFinderLeadReminderTick()
    if (sent || failed) console.log(`✉️  Finder lead reminders: ${sent} sent, ${failed} failed`)
  } catch (error: any) {
    console.error('⚠️  Finder lead reminder check failed:', error?.message || error)
  } finally {
    isRunning = false
  }
}

export function startFinderLeadReminderScheduler(): void {
  if (timer) return
  if (process.env.FINDER_LEAD_REMINDERS_ENABLED === 'false' || process.env.NODE_ENV === 'test') return
  timer = setInterval(tick, TICK_MS)
  void tick()
  console.log('✓ Finder lead reminder emails scheduled (every 60s)')
}

export function stopFinderLeadReminderScheduler(): void {
  if (timer) clearInterval(timer)
  timer = null
}
