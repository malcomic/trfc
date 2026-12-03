import type { ActivitySeries, CoachWin } from '../../../api/coaches'

export function formatAverageReply(hours: number | null): string {
  if (hours === null) return 'No replies yet'
  return hours < 1 ? '<1h' : `${hours.toFixed(1)}h`
}

/** "3h", "1 day", "2 days" for how long a member has waited. */
export function formatWaiting(hours: number): string {
  if (hours < 1) return 'under an hour'
  if (hours < 24) return `${Math.floor(hours)}h`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'}`
}

/** Puts the member's first name where the coach wrote {first_name}. */
export function fillFirstName(text: string, fullName: string | null | undefined): string {
  const first = (fullName ?? '').trim().split(/\s+/)[0] || 'there'
  return text.replace(/\{first_name\}/g, first)
}

/** A plain sentence about a win. */
export function winSentence(win: Pick<CoachWin, 'type' | 'participantName' | 'programName' | 'week' | 'streak'>): string {
  const name = win.participantName
  switch (win.type) {
    case 'joined':
      return `${name} joined ${win.programName}`
    case 'first_session':
      return `${name} finished their first session`
    case 'checkin':
      return `${name} sent the week ${win.week} check-in`
    case 'full_week':
      return `${name} finished every session in week ${win.week}`
    case 'streak':
      return `${name} has sent ${win.streak} check-ins in a row`
    case 'finished':
      return `${name} finished ${win.programName}`
  }
}

/** The message sent by the one-tap reply. {first_name} is filled in before sending. */
export function winDefaultReply(win: Pick<CoachWin, 'type' | 'week' | 'streak' | 'programName'>): string {
  switch (win.type) {
    case 'joined':
      return `Welcome to ${win.programName}, {first_name}! Glad to have you. Tell me if you have any questions.`
    case 'first_session':
      return 'Well done on your first session, {first_name}! The first one is the hardest. Keep it going.'
    case 'checkin':
      return `Thanks for the week ${win.week} check-in, {first_name}. Well done.`
    case 'full_week':
      return `Every session in week ${win.week} done, {first_name}. That is a strong week. Well done!`
    case 'streak':
      return `${win.streak} check-ins in a row, {first_name}. That consistency is what gets results. Keep going!`
    case 'finished':
      return `You finished ${win.programName}, {first_name}! Well done. I am proud of you.`
  }
}

/** "3 Nov" from a 'YYYY-MM-DD' Monday. */
export function formatWeekStart(weekStart: string): string {
  const date = new Date(`${weekStart}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return weekStart
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export interface ChartRow {
  label: string
  workouts: number
  activeDays: number
  /** Null until the sign-in log is long enough to be meaningful. */
  signIns: number | null
}

export function chartRows(activity: ActivitySeries): ChartRow[] {
  return activity.weeks.map((w) => ({
    label: formatWeekStart(w.weekStart),
    workouts: w.workouts,
    activeDays: w.activeDays,
    signIns: activity.showSignIns ? w.signedInMembers : null,
  }))
}
