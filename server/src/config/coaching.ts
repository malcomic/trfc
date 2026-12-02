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
