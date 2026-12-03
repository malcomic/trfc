import { describe, expect, it } from 'vitest'
import {
  MAX_PHOTO_BYTES,
  dueCheckpoint,
  dueCheckpointText,
  formatKg,
  parseWeightInput,
  photoColumns,
  validateProgressForm,
  weightChangeLabel,
  weightSeries,
  type CheckpointStatus,
  type ProgressEntry,
} from '../../api/memberProgress'

const entry = (over: Partial<ProgressEntry>): ProgressEntry => ({
  id: 'e',
  checkpoint: 'start',
  weightKg: null,
  takenOn: '2026-12-01',
  createdAt: '2026-12-01T08:00:00Z',
  photos: [],
  ...over,
})

const limits = { minKg: 25, maxKg: 400 }

describe('checkpoint cards', () => {
  const statuses = (...states: ('not_open' | 'due' | 'done')[]): CheckpointStatus[] =>
    states.map((state, i) => ({ checkpoint: (['start', 'halfway', 'finish'] as const)[i], state, opensAtWeek: i + 1 }))

  it('picks the first due checkpoint, or nothing', () => {
    expect(dueCheckpoint(statuses('done', 'due', 'not_open'))?.checkpoint).toBe('halfway')
    expect(dueCheckpoint(statuses('done', 'not_open', 'not_open'))).toBeNull()
    expect(dueCheckpoint([])).toBeNull()
  })

  it('words the prompt for each checkpoint', () => {
    expect(dueCheckpointText('start')).toBe('Start photos and weight due')
    expect(dueCheckpointText('halfway')).toBe('Halfway photos and weight due')
    expect(dueCheckpointText('finish')).toBe('Finish photos and weight due')
  })
})

describe('weight helpers', () => {
  it('orders weigh-ins by date and leaves out entries with no weight', () => {
    const series = weightSeries([
      entry({ id: 'b', checkpoint: 'halfway', weightKg: 70, takenOn: '2026-12-20' }),
      entry({ id: 'a', checkpoint: 'start', weightKg: 72.5, takenOn: '2026-12-01' }),
      entry({ id: 'c', checkpoint: 'extra', weightKg: null, takenOn: '2026-12-10' }),
    ])
    expect(series.map((p) => p.kg)).toEqual([72.5, 70])
  })

  it('describes the change without floating point noise', () => {
    expect(weightChangeLabel([])).toBeNull()
    expect(weightChangeLabel([{ takenOn: 'a', kg: 72.5, checkpoint: 'start' }])).toBeNull()
    expect(
      weightChangeLabel([
        { takenOn: 'a', kg: 72.6, checkpoint: 'start' },
        { takenOn: 'b', kg: 70.3, checkpoint: 'finish' },
      ])
    ).toBe('Down 2.3 kg')
    expect(
      weightChangeLabel([
        { takenOn: 'a', kg: 60, checkpoint: 'start' },
        { takenOn: 'b', kg: 61, checkpoint: 'finish' },
      ])
    ).toBe('Up 1 kg')
    expect(formatKg(72.50001)).toBe('72.5 kg')
  })
})

describe('photo comparison', () => {
  it('makes one column per checkpoint with photos, start before halfway before finish', () => {
    const photo = (id: string, angle: 'front' | 'side' | 'back') => ({ id, angle })
    const columns = photoColumns([
      entry({ id: 'f', checkpoint: 'finish', photos: [photo('3', 'front')] }),
      entry({ id: 'n', checkpoint: 'extra', photos: [] }),
      entry({ id: 's', checkpoint: 'start', photos: [photo('1', 'front'), photo('2', 'side')] }),
    ])
    expect(columns.map((c) => c.entry.id)).toEqual(['s', 'f'])
    expect(Object.keys(columns[0].byAngle).sort()).toEqual(['front', 'side'])
  })
})

describe('weigh-in form checks', () => {
  it('needs a weight or a photo', () => {
    expect(validateProgressForm({ weightKg: '', photos: {}, limits })).toMatch(/weight or at least one photo/)
    expect(validateProgressForm({ weightKg: ' ', photos: {}, limits })).not.toBeNull()
  })

  it('accepts a comma or a dot and one decimal', () => {
    expect(parseWeightInput('72,5')).toBe(72.5)
    expect(parseWeightInput('72.5')).toBe(72.5)
    expect(parseWeightInput('')).toBeNull()
    expect(parseWeightInput('72.55')).toBeNaN()
    expect(parseWeightInput('abc')).toBeNaN()
    expect(validateProgressForm({ weightKg: '72,5', photos: {}, limits })).toBeNull()
  })

  it('keeps the weight inside the allowed range', () => {
    expect(validateProgressForm({ weightKg: '24.9', photos: {}, limits })).toMatch(/between 25 and 400/)
    expect(validateProgressForm({ weightKg: '401', photos: {}, limits })).toMatch(/between 25 and 400/)
    expect(validateProgressForm({ weightKg: '25', photos: {}, limits })).toBeNull()
    expect(validateProgressForm({ weightKg: '400', photos: {}, limits })).toBeNull()
  })

  it('accepts photos alone and rejects ones over 5 MB', () => {
    expect(validateProgressForm({ weightKg: '', photos: { front: { size: 1000 } }, limits })).toBeNull()
    expect(validateProgressForm({ weightKg: '', photos: { side: { size: MAX_PHOTO_BYTES + 1 } }, limits })).toMatch(/side photo is over 5 MB/)
  })
})
