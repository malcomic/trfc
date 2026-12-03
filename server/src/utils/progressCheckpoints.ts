export type Checkpoint = 'start' | 'halfway' | 'finish'
export type EntryCheckpoint = Checkpoint | 'extra'
export type CheckpointState = 'not_open' | 'due' | 'done'

export const CHECKPOINTS: Checkpoint[] = ['start', 'halfway', 'finish']
export const ENTRY_CHECKPOINTS: EntryCheckpoint[] = [...CHECKPOINTS, 'extra']

export interface CheckpointStatus {
  checkpoint: Checkpoint
  state: CheckpointState
  /** The program week that has to be open before this one is asked. */
  opensAtWeek: number
}

/** The week that counts as halfway. */
export function halfwayWeek(totalWeeks: number): number {
  return Math.ceil(totalWeeks / 2)
}

/**
 * Start opens with week 1, halfway when the middle week opens and finish when the last week opens.
 * Very short programs skip the checkpoints that would land on the same week as another one.
 * `openWeek` is the highest week the member can use, so batches and freezes are respected.
 */
export function checkpointStatuses(input: {
  totalWeeks: number
  openWeek: number
  done: ReadonlySet<string> | readonly string[]
}): CheckpointStatus[] {
  const { totalWeeks, openWeek } = input
  if (totalWeeks <= 0) return []
  const done = new Set(input.done)
  const weeks: { checkpoint: Checkpoint; opensAtWeek: number }[] = [{ checkpoint: 'start', opensAtWeek: 1 }]
  if (totalWeeks >= 4) weeks.push({ checkpoint: 'halfway', opensAtWeek: halfwayWeek(totalWeeks) })
  if (totalWeeks >= 2) weeks.push({ checkpoint: 'finish', opensAtWeek: totalWeeks })
  return weeks.map(({ checkpoint, opensAtWeek }) => ({
    checkpoint,
    opensAtWeek,
    state: done.has(checkpoint) ? 'done' : openWeek >= opensAtWeek ? 'due' : 'not_open',
  }))
}

export type CheckpointCheck = { ok: true } | { ok: false; error: string }

/** Whether the member can add an entry for this checkpoint now. Extra entries are always allowed. */
export function canAddEntry(checkpoint: EntryCheckpoint, statuses: CheckpointStatus[]): CheckpointCheck {
  if (checkpoint === 'extra') return { ok: true }
  const status = statuses.find((s) => s.checkpoint === checkpoint)
  if (!status) return { ok: false, error: 'This program does not ask for that one' }
  if (status.state === 'done') return { ok: false, error: 'You have already added this one' }
  if (status.state === 'not_open') return { ok: false, error: 'This one is not open yet' }
  return { ok: true }
}
