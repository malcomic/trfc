import {
  SUNDAY_CALL_HOUR_EAT,
  type SundayReminderStage,
} from '../config/coaching.js'
import { sendEmail } from '../utils/emailService.js'
import {
  buildSundayCheckinReminderHTML,
  buildSundayCheckinReminderText,
  siteUrl,
  sundayCheckinReminderSubject,
} from '../utils/emailTemplates.js'
import { postSundayReminder } from '../utils/groupAutoPosts.js'
import { describeDay } from '../utils/nairobiDate.js'
import {
  claimSundayReminder,
  dueSundayReminderStage,
  ensureSundayOccurrence,
  listActiveMemberEmails,
  listEnabledSundayPrograms,
  upcomingSundayDate,
} from '../utils/sundayCheckin.js'

const TICK_MS = 60_000
const MAX_EMAILS_PER_TICK = 80

export interface SundayReminderTickResult {
  emails: number
  groups: number
  failed: number
}

function callWhenLabel(callDate: string): string {
  return `${describeDay(callDate)} at ${SUNDAY_CALL_HOUR_EAT}:00 EAT`
}

export async function runSundayCheckinReminderTick(now: Date = new Date()): Promise<SundayReminderTickResult> {
  const result: SundayReminderTickResult = { emails: 0, groups: 0, failed: 0 }
  const callDate = upcomingSundayDate()
  const stage = dueSundayReminderStage(callDate, now)
  if (!stage) return result

  const programs = await listEnabledSundayPrograms()
  for (const program of programs) {
    const occurrence = await ensureSundayOccurrence(program.programId, callDate)
    if (!occurrence?.zoomLink) continue

    const callWhen = callWhenLabel(callDate)
    const zoomLink = occurrence.zoomLink
    const programUrl = siteUrl(`/dashboard/programs/${program.programSlug}`)

    if (await claimSundayReminder(occurrence.id, 'group', stage)) {
      const posted = await postSundayReminder({
        programId: program.programId,
        occurrenceId: occurrence.id,
        stage,
        callWhen,
        zoomLink,
      })
      result.groups += posted
    }

    if (!(await claimSundayReminder(occurrence.id, 'email', stage))) continue

    const members = await listActiveMemberEmails(program.programId)
    let sentThisProgram = 0
    for (const member of members) {
      if (result.emails + sentThisProgram >= MAX_EMAILS_PER_TICK) break
      try {
        const emailResult = await sendEmail({
          to: member.email,
          subject: sundayCheckinReminderSubject(stage),
          html: buildSundayCheckinReminderHTML({
            memberName: member.name,
            programName: program.programName,
            callWhen,
            zoomLink,
            programUrl,
            stage,
          }),
          text: buildSundayCheckinReminderText({
            memberName: member.name,
            programName: program.programName,
            callWhen,
            zoomLink,
            programUrl,
            stage,
          }),
        })
        if (emailResult.success) sentThisProgram += 1
        else result.failed += 1
      } catch {
        result.failed += 1
      }
    }
    result.emails += sentThisProgram
  }

  return result
}

let timer: ReturnType<typeof setInterval> | null = null
let isRunning = false

async function tick(): Promise<void> {
  if (isRunning) return
  isRunning = true
  try {
    await runSundayCheckinReminderTick()
  } catch (error) {
    console.error('Sunday check-in reminder tick failed:', error)
  } finally {
    isRunning = false
  }
}

export function startSundayCheckinReminderScheduler(): void {
  if (process.env.SUNDAY_REMINDERS_ENABLED === 'false' || process.env.NODE_ENV === 'test') return
  if (timer) return
  void tick()
  timer = setInterval(tick, TICK_MS)
}

/** Exported for tests. */
export function __resetSundayReminderSchedulerForTests(): void {
  if (timer) clearInterval(timer)
  timer = null
  isRunning = false
}

export type { SundayReminderStage }
