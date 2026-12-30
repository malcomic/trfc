import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import {
  appendCaptainPoints,
  awardFollowUpPoints,
  awardScanPointsForCheckin,
  awardWelcomePoints,
  DEFAULT_CAPTAIN_POINTS_SETTINGS,
  getCaptainPointsSettings,
  invalidateCaptainPointsSettingsCache,
  scanPointsForEvent,
  whatsappAccountGoalPercent,
} from '../../utils/captainPoints.js'
import {
  confirmEventAttendance,
  recordRuleBreak,
} from '../../utils/captainDuties.js'

const CAPTAIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ADMIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ACTION = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const EVENT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const MEMBER = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const CHECKIN = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const REGION = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.mocked(query).mockReset()
  invalidateCaptainPointsSettingsCache()
})

describe('captain points settings', () => {
  it('returns defaults when settings row is missing', async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as any)
    const settings = await getCaptainPointsSettings({ fresh: true })
    expect(settings.welcomePoints).toBe(DEFAULT_CAPTAIN_POINTS_SETTINGS.welcomePoints)
    expect(settings.followUpCap).toBe(30)
    expect(settings.monthlySafeLine).toBe(100)
    expect(settings.captainPostPoints).toBe(3)
    expect(settings.captainPostCap).toBe(12)
    expect(settings.socialPostPoints).toBe(5)
    expect(settings.socialPostCap).toBe(4)
    expect(settings.eventFeedbackPoints).toBe(3)
    expect(settings.issueSolvePoints).toBe(5)
  })

  it('maps WhatsApp account share goals by month', () => {
    expect(whatsappAccountGoalPercent('2026-12')).toBe(30)
    expect(whatsappAccountGoalPercent('2027-01')).toBe(50)
    expect(whatsappAccountGoalPercent('2027-02')).toBe(60)
    expect(whatsappAccountGoalPercent('2027-03')).toBe(70)
  })
})

describe('appendCaptainPoints', () => {
  it('inserts a ledger row', async () => {
    vi.mocked(query).mockResolvedValue({
      rows: [{ id: ACTION, points: 2, kind: 'welcome', month: '2026-12' }],
    } as any)
    const row = await appendCaptainPoints({
      captainId: CAPTAIN,
      points: 2,
      kind: 'welcome',
      sourceType: 'captain_member_action',
      sourceId: ACTION,
    })
    expect(row?.points).toBe(2)
    expect(vi.mocked(query).mock.calls[0][0]).toContain('INSERT INTO captain_points_ledger')
  })

  it('returns null on unique source conflict (idempotent)', async () => {
    vi.mocked(query).mockRejectedValue({ code: '23505' })
    const row = await appendCaptainPoints({
      captainId: CAPTAIN,
      points: 2,
      kind: 'welcome',
      sourceType: 'captain_member_action',
      sourceId: ACTION,
    })
    expect(row).toBeNull()
  })
})

describe('scanPointsForEvent', () => {
  const settings = DEFAULT_CAPTAIN_POINTS_SETTINGS

  it('maps zone run to Saturday scan', () => {
    expect(scanPointsForEvent(settings, { points_kind: 'zone_run' })).toEqual({
      kind: 'scan_saturday',
      points: 1,
    })
  })

  it('maps community / common run', () => {
    expect(scanPointsForEvent(settings, { points_kind: 'common_run' })?.kind).toBe('scan_community')
    expect(scanPointsForEvent(settings, { is_community_run: true })?.kind).toBe('scan_community')
  })

  it('maps paid event kinds', () => {
    expect(scanPointsForEvent(settings, { points_kind: 'hike' })?.kind).toBe('scan_paid')
    expect(scanPointsForEvent(settings, { points_kind: 'marathon' })?.points).toBe(4)
  })
})

describe('auto awards', () => {
  it('awards welcome once via action source', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (sql.includes('FROM captain_points_settings')) return { rows: [] }
      if (sql.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: ACTION, points: 2, kind: 'welcome', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const row = await awardWelcomePoints(CAPTAIN, ACTION)
    expect(row?.kind).toBe('welcome')
    const insert = vi.mocked(query).mock.calls.find((c) =>
      String(c[0]).includes('INSERT INTO captain_points_ledger')
    )
    expect(insert?.[1]).toEqual(
      expect.arrayContaining([
        CAPTAIN,
        2,
        'welcome',
        expect.any(String),
        'Welcomed a new member',
        'captain_member_action',
        ACTION,
        null,
      ])
    )
  })

  it('caps follow-up points monthly', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (sql.includes('FROM captain_points_settings')) return { rows: [] }
      if (sql.includes('SUM(points)') && sql.includes('kind = $3')) {
        return { rows: [{ total: 30 }] }
      }
      return { rows: [] }
    })
    const row = await awardFollowUpPoints(CAPTAIN, ACTION)
    expect(row).toBeNull()
  })

  it('awards scan points to the member captain', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (sql.includes('FROM captain_points_settings')) {
        return { rows: [] }
      }
      if (sql.includes('SELECT captain_id FROM users')) {
        return { rows: [{ captain_id: CAPTAIN }] }
      }
      if (sql.includes('INSERT INTO captain_points_ledger') && sql.includes('$3')) {
        return { rows: [{ id: CHECKIN, points: 1, kind: 'scan_saturday', month: '2026-12' }] }
      }
      if (sql.includes("kind = 'signup_activity'")) {
        return { rows: [{ '?column?': 1 }] }
      }
      return { rows: [] }
    })
    const row = await awardScanPointsForCheckin({
      memberId: MEMBER,
      checkinId: CHECKIN,
      event: { points_kind: 'zone_run' },
    })
    expect(row?.kind).toBe('scan_saturday')
  })
})

describe('admin confirm paths', () => {
  it('awards present community points when confirmed present', async () => {
    const inserts: unknown[][] = []
    vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM events WHERE')) {
        return {
          rows: [
            {
              id: EVENT,
              points_kind: 'common_run',
              is_community_run: true,
              lead_captain_id: null,
              host_region_id: null,
              cancelled_at: null,
            },
          ],
        }
      }
      if (sql.includes('FROM captains WHERE')) {
        return { rows: [{ user_id: CAPTAIN, region_id: REGION }] }
      }
      if (sql.includes('INSERT INTO captain_event_attendance')) {
        return { rows: [] }
      }
      if (sql.includes('FROM captain_points_settings')) {
        return { rows: [] }
      }
      if (sql.includes('SELECT md5')) {
        return { rows: [{ id: '99999999-9999-4999-8999-999999999999' }] }
      }
      if (sql.includes('INSERT INTO captain_points_ledger')) {
        inserts.push(params ?? [])
        return { rows: [{ id: ACTION, points: 10, kind: 'present_community', month: '2026-12' }] }
      }
      return { rows: [] }
    })

    const result = await confirmEventAttendance({
      eventId: EVENT,
      captainId: CAPTAIN,
      status: 'present',
      adminId: ADMIN,
    })
    expect(result.ok).toBe(true)
    expect(inserts[0]).toEqual(
      expect.arrayContaining([CAPTAIN, 10, 'present_community'])
    )
  })

  it('applies miss penalty unless waived', async () => {
    const inserts: unknown[][] = []
    vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM events WHERE')) {
        return {
          rows: [
            {
              id: EVENT,
              points_kind: 'common_run',
              is_community_run: true,
              lead_captain_id: null,
              host_region_id: null,
              cancelled_at: null,
            },
          ],
        }
      }
      if (sql.includes('FROM captains WHERE')) {
        return { rows: [{ user_id: CAPTAIN, region_id: REGION }] }
      }
      if (sql.includes('INSERT INTO captain_event_attendance')) return { rows: [] }
      if (sql.includes('FROM captain_points_settings')) return { rows: [] }
      if (sql.includes('SELECT md5')) {
        return { rows: [{ id: '99999999-9999-4999-8999-999999999999' }] }
      }
      if (sql.includes('INSERT INTO captain_points_ledger')) {
        inserts.push(params ?? [])
        return { rows: [{ id: ACTION, points: -30, kind: 'miss_community', month: '2026-12' }] }
      }
      return { rows: [] }
    })

    await confirmEventAttendance({
      eventId: EVENT,
      captainId: CAPTAIN,
      status: 'absent',
      adminId: ADMIN,
    })
    expect(inserts[0]).toEqual(expect.arrayContaining([CAPTAIN, -30, 'miss_community']))

    inserts.length = 0
    await confirmEventAttendance({
      eventId: EVENT,
      captainId: CAPTAIN,
      status: 'absent',
      waived: true,
      adminId: ADMIN,
    })
    expect(inserts).toHaveLength(0)
  })

  it('records rule break with ledger reason', async () => {
    const breakId = '88888888-8888-4888-8888-888888888888'
    vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM captain_points_settings')) return { rows: [] }
      if (sql.includes('INSERT INTO captain_rule_breaks')) {
        return { rows: [{ id: breakId, created_at: new Date() }] }
      }
      if (sql.includes('INSERT INTO captain_points_ledger')) {
        expect(params).toEqual(
          expect.arrayContaining([CAPTAIN, -50, 'rule_break', expect.any(String), 'Late without notice', 'rule_break', breakId, ADMIN])
        )
        return { rows: [{ id: ACTION, points: -50, kind: 'rule_break', month: '2026-12' }] }
      }
      return { rows: [] }
    })

    const row = await recordRuleBreak({
      captainId: CAPTAIN,
      severity: 'rule',
      reason: 'Late without notice',
      adminId: ADMIN,
    })
    expect(row.id).toBe(breakId)
  })
})
