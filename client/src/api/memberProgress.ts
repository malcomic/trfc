export type Checkpoint = 'start' | 'halfway' | 'finish'
export type EntryCheckpoint = Checkpoint | 'extra'
export type CheckpointState = 'not_open' | 'due' | 'done'
export type PhotoAngle = 'front' | 'side' | 'back'

export const PHOTO_ANGLES: PhotoAngle[] = ['front', 'side', 'back']

export const CHECKPOINT_ORDER: Checkpoint[] = ['start', 'halfway', 'finish']

export const CHECKPOINT_LABELS: Record<EntryCheckpoint, string> = {
  start: 'Start',
  halfway: 'Halfway',
  finish: 'Finish',
  extra: 'Extra',
}

export const ANGLE_LABELS: Record<PhotoAngle, string> = {
  front: 'Front',
  side: 'Side',
  back: 'Back',
}

export interface CheckpointStatus {
  checkpoint: Checkpoint
  state: CheckpointState
  opensAtWeek: number
}

export interface ProgressPhoto {
  id: string
  angle: PhotoAngle
  /** Short-lived link. Only the coach view receives it with the entry. */
  url?: string
}

export interface ProgressEntry {
  id: string
  checkpoint: EntryCheckpoint
  weightKg: number | null
  takenOn: string
  createdAt: string
  photos: ProgressPhoto[]
}

export interface ProgressLimits {
  maxPhotos: number
  minKg: number
  maxKg: number
}

export interface MemberProgressState {
  consent: boolean
  checkpoints: CheckpointStatus[]
  entries: ProgressEntry[]
  limits: ProgressLimits
}

export interface WeightPoint {
  takenOn: string
  kg: number
  checkpoint: EntryCheckpoint
}

/** Weigh-ins in date order, entries without a weight left out. */
export function weightSeries(entries: ProgressEntry[]): WeightPoint[] {
  return entries
    .filter((e): e is ProgressEntry & { weightKg: number } => typeof e.weightKg === 'number')
    .map((e) => ({ takenOn: e.takenOn, kg: e.weightKg, checkpoint: e.checkpoint, created: e.createdAt }))
    .sort((a, b) => (a.takenOn === b.takenOn ? a.created.localeCompare(b.created) : a.takenOn.localeCompare(b.takenOn)))
    .map(({ takenOn, kg, checkpoint }) => ({ takenOn, kg, checkpoint }))
}

/** "Down 2.5 kg" or "Up 1 kg" between the first and last weigh-in, or null when there are fewer than two. */
export function weightChangeLabel(series: WeightPoint[]): string | null {
  if (series.length < 2) return null
  const diff = Math.round((series[series.length - 1].kg - series[0].kg) * 10) / 10
  if (diff === 0) return 'No change'
  return `${diff < 0 ? 'Down' : 'Up'} ${Math.abs(diff)} kg`
}

export function formatKg(kg: number): string {
  return `${Math.round(kg * 10) / 10} kg`
}

/** One column per checkpoint that has photos, so the coach can compare the same angle over time. */
export function photoColumns(entries: ProgressEntry[]): { entry: ProgressEntry; byAngle: Partial<Record<PhotoAngle, ProgressPhoto>> }[] {
  const order: EntryCheckpoint[] = ['start', 'halfway', 'finish', 'extra']
  return entries
    .filter((e) => e.photos.length > 0)
    .sort((a, b) => {
      const byCheckpoint = order.indexOf(a.checkpoint) - order.indexOf(b.checkpoint)
      return byCheckpoint !== 0 ? byCheckpoint : a.takenOn.localeCompare(b.takenOn)
    })
    .map((entry) => ({
      entry,
      byAngle: Object.fromEntries(entry.photos.map((p) => [p.angle, p])) as Partial<Record<PhotoAngle, ProgressPhoto>>,
    }))
}

/** The checkpoint the member should be asked about now, or null when nothing is due. */
export function dueCheckpoint(checkpoints: CheckpointStatus[]): CheckpointStatus | null {
  return checkpoints.find((c) => c.state === 'due') ?? null
}

export function dueCheckpointText(checkpoint: Checkpoint): string {
  return `${CHECKPOINT_LABELS[checkpoint]} photos and weight due`
}

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024

/** Reads "72,5" or "72.5". Returns null when it is empty and NaN when it is not a number. */
export function parseWeightInput(value: string): number | null {
  const text = value.trim().replace(',', '.')
  if (!text) return null
  return /^\d+(\.\d)?$/.test(text) ? Number(text) : Number.NaN
}

/** The first thing wrong with a weigh-in form, in plain words, or null when it can be sent. */
export function validateProgressForm(input: {
  weightKg: string
  photos: Partial<Record<PhotoAngle, { size: number }>>
  limits: Pick<ProgressLimits, 'minKg' | 'maxKg'>
}): string | null {
  const weight = parseWeightInput(input.weightKg)
  const photos = PHOTO_ANGLES.filter((a) => input.photos[a])
  if (weight === null && photos.length === 0) return 'Add a weight or at least one photo'
  if (weight !== null) {
    if (Number.isNaN(weight)) return 'Enter your weight in kg, with one decimal at most'
    if (weight < input.limits.minKg || weight > input.limits.maxKg) {
      return `Weight must be between ${input.limits.minKg} and ${input.limits.maxKg} kg`
    }
  }
  for (const angle of photos) {
    if ((input.photos[angle]?.size ?? 0) > MAX_PHOTO_BYTES) return `The ${angle.toLowerCase()} photo is over 5 MB`
  }
  return null
}
