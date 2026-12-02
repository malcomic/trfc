/** Calendar-day helpers in Nairobi time (UTC+3, no daylight saving). Dates are 'YYYY-MM-DD' strings. */

const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const dayString = (date: Date) => date.toISOString().slice(0, 10)

/** The calendar date in Nairobi at the given moment. */
export function nairobiToday(now: Date = new Date()): string {
  return dayString(new Date(now.getTime() + NAIROBI_OFFSET_MS))
}

export const toNairobiDate = nairobiToday

/** Parses a strict 'YYYY-MM-DD' string, or returns null. */
export function parseDay(value: unknown): Date | null {
  if (typeof value !== 'string' || !DAY_PATTERN.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || dayString(date) !== value ? null : date
}

export function isValidDay(value: unknown): value is string {
  return parseDay(value) !== null
}

export function addDays(day: string, days: number): string {
  const date = parseDay(day)
  if (!date) throw new Error(`Invalid date: ${day}`)
  return dayString(new Date(date.getTime() + days * DAY_MS))
}

/** Whole days from a to b (negative when b is earlier). */
export function daysBetween(a: string, b: string): number {
  const from = parseDay(a)
  const to = parseDay(b)
  if (!from || !to) throw new Error(`Invalid date: ${a} or ${b}`)
  return Math.round((to.getTime() - from.getTime()) / DAY_MS)
}

/** The first second-Saturday of a month that falls on or after the given day. */
export function secondSaturdayOnOrAfter(day: string): string {
  const start = parseDay(day)
  if (!start) throw new Error(`Invalid date: ${day}`)
  let year = start.getUTCFullYear()
  let month = start.getUTCMonth()
  for (let i = 0; i < 14; i++) {
    const first = new Date(Date.UTC(year, month, 1))
    const offset = (6 - first.getUTCDay() + 7) % 7
    const second = new Date(Date.UTC(year, month, 1 + offset + 7))
    if (second.getTime() >= start.getTime()) return dayString(second)
    month += 1
    if (month > 11) {
      month = 0
      year += 1
    }
  }
  throw new Error('No second Saturday found')
}

/** A day written for people, like "Saturday 12 December". Returns the input if it is not a valid day. */
export function describeDay(day: string): string {
  const date = parseDay(day)
  if (!date) return day
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(',', '')
}
