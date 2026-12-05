/** Nairobi (UTC+3) date helpers for the Find My Program early-join offer. */

const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000

export interface OfferBonusConfig {
  number: number
  title: string
  body: string
  arrives: string
  /** Nairobi calendar day the bonus stays open through 23:59:59.999. Null = open through offer end. */
  closesAt: string | null
}

export interface OfferWeekWindow {
  count: number
  label: string
  /** Inclusive Nairobi start YYYY-MM-DD */
  start: string
  /** Inclusive Nairobi end YYYY-MM-DD */
  end: string
}

export interface OfferScheduleConfig {
  /** Last Nairobi calendar day of the offer (inclusive), YYYY-MM-DD */
  endsAt: string
  weekWindows: OfferWeekWindow[]
  bonuses: OfferBonusConfig[]
}

export type BonusPillKind = 'open' | 'closes'

export interface ResolvedBonus extends OfferBonusConfig {
  open: boolean
  pillKind: BonusPillKind
  pillLabel: string
}

export interface OfferSchedule {
  ended: boolean
  openCount: number
  activeWeekIndex: number
  statusTitle: string
  statusSubline: string | null
  bonuses: ResolvedBonus[]
}

/** Nairobi calendar date YYYY-MM-DD at the given instant. */
export function nairobiDayString(now: Date = new Date()): string {
  return new Date(now.getTime() + NAIROBI_OFFSET_MS).toISOString().slice(0, 10)
}

/**
 * Instant when the Nairobi calendar day after `iso` starts.
 * A bonus with closesAt = iso stays open while now < this value (through 23:59:59.999 EAT).
 */
export function nairobiDayEndExclusiveMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d + 1) - NAIROBI_OFFSET_MS
}

function utcNoonFromDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

function formatShortDate(iso: string): string {
  return utcNoonFromDay(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

function formatWeekdayLong(iso: string): string {
  return utcNoonFromDay(iso).toLocaleDateString('en-GB', {
    weekday: 'long',
    timeZone: 'UTC',
  })
}

function formatClosesPill(iso: string): string {
  const date = utcNoonFromDay(iso)
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
  const dayMonth = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return `Closes ${weekday} ${dayMonth}`
}

function formatOpenUntilPill(endsAt: string): string {
  const dayMonth = utcNoonFromDay(endsAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  return `Open until ${dayMonth}`
}

/** Bonus is still available through end of its close day in Nairobi (or through offer end). */
function isBonusOpen(bonus: OfferBonusConfig, now: Date, endsAt: string): boolean {
  if (bonus.closesAt) {
    return now.getTime() < nairobiDayEndExclusiveMs(bonus.closesAt)
  }
  return now.getTime() < nairobiDayEndExclusiveMs(endsAt)
}

export function resolveOfferSchedule(config: OfferScheduleConfig, now: Date = new Date()): OfferSchedule {
  const today = nairobiDayString(now)
  const ended = now.getTime() >= nairobiDayEndExclusiveMs(config.endsAt)

  const bonuses: ResolvedBonus[] = config.bonuses.map((bonus) => {
    const open = !ended && isBonusOpen(bonus, now, config.endsAt)
    if (bonus.closesAt) {
      return {
        ...bonus,
        open,
        pillKind: 'closes' as const,
        pillLabel: formatClosesPill(bonus.closesAt),
      }
    }
    return {
      ...bonus,
      open,
      pillKind: 'open' as const,
      pillLabel: formatOpenUntilPill(config.endsAt),
    }
  })

  const openBonuses = bonuses.filter((b) => b.open)
  const openCount = openBonuses.length

  const nextLeaving = openBonuses
    .filter((b) => b.closesAt)
    .sort((a, b) => a.closesAt!.localeCompare(b.closesAt!))[0]

  let activeWeekIndex = -1
  for (let i = 0; i < config.weekWindows.length; i++) {
    const window = config.weekWindows[i]
    if (today >= window.start && today <= window.end) {
      activeWeekIndex = i
      break
    }
  }
  if (!ended && activeWeekIndex < 0 && today < config.weekWindows[0].start) {
    activeWeekIndex = 0
  }
  if (!ended && activeWeekIndex < 0) {
    activeWeekIndex = config.weekWindows.length - 1
  }

  let statusTitle: string
  let statusSubline: string | null = null
  if (ended) {
    statusTitle = 'This early-join offer has ended'
  } else if (openCount === 0) {
    statusTitle = 'No bonuses left in this offer'
  } else {
    statusTitle =
      openCount === config.bonuses.length
        ? `Today: all ${openCount} bonuses are open`
        : `Today: ${openCount} bonus${openCount === 1 ? '' : 'es'} ${openCount === 1 ? 'is' : 'are'} open`
    if (nextLeaving?.closesAt) {
      const weekday = formatWeekdayLong(nextLeaving.closesAt)
      statusSubline = `Next to go on ${weekday} ${formatShortDate(nextLeaving.closesAt)}: ${nextLeaving.title}`
    }
  }

  return {
    ended,
    openCount,
    activeWeekIndex,
    statusTitle,
    statusSubline,
    bonuses,
  }
}
