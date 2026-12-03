import type { CoachMemberRow } from '../../api/coaches'
import { filterMembers, type MemberPickFilters } from './memberSelection'

export type FlagFilter = 'all' | 'any' | 'red' | 'orange'
export type MemberSort = 'flags' | 'name' | 'activity' | 'message'

export interface MemberRowFilters extends MemberPickFilters {
  /** A batch id, 'none' for rolling members, or 'all'. */
  batch: string
  flag: FlagFilter
}

export const EMPTY_ROW_FILTERS: MemberRowFilters = {
  search: '',
  stage: 'all',
  gender: 'all',
  program: 'all',
  batch: 'all',
  flag: 'all',
}

export const SORT_LABELS: Record<MemberSort, string> = {
  flags: 'Most flags first',
  name: 'Name',
  activity: 'Quietest first',
  message: 'Longest since you wrote',
}

export function filterMemberRows(rows: CoachMemberRow[], filters: MemberRowFilters): CoachMemberRow[] {
  return filterMembers(rows, filters).filter((m) => {
    if (filters.batch === 'none' && m.batch) return false
    if (filters.batch !== 'all' && filters.batch !== 'none' && m.batch?.id !== filters.batch) return false
    switch (filters.flag) {
      case 'red':
        return m.flags.red > 0
      case 'orange':
        return m.flags.orange > 0
      case 'any':
        return m.flags.red + m.flags.orange > 0
      default:
        return true
    }
  })
}

const time = (value: string | null) => (value ? new Date(value).getTime() : 0)

export function sortMemberRows(rows: CoachMemberRow[], sort: MemberSort): CoachMemberRow[] {
  const byName = (a: CoachMemberRow, b: CoachMemberRow) => a.participantName.localeCompare(b.participantName)
  const sorted = [...rows]
  switch (sort) {
    case 'name':
      return sorted.sort(byName)
    case 'activity':
      // No activity at all counts as the quietest.
      return sorted.sort((a, b) => time(a.lastActivityAt) - time(b.lastActivityAt) || byName(a, b))
    case 'message':
      return sorted.sort((a, b) => time(a.lastCoachMessageAt) - time(b.lastCoachMessageAt) || byName(a, b))
    default:
      return sorted.sort((a, b) => b.flags.red - a.flags.red || b.flags.orange - a.flags.orange || byName(a, b))
  }
}

/** Batches that appear in the rows, for the batch filter. */
export function batchOptions(rows: CoachMemberRow[]): { id: string; name: string }[] {
  const seen = new Map<string, string>()
  for (const m of rows) if (m.batch) seen.set(m.batch.id, `${m.programName} · ${m.batch.name}`)
  return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
}

/** "3 days ago", "today", "never" for a date, measured from `now`. */
export function agoLabel(value: string | null, now: Date = new Date()): string {
  if (!value) return 'Never'
  const days = Math.floor((now.getTime() - new Date(value).getTime()) / (24 * 60 * 60 * 1000))
  if (days <= 0) return 'Today'
  return days === 1 ? 'Yesterday' : `${days} days ago`
}
