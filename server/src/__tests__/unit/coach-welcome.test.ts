import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import {
  DEFAULT_WELCOME_TEMPLATE,
  goalPhrase,
  normalizeWelcomeTemplate,
  renderWelcome,
  sendWelcomeMessage,
} from '../../utils/coachWelcome.js'

const COACH = 'c0000000-0000-4000-8000-000000000001'
const USER = 'u0000000-0000-4000-8000-000000000001'

const values = {
  first_name: 'Amina',
  program: 'Run Club',
  coach_name: 'Maurice',
  batch_start: 'Saturday 12 December',
  goal: 'start running',
}

describe('renderWelcome', () => {
  it('fills every placeholder in the default template', () => {
    const text = renderWelcome(DEFAULT_WELCOME_TEMPLATE, values)
    expect(text).toContain('Hi Amina, welcome to Run Club!')
    expect(text).toContain("I'm Maurice, your coach.")
    expect(text).toContain('Your batch starts on Saturday 12 December.')
    expect(text).toContain('you want to start running')
    expect(text).not.toContain('{')
  })

  it('drops the sentence about the batch when there is none', () => {
    const text = renderWelcome(DEFAULT_WELCOME_TEMPLATE, { ...values, batch_start: null })
    expect(text).not.toContain('batch')
    expect(text).toContain('Hi Amina')
  })

  it('drops the sentence about the goal when we do not know it', () => {
    const text = renderWelcome(DEFAULT_WELCOME_TEMPLATE, { ...values, goal: null })
    expect(text).not.toContain('you want to')
  })

  it('removes unknown placeholders', () => {
    expect(renderWelcome('Hello {first_name}. {oops}', values)).toBe('Hello Amina.')
  })
})

describe('normalizeWelcomeTemplate', () => {
  it('trims, and treats empty text as "use the default"', () => {
    expect(normalizeWelcomeTemplate('  Hi {first_name}  ')).toBe('Hi {first_name}')
    expect(normalizeWelcomeTemplate('   ')).toBeNull()
    expect(normalizeWelcomeTemplate(null)).toBeNull()
  })

  it('rejects text that is too long or not text', () => {
    expect(() => normalizeWelcomeTemplate('x'.repeat(1001))).toThrow()
    expect(() => normalizeWelcomeTemplate(5)).toThrow()
  })
})

describe('goalPhrase', () => {
  it('turns finder goals into phrases', () => {
    expect(goalPhrase('lose_fat')).toBe('lose fat')
    expect(goalPhrase('mystery')).toBeNull()
    expect(goalPhrase(undefined)).toBeNull()
  })
})

describe('sendWelcomeMessage', () => {
  type Handler = (sql: string) => { rows: any[] } | undefined
  const run = (overrides: Handler = () => undefined) => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      const custom = overrides(sql)
      if (custom) return custom
      if (sql.includes('FROM coach_program_assignments a') && sql.includes('JOIN users')) {
        return { rows: [{ id: COACH, name: 'Maurice' }] }
      }
      if (sql.includes('SELECT welcome_template')) return { rows: [{ welcome_template: null }] }
      if (sql.includes('FROM program_enrollments pe')) {
        return { rows: [{ name: 'Amina Wanjiru', program_name: 'Run Club', batch_start: '2026-12-12', goal: 'start_running' }] }
      }
      if (sql.includes('FROM coach_conversations') && sql.includes('WHERE program_id')) {
        return { rows: [{ id: 'conv-1' }] }
      }
      if (sql.includes("kind = 'welcome'")) return { rows: [] }
      if (sql.includes('INSERT INTO coach_messages')) {
        return { rows: [{ id: 'm1', sender_id: COACH, body: 'x', created_at: new Date(), read_at: null, kind: 'welcome' }] }
      }
      return { rows: [] }
    }) as any)
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends one welcome from the coach, marked as a welcome', async () => {
    run()
    expect(await sendWelcomeMessage({ userId: USER, programId: 'run-club' })).toBe(true)
    const insert = vi.mocked(query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO coach_messages'))!
    expect(insert[1]).toEqual(['conv-1', COACH, expect.stringContaining('Hi Amina'), 'welcome'])
  })

  it('does nothing when the program has no coach', async () => {
    run((sql) => (sql.includes('FROM coach_program_assignments a') ? { rows: [] } : undefined))
    expect(await sendWelcomeMessage({ userId: USER, programId: 'run-club' })).toBe(false)
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('INSERT INTO coach_messages'))).toBe(false)
  })

  it('does not send a second welcome', async () => {
    run((sql) => (sql.includes("kind = 'welcome'") ? { rows: [{ '?column?': 1 }] } : undefined))
    expect(await sendWelcomeMessage({ userId: USER, programId: 'run-club' })).toBe(false)
    expect(vi.mocked(query).mock.calls.some(([sql]) => String(sql).includes('INSERT INTO coach_messages'))).toBe(false)
  })

  it('never throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(query).mockRejectedValue(new Error('db down'))
    await expect(sendWelcomeMessage({ userId: USER, programId: 'run-club' })).resolves.toBe(false)
    spy.mockRestore()
  })

  it('stays quiet when the unique index rejects a duplicate', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    run((sql) => {
      if (sql.includes('INSERT INTO coach_messages')) throw Object.assign(new Error('dup'), { code: '23505' })
      return undefined
    })
    expect(await sendWelcomeMessage({ userId: USER, programId: 'run-club' })).toBe(false)
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
