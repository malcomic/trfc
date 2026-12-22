/** Dates from the server are YYYY-MM-DD in Nairobi time. This writes one like "Saturday 12 December". */
export function formatProgramDay(day: string | null | undefined, withYear = false): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return day ?? ''
  const date = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return day
  return date
    .toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(withYear ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    })
    .replace(',', '')
}

/** The month of a server date, like "January". Empty if the date is not valid. */
export function formatProgramMonth(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return ''
  const date = new Date(`${day}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })
}

export type JoinErrorCode = 'GENDER_REQUIRED' | 'ENROLMENT_CLOSED' | 'COACH_FULL' | 'BATCH_FULL'

const JOIN_CODES: JoinErrorCode[] = ['GENDER_REQUIRED', 'ENROLMENT_CLOSED', 'COACH_FULL', 'BATCH_FULL']

/** The join rule the server refused, if that is what went wrong. */
export function joinErrorCode(err: any): JoinErrorCode | null {
  const code = err?.response?.data?.code
  return JOIN_CODES.includes(code) ? code : null
}

/** A message for a failed join. Adds the next batch date when enrolment is closed. */
export function joinErrorMessage(err: any, fallback: string): string {
  const data = err?.response?.data
  const base: string = data?.error || fallback
  if (data?.code === 'ENROLMENT_CLOSED' && data?.nextBatch?.startDate) {
    return `${base} The next batch starts on ${formatProgramDay(data.nextBatch.startDate)}.`
  }
  if (data?.code === 'GENDER_REQUIRED') {
    return `${base} You can set it under Settings.`
  }
  if (data?.code === 'BATCH_FULL') {
    return base
  }
  return base
}

/** A day written short, like "12 Dec". */
export function formatShortDay(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return day ?? ''
  const date = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return day
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
