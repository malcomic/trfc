import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn() }))
vi.mock('../../utils/groupWsHub.js', () => ({ broadcastGroupEvent: vi.fn() }))
vi.mock('../../utils/programCatalog.js', () => ({
  getPublishedContent: vi.fn(async () => ({
    weeks: [{ week: 1, days: [{ day: 1, kind: 'workout' }, { day: 2, kind: 'rest' }] }],
  })),
}))

import { query } from '../../config/db.js'
import { broadcastGroupEvent } from '../../utils/groupWsHub.js'
import { buildWinKey, formatAutoWinText, maybePostCheckinWins, maybePostSessionWins } from '../../utils/groupAutoPosts.js'

const rows = (list: unknown[]) => ({ rows: list, rowCount: list.length }) as any
const USER = '22222222-2222-4222-8222-222222222222'
const GROUP = '77777777-7777-4777-8777-777777777777'
const MSG = '88888888-8888-4888-8888-888888888888'

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(broadcastGroupEvent).mockReset()
})

describe('group auto-posts', () => {
  it('formats plain-language win text and stable dedup keys', () => {
    expect(formatAutoWinText({ winType: 'first_session', memberName: 'Amina Njoroge' })).toContain('Amina')
    expect(formatAutoWinText({ winType: 'full_week', memberName: 'Brian', week: 2 })).toContain('Week 2')
    expect(formatAutoWinText({ winType: 'streak', memberName: 'Cate', streak: 3 })).toContain('3-week')
    expect(formatAutoWinText({ winType: 'finished', memberName: 'Dan' })).toContain('finished')
    expect(buildWinKey('full_week', USER, 2)).toBe(`full_week:${USER}:2`)
  })

  it('posts first_session and full_week wins and broadcasts over WebSockets', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      const s = String(sql)
      if (s.includes('FROM program_session_progress')) return rows([{ week: 1, day: 1 }])
      if (s.includes('SELECT name, gender FROM users')) return rows([{ name: 'Amina Njoroge', gender: 'woman' }])
      if (s.includes('FROM coach_groups WHERE program_id')) {
        return rows([{ id: GROUP, auto_post_settings: { first_session: true, full_week: true, streak: true, finished: true }, archived_at: null }])
      }
      if (s.includes("meta->>'winKey'")) return rows([])
      if (s.includes('INSERT INTO coach_group_messages')) return rows([{ id: MSG }])
      if (s.includes('FROM coach_group_messages m')) {
        return rows([{ id: MSG, group_id: GROUP, sender_id: null, kind: 'auto_win', body: 'win', meta: {}, created_at: '2026-12-09T08:00:00Z' }])
      }
      return rows([])
    }) as any)

    await maybePostSessionWins(USER, 'foundations', 1)
    expect(broadcastGroupEvent).toHaveBeenCalledTimes(2)
  })

  it('skips auto-posting when the setting is turned off or already posted', async () => {
    vi.mocked(query).mockImplementation((async (sql: string) => {
      const s = String(sql)
      if (s.includes('SELECT name, gender FROM users')) return rows([{ name: 'Amina', gender: 'woman' }])
      if (s.includes('FROM coach_groups WHERE program_id')) {
        return rows([{ id: GROUP, auto_post_settings: { first_session: true, full_week: true, streak: true, finished: false }, archived_at: null }])
      }
      return rows([])
    }) as any)

    await maybePostCheckinWins(USER, 'foundations', 8, 8, true)
    expect(broadcastGroupEvent).not.toHaveBeenCalled()
  })
})
