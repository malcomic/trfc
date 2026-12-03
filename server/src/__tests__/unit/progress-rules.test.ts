import { describe, it, expect } from 'vitest'
import { canAddEntry, checkpointStatuses, halfwayWeek } from '../../utils/progressCheckpoints.js'
import {
  checkPhotoAngles,
  parseAngle,
  parseCheckpoint,
  parseWeightKg,
  ProgressError,
  requireSomething,
} from '../../utils/progressEntry.js'
import { CoachNoteError, normalizeNoteBody } from '../../utils/coachNotes.js'

const states = (totalWeeks: number, openWeek: number, done: string[] = []) =>
  Object.fromEntries(checkpointStatuses({ totalWeeks, openWeek, done }).map((s) => [s.checkpoint, s.state]))

describe('checkpointStatuses', () => {
  it('opens start with week 1, halfway at the middle week and finish at the last week', () => {
    expect(states(8, 0)).toEqual({ start: 'not_open', halfway: 'not_open', finish: 'not_open' })
    expect(states(8, 1)).toEqual({ start: 'due', halfway: 'not_open', finish: 'not_open' })
    expect(states(8, 4)).toEqual({ start: 'due', halfway: 'due', finish: 'not_open' })
    expect(states(8, 8)).toEqual({ start: 'due', halfway: 'due', finish: 'due' })
  })

  it('marks finished entries done whatever the week', () => {
    expect(states(8, 5, ['start', 'halfway'])).toEqual({ start: 'done', halfway: 'done', finish: 'not_open' })
  })

  it('finds the halfway week', () => {
    expect(halfwayWeek(8)).toBe(4)
    expect(halfwayWeek(9)).toBe(5)
  })

  it('skips checkpoints that would land on the same week in short programs', () => {
    expect(Object.keys(states(3, 3))).toEqual(['start', 'finish'])
    expect(Object.keys(states(1, 1))).toEqual(['start'])
    expect(checkpointStatuses({ totalWeeks: 0, openWeek: 0, done: [] })).toEqual([])
  })
})

describe('canAddEntry', () => {
  const statuses = checkpointStatuses({ totalWeeks: 8, openWeek: 2, done: ['start'] })

  it('only allows a checkpoint that is open and not done', () => {
    expect(canAddEntry('start', statuses)).toEqual({ ok: false, error: 'You have already added this one' })
    expect(canAddEntry('halfway', statuses)).toEqual({ ok: false, error: 'This one is not open yet' })
    expect(canAddEntry('finish', statuses).ok).toBe(false)
  })

  it('allows an open checkpoint and always allows extra entries', () => {
    const open = checkpointStatuses({ totalWeeks: 8, openWeek: 4, done: [] })
    expect(canAddEntry('halfway', open)).toEqual({ ok: true })
    expect(canAddEntry('extra', statuses)).toEqual({ ok: true })
  })

  it('refuses a checkpoint the program does not ask for', () => {
    const short = checkpointStatuses({ totalWeeks: 3, openWeek: 3, done: [] })
    expect(canAddEntry('halfway', short).ok).toBe(false)
  })
})

describe('parseWeightKg', () => {
  it('accepts kilograms with one decimal, and a comma', () => {
    expect(parseWeightKg('72.5')).toBe(72.5)
    expect(parseWeightKg('72,5')).toBe(72.5)
    expect(parseWeightKg(80)).toBe(80)
    expect(parseWeightKg('72.46')).toBe(72.5)
  })

  it('treats empty as no weight', () => {
    expect(parseWeightKg(undefined)).toBeNull()
    expect(parseWeightKg('')).toBeNull()
    expect(parseWeightKg('  ')).toBeNull()
  })

  it('rejects values outside 25 to 400 kg or that are not numbers', () => {
    for (const bad of ['24.9', '401', '0', '-5', 'abc', '7 2', '1e2', {}, ['70']]) {
      expect(() => parseWeightKg(bad as any)).toThrow(ProgressError)
    }
  })
})

describe('progress entry parsing', () => {
  it('reads checkpoints and angles', () => {
    expect(parseCheckpoint('halfway')).toBe('halfway')
    expect(parseAngle('side')).toBe('side')
    expect(() => parseCheckpoint('middle')).toThrow(ProgressError)
    expect(() => parseAngle('top')).toThrow(ProgressError)
  })

  it('allows three different angles at most', () => {
    expect(() => checkPhotoAngles(['front', 'side', 'back'])).not.toThrow()
    expect(() => checkPhotoAngles(['front', 'front'])).toThrow(/once/)
    expect(() => checkPhotoAngles(['front', 'side', 'back', 'front'] as any)).toThrow(/up to 3/)
  })

  it('needs a weight or a photo', () => {
    expect(() => requireSomething(null, 0)).toThrow(ProgressError)
    expect(() => requireSomething(70, 0)).not.toThrow()
    expect(() => requireSomething(null, 1)).not.toThrow()
  })
})

describe('normalizeNoteBody', () => {
  it('trims notes and rejects empty or long ones', () => {
    expect(normalizeNoteBody('  Prefers evenings  ')).toBe('Prefers evenings')
    expect(() => normalizeNoteBody('   ')).toThrow(CoachNoteError)
    expect(() => normalizeNoteBody(5)).toThrow(CoachNoteError)
    expect(() => normalizeNoteBody('x'.repeat(2001))).toThrow(CoachNoteError)
    expect(normalizeNoteBody('x'.repeat(2000))).toHaveLength(2000)
  })
})
