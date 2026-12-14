/** Coaching rules decided with Coach Maurice (24 November). The coach cannot change these. */

/** Most members a coach can hold across all their groups. */
export const COACH_MEMBER_LIMIT = 70

/** A coach should reply to a member within this many hours. */
export const REPLY_TARGET_HOURS = 6

/** A member is active if they sent a sheet or check-in within this many days; otherwise they have dropped out. */
export const ACTIVE_WINDOW_DAYS = 14

/** A member with no sheet or check-in for this many days is quiet. */
export const QUIET_DAYS = 7

/** A member the coach has not messaged for this many days shows under "not messaged lately". */
export const NOT_MESSAGED_DAYS = 7

/** A rolling member with no activity yet counts as "registered" for this many days after joining. */
export const REGISTERED_GRACE_DAYS = 7

/** One freeze per program, one whole week. */
export const FREEZE_DAYS = 7

/** Reply times are averaged over this many days. */
export const REPLY_WINDOW_DAYS = 30

/** A member who joined within this many days is "new this week". */
export const NEW_MEMBER_DAYS = 7

/** Wins feed: how far back to look and how many to show. */
export const WIN_WINDOW_DAYS = 14
export const WINS_LIMIT = 30

/** Check-ins in this many weeks in a row count as a streak win. */
export const STREAK_WEEKS = 3

/** Members in their last this-many weeks show under "phase ending". */
export const PHASE_ENDING_WEEKS = 2

/** The sign-ins line on Home waits until the log covers this many days. */
export const SIGNIN_MIN_DAYS = 14

export const SAVED_REPLY_LIMIT = 30
export const SAVED_REPLY_MAX_LENGTH = 1000

/** Most members one "new message" can reach. */
export const BROADCAST_MAX = 70

/** Weeks shown in the Home activity chart and the Members compliance cells. */
export const ACTIVITY_CHART_WEEKS = 8
export const COMPLIANCE_WEEKS = 4

/** The coach wrote last and the member has not answered for this many days: "not responded lately". */
export const NOT_RESPONDED_DAYS = 5

/** Private coach notes about one member. */
export const COACH_NOTE_MAX_LENGTH = 2000
export const COACH_NOTES_LIMIT = 200

/** Progress entries: weigh-ins and photos. */
export const PROGRESS_MAX_PHOTOS = 3
export const PROGRESS_EXTRA_ENTRIES_LIMIT = 60
export const PROGRESS_MIN_WEIGHT_KG = 25
export const PROGRESS_MAX_WEIGHT_KG = 400
/** How long a signed photo link works. */
export const PROGRESS_PHOTO_LINK_SECONDS = 300

/** Group chat rules. */
export const COACH_WEEKLY_POSTS_TARGET = 3
export const GROUP_QUIET_DAYS = 14
export const GROUP_MESSAGE_MAX_LENGTH = 2000
export const GROUP_REACTIONS = ['clap', 'fire', 'muscle', 'heart'] as const
export type GroupReaction = (typeof GROUP_REACTIONS)[number]

/** Sunday check-in: fixed 20:00 EAT, reminders Saturday evening and one hour before. */
export const SUNDAY_CALL_HOUR_EAT = 20
export const SUNDAY_REMINDER_SATURDAY_HOUR_EAT = 18
export const SUNDAY_REMINDER_HOUR_BEFORE_EAT = 19
/** Member app shows the Zoom link from this hour on Saturday. */
export const SUNDAY_LINK_VISIBLE_SATURDAY_HOUR_EAT = 12

export const SUNDAY_ATTENDANCE = ['joined_live', 'watched_recording', 'missed'] as const
export type SundayAttendanceStatus = (typeof SUNDAY_ATTENDANCE)[number]

export const SUNDAY_REMINDER_STAGES = ['saturday_eve', 'hour_before'] as const
export type SundayReminderStage = (typeof SUNDAY_REMINDER_STAGES)[number]

export const SUNDAY_REMINDER_CHANNELS = ['email', 'group'] as const
export type SundayReminderChannel = (typeof SUNDAY_REMINDER_CHANNELS)[number]

export const DEFAULT_SUNDAY_AGENDA = {
  week_went: "How everyone's week went and wins of the week",
  wins: '',
  insights: 'What the group did well and what to fix',
  next_week: 'Preview of the next week',
  questions: 'Open questions',
} as const

export const PROGRAM_NOTE_MAX_LENGTH = 4000
export const PROGRAM_REPORT_MAX_LENGTH = 2000

export const DEFAULT_AVAILABILITY_NOTE = 'Replies within 6 hours'
/** Monday–Friday 09:00–17:00 Nairobi (weekday 1–5). */
export const DEFAULT_AVAILABILITY_SLOTS: Array<{ weekday: number; startMinute: number; endMinute: number }> = [
  { weekday: 1, startMinute: 9 * 60, endMinute: 17 * 60 },
  { weekday: 2, startMinute: 9 * 60, endMinute: 17 * 60 },
  { weekday: 3, startMinute: 9 * 60, endMinute: 17 * 60 },
  { weekday: 4, startMinute: 9 * 60, endMinute: 17 * 60 },
  { weekday: 5, startMinute: 9 * 60, endMinute: 17 * 60 },
]

export const SESSION_KINDS = ['qa', 'graduation', 'saturday_run'] as const
export type SessionKind = (typeof SESSION_KINDS)[number]

export const SESSION_REPEATS = ['none', 'weekly', 'monthly'] as const
export type SessionRepeat = (typeof SESSION_REPEATS)[number]

export const SESSION_ATTENDANCE = ['attended', 'missed'] as const
export type SessionAttendanceStatus = (typeof SESSION_ATTENDANCE)[number]

/** Cap how many future instances a repeating session creates. */
export const SESSION_REPEAT_MAX_INSTANCES = 12
export const SESSION_DEFAULT_SEAT_LIMIT = 70
export const SESSION_TITLE_MAX_LENGTH = 120
export const SESSION_DESCRIPTION_MAX_LENGTH = 2000

/** Share of paid program amount owed to the assigned coach (admin must approve before payout). */
export const COACH_PROGRAM_COMMISSION_RATE = 0.3

export const COACH_COMMISSION_STATUSES = ['pending', 'approved', 'paid', 'reversed'] as const
export type CoachCommissionStatus = (typeof COACH_COMMISSION_STATUSES)[number]
