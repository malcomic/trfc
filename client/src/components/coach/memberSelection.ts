import type { BroadcastRecipient, MemberGender, MemberStage } from '../../api/coaches'

/** Most members one message can reach. The server enforces the same limit. */
export const BROADCAST_MAX = 70

export interface PickableMember {
  participantId: string
  participantName: string
  programId: string
  stage: MemberStage
  gender: MemberGender | null
}

export interface MemberPickFilters {
  search: string
  stage: MemberStage | 'all'
  gender: MemberGender | 'all'
  program: string
}

export const EMPTY_PICK_FILTERS: MemberPickFilters = { search: '', stage: 'all', gender: 'all', program: 'all' }

/** One member in one program. The same person in two programs is two rows. */
export const memberKey = (m: Pick<PickableMember, 'programId' | 'participantId'>) => `${m.programId}:${m.participantId}`

export function filterMembers<T extends PickableMember>(members: T[], filters: MemberPickFilters): T[] {
  const search = filters.search.trim().toLowerCase()
  return members.filter(
    (m) =>
      (!search || m.participantName.toLowerCase().includes(search)) &&
      (filters.stage === 'all' || m.stage === filters.stage) &&
      (filters.gender === 'all' || m.gender === filters.gender) &&
      (filters.program === 'all' || m.programId === filters.program)
  )
}

export function toggleKey(selected: ReadonlySet<string>, key: string, max: number = BROADCAST_MAX): Set<string> {
  const next = new Set(selected)
  if (next.has(key)) next.delete(key)
  else if (next.size < max) next.add(key)
  return next
}

export function allInViewSelected(selected: ReadonlySet<string>, view: PickableMember[]): boolean {
  return view.length > 0 && view.every((m) => selected.has(memberKey(m)))
}

/** Adds everyone in view, stopping at the limit. Members already chosen outside the view stay chosen. */
export function selectAllInView(
  selected: ReadonlySet<string>,
  view: PickableMember[],
  max: number = BROADCAST_MAX
): Set<string> {
  const next = new Set(selected)
  for (const m of view) {
    if (next.size >= max) break
    next.add(memberKey(m))
  }
  return next
}

/** Removes everyone in view from the selection. */
export function clearView(selected: ReadonlySet<string>, view: PickableMember[]): Set<string> {
  const next = new Set(selected)
  for (const m of view) next.delete(memberKey(m))
  return next
}

export function toRecipients(selected: ReadonlySet<string>, members: PickableMember[]): BroadcastRecipient[] {
  return members.filter((m) => selected.has(memberKey(m))).map((m) => ({ programId: m.programId, userId: m.participantId }))
}
