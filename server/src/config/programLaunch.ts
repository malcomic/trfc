import './env.js'
import { describeDay, isValidDay } from '../utils/nairobiDate.js'

/**
 * Paid programs can be bought and show up on the member dashboard, but stay locked until this day
 * (YYYY-MM-DD, Nairobi time). Empty or invalid means nothing is locked.
 * Read on every call so a changed value is picked up without code changes.
 */
export function paidProgramsOpenOn(): string {
  const value = (process.env.PAID_PROGRAMS_OPEN_ON ?? '').trim()
  return isValidDay(value) ? value : ''
}

export interface ProgramLock {
  opensOn: string
}

/** The 423 body for a paid program that has not opened yet. */
export function lockedBody(lock: ProgramLock) {
  return { error: `Your program opens on ${describeDay(lock.opensOn)}`, locked: true, opensOn: lock.opensOn };
}

/** Locked when the program costs money, a launch day is set and today is before it. Free programs never lock. */
export function paidProgramLock(
  price: unknown,
  today: string,
  opensOn: string = paidProgramsOpenOn()
): ProgramLock | null {
  const paid = Number(price ?? 0) > 0
  return paid && opensOn && today < opensOn ? { opensOn } : null
}
