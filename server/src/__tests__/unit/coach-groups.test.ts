import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn() }))

import { query } from '../../config/db.js'
import {
  buildWeekSheetPayload,
  canPostInGroup,
  computeGroupStats,
  ensureProgramGroups,
  GroupError,
  mondayOfNairobiWeek,
  normalizeAutoPostSettings,
  validateGroupMessageBody,
  validateReactionEmoji,
} from '../../utils/coachGroups.js'
import { COACH_WEEKLY_POSTS_TARGET, GROUP_MESSAGE_MAX_LENGTH } from '../../config/coaching.js'

beforeEach(() => {
  vi.mocked(query).mockReset()
})

describe('group rules', () => {
  it('validates message body and reaction allowlist', () => {
    expect(validateGroupMessageBody('  Hello team  ')).toBe('Hello team')
    expect(() => validateGroupMessageBody('   ')).toThrow(GroupError)
    expect(() => validateGroupMessageBody('a'.repeat(GROUP_MESSAGE_MAX_LENGTH + 1))).toThrow(GroupError)
    expect(validateReactionEmoji('clap')).toBe('clap')
    expect(() => validateReactionEmoji('rocket')).toThrow(GroupError)
  })

  it('normalises auto-post settings with defaults', () => {
    expect(normalizeAutoPostSettings(null)).toEqual({
      first_session: true,
      full_week: true,
      streak: true,
      finished: true,
    })
    expect(normalizeAutoPostSettings({ first_session: false, streak: false })).toEqual({
      first_session: false,
      full_week: true,
      streak: false,
      finished: true,
    })
  })

  it('enforces posting mode, stage, and archive rules', () => {
    expect(canPostInGroup({ role: 'coach', postingMode: 'coaches_only', archivedAt: null }).allowed).toBe(true)
    expect(canPostInGroup({ role: 'coach', postingMode: 'everyone', archivedAt: '2026-12-01' }).allowed).toBe(false)
    expect(canPostInGroup({ role: 'member', stage: 'active', postingMode: 'everyone', archivedAt: null }).allowed).toBe(true)
    expect(canPostInGroup({ role: 'member', stage: 'active', postingMode: 'coaches_only', archivedAt: null }).allowed).toBe(false)
    expect(canPostInGroup({ role: 'member', stage: 'frozen', postingMode: 'everyone', archivedAt: null }).allowed).toBe(false)
    expect(canPostInGroup({ role: 'member', stage: 'finished', postingMode: 'everyone', archivedAt: null }).allowed).toBe(false)
    expect(canPostInGroup({ role: 'member', stage: 'dropped', postingMode: 'everyone', archivedAt: null }).allowed).toBe(false)
  })

  it('builds a week sheet payload from published content', () => {
    const content = {
      weeks: [
        { week: 1, title: 'Ease in', days: [{ day: 1, kind: 'workout' }, { day: 2, kind: 'rest' }, { day: 3, kind: 'workout' }] },
      ],
    } as any
    const sheet = buildWeekSheetPayload(content, 1)
    expect(sheet.meta).toEqual({ week: 1, title: 'Ease in', summary: '2 planned workouts this week.', days: 2 })
    expect(sheet.body).toContain('Week 1 sheet: Ease in')
    expect(() => buildWeekSheetPayload(content, 9)).toThrow(GroupError)
  })

  it('computes Monday 00:00 EAT for the current Nairobi week', () => {
    // Wednesday 2026-12-09 10:00 EAT = 07:00 UTC -> Monday 2026-12-07 00:00 EAT = 2026-12-06 21:00 UTC
    const monday = mondayOfNairobiWeek(new Date('2026-12-09T07:00:00Z'))
    expect(monday.toISOString()).toBe('2026-12-06T21:00:00.000Z')
  })

  it('computes right-panel stats: active, active this week, quiet 14+ days, coach posts', () => {
    const now = new Date('2026-12-20T10:00:00Z')
    const stats = computeGroupStats({
      programSlug: 'couch-to-5k',
      now,
      coachPostsThisWeek: 2,
      activeThisWeekUserIds: new Set(['u1', 'u3']),
      lastGroupActivityByUser: new Map([
        ['u1', new Date('2026-12-19T10:00:00Z')],
        ['u2', new Date('2026-12-01T10:00:00Z')], // 19 days quiet
      ]),
      members: [
        { userId: 'u1', name: 'Amina', stage: 'active', enrolledAt: new Date('2026-11-01T00:00:00Z') },
        { userId: 'u2', name: 'Brian', stage: 'active', enrolledAt: new Date('2026-11-01T00:00:00Z') },
        { userId: 'u3', name: 'Cate', stage: 'frozen', enrolledAt: new Date('2026-11-01T00:00:00Z') },
      ],
    })
    expect(stats.totalMembers).toBe(3)
    expect(stats.activeMembers).toBe(2)
    expect(stats.activeInGroupThisWeek).toBe(1) // frozen u3 excluded from active count
    expect(stats.quietMembers.map((q) => q.userId)).toEqual(['u2'])
    expect(stats.quietMembers[0].daysQuiet).toBe(19)
    expect(stats.coachPostsThisWeek).toBe(2)
    expect(stats.coachWeeklyTarget).toBe(COACH_WEEKLY_POSTS_TARGET)
  })

  it('creates both women and men groups idempotently', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    await ensureProgramGroups('foundations')
    expect(String(vi.mocked(query).mock.calls[0][0])).toContain("($1, 'woman'), ($1, 'man')")
    expect(vi.mocked(query).mock.calls[0][1]).toEqual(['foundations'])
  })
})
