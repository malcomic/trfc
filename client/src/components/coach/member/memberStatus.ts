import type { CoachMemberRow } from '../../../api/coaches'

export type MemberAttentionKind = 'nudge' | 'attention' | 'on_track'
export type MemberAttentionFilter = 'all' | 'needs' | 'on_track'

type AttentionFields = Pick<CoachMemberRow, 'quiet' | 'flags'>

/** Flags win over quiet when both apply. */
export function memberAttentionKind(row: AttentionFields): MemberAttentionKind {
  if (row.flags.red > 0 || row.flags.orange > 0) return 'attention'
  if (row.quiet) return 'nudge'
  return 'on_track'
}

export function memberStatusLabel(kind: MemberAttentionKind): string {
  switch (kind) {
    case 'nudge':
      return 'NEEDS A NUDGE'
    case 'attention':
      return 'NEEDS ATTENTION'
    default:
      return 'ON TRACK'
  }
}

export function needsAttention(row: AttentionFields): boolean {
  return row.quiet || row.flags.red > 0 || row.flags.orange > 0
}

export function filterByAttention<T extends AttentionFields>(
  rows: T[],
  filter: MemberAttentionFilter
): T[] {
  if (filter === 'all') return rows
  if (filter === 'needs') return rows.filter(needsAttention)
  return rows.filter((r) => !needsAttention(r))
}

export function attentionCounts<T extends AttentionFields>(rows: T[]): {
  all: number
  needs: number
  onTrack: number
} {
  let needs = 0
  for (const row of rows) {
    if (needsAttention(row)) needs += 1
  }
  return { all: rows.length, needs, onTrack: rows.length - needs }
}
