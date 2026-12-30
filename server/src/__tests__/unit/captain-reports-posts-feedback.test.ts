import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { query } from '../../config/db.js'
import { invalidateCaptainPointsSettingsCache, awardApprovedTestimonial } from '../../utils/captainPoints.js'
import {
  CaptainDutyError,
  currentReportPeriodKey,
  decideCaptainReport,
  submitCaptainReport,
} from '../../utils/captainDuties.js'
import { publishCaptainMemberPost } from '../../utils/captainMemberPosts.js'
import { decideCaptainSocialPost, submitCaptainSocialPost } from '../../utils/captainSocialPosts.js'
import {
  EventFeedbackError,
  queueEventFeedbackEmails,
  submitEventFeedback,
} from '../../utils/eventFeedback.js'

const CAPTAIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const MEMBER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ADMIN = '99999999-9999-4999-8999-999999999999'
const REPORT = '11111111-1111-4111-8111-111111111111'
const POST = '22222222-2222-4222-8222-222222222222'
const SOCIAL = '33333333-3333-4333-8333-333333333333'
const EVENT = '44444444-4444-4444-8444-444444444444'
const REPLY = '55555555-5555-4555-8555-555555555555'
const TESTIMONIAL = '66666666-6666-4666-8666-666666666666'

beforeEach(() => {
  vi.mocked(query).mockReset()
  invalidateCaptainPointsSettingsCache()
})

function ledgerInserts() {
  return vi.mocked(query).mock.calls.filter((c) => String(c[0]).includes('INSERT INTO captain_points_ledger'))
}

describe('report periods', () => {
  it('uses Nairobi A for days 1-14 and B after that', () => {
    expect(currentReportPeriodKey(new Date('2026-12-10T12:00:00Z'))).toBe('2026-12-A')
    expect(currentReportPeriodKey(new Date('2026-12-20T12:00:00Z'))).toBe('2026-12-B')
  })
})

describe('captain reports', () => {
  it('submit creates pending and pays nothing', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (String(sql).includes('INSERT INTO captain_reports')) {
        return { rows: [{ id: REPORT, period_key: currentReportPeriodKey(), status: 'pending', body: 'Zone ran well this fortnight.' }] }
      }
      return { rows: [] }
    })
    const row = await submitCaptainReport(CAPTAIN, 'Zone ran well this fortnight.')
    expect(row.status).toBe('pending')
    expect(ledgerInserts()).toHaveLength(0)
  })

  it('rejects a second submit for the same period', async () => {
    vi.mocked(query).mockRejectedValue({ code: '23505' })
    await expect(submitCaptainReport(CAPTAIN, 'Zone ran well this fortnight.')).rejects.toMatchObject({
      status: 409,
    })
  })

  it('Head Coach on time pays +10 once', async () => {
    let paid = false
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM captain_reports WHERE captain_id')) {
        return { rows: [{ id: REPORT, body: 'Zone ran well.', submitted_at: new Date() }] }
      }
      if (text.includes('UPDATE captain_reports')) return { rows: [{ id: REPORT }] }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        if (paid) throw { code: '23505' }
        paid = true
        return { rows: [{ id: REPORT, points: 10, kind: 'report_on_time', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    await decideCaptainReport({
      captainId: CAPTAIN,
      periodKey: '2026-12-A',
      status: 'on_time',
      adminId: ADMIN,
    })
    await decideCaptainReport({
      captainId: CAPTAIN,
      periodKey: '2026-12-A',
      status: 'on_time',
      adminId: ADMIN,
    })
    expect(ledgerInserts()).toHaveLength(2)
    expect(ledgerInserts()[0][1]).toEqual(expect.arrayContaining([CAPTAIN, 10, 'report_on_time', 'captain_report', REPORT]))
  })

  it('late or missing applies -20', async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM captain_reports WHERE captain_id')) return { rows: [] }
      if (text.includes('INSERT INTO captain_reports')) return { rows: [{ id: REPORT }] }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: REPORT, points: -20, kind: 'report_late', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    await decideCaptainReport({
      captainId: CAPTAIN,
      periodKey: '2026-12-B',
      status: 'missing',
      adminId: ADMIN,
    })
    expect(ledgerInserts()[0][1]).toEqual(expect.arrayContaining([CAPTAIN, -20, 'report_late']))
  })
})

describe('captain posts', () => {
  it('pays +3 until the monthly cap, then publishes with no award', async () => {
    let awarded = 0
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('INSERT INTO captain_member_posts')) {
        return { rows: [{ id: POST, kind: 'announcement', title: 'Hello', body: 'See you Saturday', published_at: new Date() }] }
      }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes("kind = 'captain_post'")) return { rows: [{ n: awarded }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        awarded += 1
        return { rows: [{ id: POST, points: 3, kind: 'captain_post', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const first = await publishCaptainMemberPost({
      captainId: CAPTAIN,
      kind: 'announcement',
      title: 'Hello team',
      body: 'See you Saturday',
    })
    expect(first.pointsAwarded).toBe(3)
    awarded = 12
    const over = await publishCaptainMemberPost({
      captainId: CAPTAIN,
      kind: 'motivation',
      title: 'Keep going',
      body: 'One more Saturday',
    })
    expect(over.pointsAwarded).toBe(0)
  })
})

describe('social posts', () => {
  it('approve pays +5 once; reject and retry do not double', async () => {
    let status = 'pending'
    let paid = false
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT id, captain_id, status FROM captain_social_posts')) {
        return { rows: [{ id: SOCIAL, captain_id: CAPTAIN, status }] }
      }
      if (text.includes('UPDATE captain_social_posts')) {
        if (status !== 'pending') return { rows: [] }
        status = 'approved'
        return { rows: [{ id: SOCIAL, captain_id: CAPTAIN, status: 'approved' }] }
      }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes("kind = 'social_post'")) return { rows: [{ n: paid ? 1 : 0 }] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        if (paid) throw { code: '23505' }
        paid = true
        return { rows: [{ id: SOCIAL, points: 5, kind: 'social_post', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    const first = await decideCaptainSocialPost({ postId: SOCIAL, status: 'approved', adminId: ADMIN })
    expect(first.pointsAwarded).toBe(5)
    await expect(decideCaptainSocialPost({ postId: SOCIAL, status: 'approved', adminId: ADMIN })).rejects.toMatchObject({
      status: 409,
    })
    expect(ledgerInserts()).toHaveLength(1)

    status = 'pending'
    paid = false
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT id, captain_id, status FROM captain_social_posts')) {
        return { rows: [{ id: SOCIAL, captain_id: CAPTAIN, status }] }
      }
      if (text.includes('UPDATE captain_social_posts')) {
        status = 'rejected'
        return { rows: [{ id: SOCIAL, captain_id: CAPTAIN, status: 'rejected' }] }
      }
      return { rows: [] }
    })
    const rejected = await decideCaptainSocialPost({
      postId: SOCIAL,
      status: 'rejected',
      reason: 'Link is private',
      adminId: ADMIN,
    })
    expect(rejected.pointsAwarded).toBe(0)
    expect(ledgerInserts()).toHaveLength(1)
  })

  it('rejects a non-https url', async () => {
    await expect(submitCaptainSocialPost({ captainId: CAPTAIN, url: 'http://example.com' })).rejects.toMatchObject({
      status: 400,
    })
  })
})

describe('event feedback', () => {
  function mockReply(opts: { captainId: string | null; existing?: boolean }) {
    let replied = !!opts.existing
    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('FROM events WHERE id')) {
        return { rows: [{ id: EVENT, title: 'Saturday', event_date: '2026-12-01', cancelled_at: null }] }
      }
      if (text.includes('FROM event_feedback_sends')) return { rows: [{ event_id: EVENT }] }
      if (text.includes('FROM event_checkins')) return { rows: [{ '?column?': 1 }] }
      if (text.includes('FROM event_replies WHERE event_id')) {
        return { rows: replied ? [{ id: REPLY, kind: 'feedback' }] : [] }
      }
      if (text.includes('INSERT INTO testimonials')) return { rows: [{ id: TESTIMONIAL }] }
      if (text.includes('INSERT INTO event_replies')) {
        if (replied) throw { code: '23505' }
        replied = true
        return { rows: [{ id: REPLY, kind: text.includes("'testimonial'") ? 'testimonial' : 'feedback' }] }
      }
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: opts.captainId }] }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: REPLY, points: 3, kind: 'event_feedback', month: '2026-12' }] }
      }
      return { rows: [] }
    })
  }

  it('feedback reply pays +3 once; a second reply is rejected', async () => {
    mockReply({ captainId: CAPTAIN })
    await submitEventFeedback({
      eventId: EVENT,
      userId: MEMBER,
      kind: 'feedback',
      message: 'The route was well marked.',
    })
    expect(ledgerInserts()[0][1]).toEqual(expect.arrayContaining([CAPTAIN, 3, 'event_feedback', 'event_reply', REPLY]))
    await expect(
      submitEventFeedback({
        eventId: EVENT,
        userId: MEMBER,
        kind: 'feedback',
        message: 'The route was well marked.',
      })
    ).rejects.toBeInstanceOf(EventFeedbackError)
  })

  it('testimonial reply pays nothing until approve, then +10, and does not also write event_feedback', async () => {
    mockReply({ captainId: CAPTAIN })
    await submitEventFeedback({
      eventId: EVENT,
      userId: MEMBER,
      kind: 'testimonial',
      message: 'This club changed my Saturdays.',
      memberName: 'Ada',
      rating: 5,
    })
    expect(ledgerInserts()).toHaveLength(0)

    vi.mocked(query).mockImplementation(async (sql: string) => {
      const text = String(sql)
      if (text.includes('SELECT captain_id FROM users')) return { rows: [{ captain_id: CAPTAIN }] }
      if (text.includes('FROM captain_points_settings')) return { rows: [] }
      if (text.includes('INSERT INTO captain_points_ledger')) {
        return { rows: [{ id: TESTIMONIAL, points: 10, kind: 'testimonial', month: '2026-12' }] }
      }
      return { rows: [] }
    })
    await awardApprovedTestimonial(TESTIMONIAL, MEMBER)
    expect(ledgerInserts()).toHaveLength(1)
    expect(ledgerInserts()[0][1]).toEqual(expect.arrayContaining([CAPTAIN, 10, 'testimonial']))
    expect(ledgerInserts().some((c) => (c[1] as unknown[]).includes('event_feedback'))).toBe(false)
  })

  it('member with no captain can reply; no captain ledger row is written', async () => {
    mockReply({ captainId: null })
    await submitEventFeedback({
      eventId: EVENT,
      userId: MEMBER,
      kind: 'feedback',
      message: 'Loved the marshals.',
    })
    expect(ledgerInserts()).toHaveLength(0)
  })

  it('email queue includes only scanned members with email', async () => {
    const inserted: unknown[][] = []
    vi.mocked(query).mockImplementation(async (sql: string, params?: unknown[]) => {
      const text = String(sql)
      if (text.includes('FROM events WHERE id')) {
        return { rows: [{ id: EVENT, title: 'Saturday', event_date: '2020-01-01', cancelled_at: null }] }
      }
      if (text.includes('FROM event_feedback_sends')) return { rows: [] }
      if (text.includes('FROM users u')) {
        return {
          rows: [
            { id: MEMBER, email: 'ada@example.com', name: 'Ada', captain_id: CAPTAIN },
            { id: CAPTAIN, email: '', name: 'No mail', captain_id: null },
            { id: ADMIN, email: '   ', name: 'Blank', captain_id: null },
          ],
        }
      }
      if (text.includes('INSERT INTO event_feedback_sends')) return { rows: [] }
      if (text.includes('INSERT INTO event_feedback_emails')) {
        inserted.push(params || [])
        return { rows: [] }
      }
      return { rows: [] }
    })
    const result = await queueEventFeedbackEmails(EVENT, ADMIN)
    expect(result.scannedCount).toBe(3)
    expect(result.emailedCount).toBe(1)
    expect(inserted).toEqual([[EVENT, MEMBER, 'ada@example.com']])
    const scannedSql = vi.mocked(query).mock.calls.find((c) => String(c[0]).includes('FROM users u'))
    expect(String(scannedSql?.[0])).toContain('event_checkins')
    expect(String(scannedSql?.[0])).toContain('checked_in_at IS NOT NULL')
  })
})

describe('report errors', () => {
  it('rejects a short report body', async () => {
    await expect(submitCaptainReport(CAPTAIN, 'short')).rejects.toBeInstanceOf(CaptainDutyError)
  })
})
