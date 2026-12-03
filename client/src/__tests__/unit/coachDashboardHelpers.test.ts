import { describe, it, expect } from 'vitest'
import type { ActivitySeries, CoachConversationSummary, CoachMemberRow } from '../../api/coaches'
import { describeWeek } from '../../components/coach/ComplianceCells'
import {
  chartRows,
  fillFirstName,
  formatAverageReply,
  formatWaiting,
  formatWeekStart,
  winDefaultReply,
  winSentence,
} from '../../components/coach/home/homeLabels'
import { filterInbox, messageKindLabel, tabCounts, waitingFor } from '../../components/coach/inboxFilters'
import {
  EMPTY_ROW_FILTERS,
  agoLabel,
  batchOptions,
  filterMemberRows,
  sortMemberRows,
} from '../../components/coach/memberFilters'
import {
  BROADCAST_MAX,
  EMPTY_PICK_FILTERS,
  allInViewSelected,
  clearView,
  filterMembers,
  memberKey,
  selectAllInView,
  toRecipients,
  toggleKey,
  type PickableMember,
} from '../../components/coach/memberSelection'

const NOW = new Date('2026-11-10T12:00:00Z')

describe('home labels', () => {
  it('formats the average reply time', () => {
    expect(formatAverageReply(null)).toBe('No replies yet')
    expect(formatAverageReply(0.4)).toBe('<1h')
    expect(formatAverageReply(2.26)).toBe('2.3h')
  })

  it('formats how long someone has waited', () => {
    expect(formatWaiting(0.5)).toBe('under an hour')
    expect(formatWaiting(7.9)).toBe('7h')
    expect(formatWaiting(24)).toBe('1 day')
    expect(formatWaiting(80)).toBe('3 days')
  })

  it('puts the first name in a reply', () => {
    expect(fillFirstName('Hi {first_name}, {first_name}!', 'Amina Wanjiru')).toBe('Hi Amina, Amina!')
    expect(fillFirstName('Hi {first_name}', '')).toBe('Hi there')
    expect(fillFirstName('Hi {first_name}', null)).toBe('Hi there')
  })

  it('writes a sentence and a default reply for each kind of win', () => {
    const base = { participantName: 'Amina', programName: 'Foundations', week: 2, streak: 3 }
    const types = ['joined', 'first_session', 'checkin', 'full_week', 'streak', 'finished'] as const
    for (const type of types) {
      expect(winSentence({ ...base, type })).toContain('Amina')
      expect(winDefaultReply({ ...base, type })).toContain('{first_name}')
    }
    expect(winSentence({ ...base, type: 'checkin' })).toBe('Amina sent the week 2 check-in')
    expect(winSentence({ ...base, type: 'streak' })).toBe('Amina has sent 3 check-ins in a row')
  })

  it('formats a week start', () => {
    expect(formatWeekStart('2026-11-02')).toBe('2 Nov')
    expect(formatWeekStart('nonsense')).toBe('nonsense')
  })

  it('hides the sign-ins line until the server says it is ready', () => {
    const activity: ActivitySeries = {
      weeks: [{ weekStart: '2026-11-02', workouts: 5, signedInMembers: 3, activeDays: 8 }],
      signInsSince: '2026-11-08',
      showSignIns: false,
    }
    expect(chartRows(activity)).toEqual([{ label: '2 Nov', workouts: 5, activeDays: 8, signIns: null }])
    expect(chartRows({ ...activity, showSignIns: true })[0].signIns).toBe(3)
  })
})

describe('inbox filters', () => {
  const item = (overrides: Partial<CoachConversationSummary>): CoachConversationSummary => ({
    conversationId: 'c',
    programId: 'foundations',
    programSlug: 'foundations',
    programName: 'Foundations',
    participantId: 'u',
    participantName: 'Amina',
    lastMessageAt: '2026-11-10T08:00:00Z',
    lastMessagePreview: 'Hi',
    unreadCount: 0,
    ...overrides,
  })
  const items = [
    item({ conversationId: 'a', participantName: 'Amina', waitingSince: '2026-11-10T01:00:00Z', overdue: true, unreadCount: 2 }),
    item({ conversationId: 'b', participantName: 'Brian', waitingSince: '2026-11-10T10:00:00Z', unreadCount: 1 }),
    item({ conversationId: 'c', participantName: 'Cate' }),
  ]

  it('filters by tab', () => {
    const ids = (tab: Parameters<typeof filterInbox>[1]) => filterInbox(items, tab).map((i) => i.conversationId)
    expect(ids('all')).toEqual(['a', 'b', 'c'])
    expect(ids('waiting')).toEqual(['a', 'b'])
    expect(ids('overdue')).toEqual(['a'])
    expect(ids('unread')).toEqual(['a', 'b'])
  })

  it('searches by name within a tab', () => {
    expect(filterInbox(items, 'all', ' bri ').map((i) => i.conversationId)).toEqual(['b'])
    expect(filterInbox(items, 'overdue', 'brian')).toEqual([])
  })

  it('counts from the summary, or from the items when there is none', () => {
    expect(tabCounts(items)).toEqual({ all: 3, waiting: 2, overdue: 1, unread: 2 })
    expect(tabCounts(items, { total: 10, waiting: 4, overdue: 2, unread: 5 })).toEqual({
      all: 10,
      waiting: 4,
      overdue: 2,
      unread: 5,
    })
  })

  it('says how long a member has waited', () => {
    expect(waitingFor('2026-11-10T11:40:00Z', NOW)).toBe('under an hour')
    expect(waitingFor('2026-11-10T07:00:00Z', NOW)).toBe('5h')
    expect(waitingFor('2026-11-09T12:00:00Z', NOW)).toBe('1 day')
    expect(waitingFor('2026-11-07T12:00:00Z', NOW)).toBe('3 days')
  })

  it('labels automatic messages only', () => {
    expect(messageKindLabel('message', true)).toBeNull()
    expect(messageKindLabel(undefined, false)).toBeNull()
    expect(messageKindLabel('welcome', true)).toBe('Automatic welcome')
    expect(messageKindLabel('welcome', false)).toBe('Welcome')
    expect(messageKindLabel('pain_flag', true)).toBe('Pain flag notice')
  })
})

describe('compliance cells', () => {
  it('describes a week in words', () => {
    expect(describeWeek({ week: 3, planned: 4, done: 2, checkedIn: false, state: 'partial' })).toBe(
      'Week 3: Partly done, 2 of 4 sessions, no check-in'
    )
    expect(describeWeek({ week: 2, planned: 4, done: 4, checkedIn: true, state: 'done' })).toBe(
      'Week 2: Done, 4 of 4 sessions, check-in sent'
    )
    expect(describeWeek({ week: 6, planned: 4, done: 0, checkedIn: false, state: 'not_open' })).toBe(
      'Week 6: Not open yet'
    )
  })
})

describe('member rows', () => {
  const row = (overrides: Partial<CoachMemberRow>): CoachMemberRow =>
    ({
      participantId: 'u',
      participantName: 'Amina',
      gender: 'woman',
      programId: 'foundations',
      programName: 'Foundations',
      stage: 'active',
      batch: null,
      flags: { red: 0, orange: 0, reasons: [] },
      lastActivityAt: '2026-11-09T08:00:00Z',
      lastCoachMessageAt: '2026-11-08T08:00:00Z',
      ...overrides,
    }) as CoachMemberRow

  const rows = [
    row({ participantId: 'a', participantName: 'Amina', flags: { red: 0, orange: 2, reasons: [] }, batch: { id: 'b1', name: 'Nov' } as any }),
    row({ participantId: 'b', participantName: 'Brian', flags: { red: 1, orange: 0, reasons: [] }, gender: 'man', lastActivityAt: null }),
    row({ participantId: 'c', participantName: 'Cate', flags: { red: 1, orange: 3, reasons: [] }, stage: 'frozen', lastCoachMessageAt: null }),
    row({ participantId: 'd', participantName: 'Dan', gender: 'man' }),
  ]
  const ids = (list: CoachMemberRow[]) => list.map((m) => m.participantId)

  it('filters by flag colour', () => {
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, flag: 'red' }))).toEqual(['b', 'c'])
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, flag: 'orange' }))).toEqual(['a', 'c'])
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, flag: 'any' }))).toEqual(['a', 'b', 'c'])
  })

  it('filters by batch, gender, stage and name together', () => {
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, batch: 'b1' }))).toEqual(['a'])
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, batch: 'none' }))).toEqual(['b', 'c', 'd'])
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, gender: 'man', flag: 'red' }))).toEqual(['b'])
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, stage: 'frozen' }))).toEqual(['c'])
    expect(ids(filterMemberRows(rows, { ...EMPTY_ROW_FILTERS, search: 'DA' }))).toEqual(['d'])
  })

  it('sorts by flags, name, activity and last message', () => {
    expect(ids(sortMemberRows(rows, 'flags'))).toEqual(['c', 'b', 'a', 'd'])
    expect(ids(sortMemberRows(rows, 'name'))).toEqual(['a', 'b', 'c', 'd'])
    expect(ids(sortMemberRows(rows, 'activity'))[0]).toBe('b')
    expect(ids(sortMemberRows(rows, 'message'))[0]).toBe('c')
  })

  it('does not change the list it sorts', () => {
    const before = ids(rows)
    sortMemberRows(rows, 'name')
    expect(ids(rows)).toEqual(before)
  })

  it('lists each batch once for the filter', () => {
    const withBatch = [
      row({ batch: { id: 'b1', name: 'Nov' } as any }),
      row({ participantId: 'x', batch: { id: 'b1', name: 'Nov' } as any }),
      row({ participantId: 'y' }),
    ]
    expect(batchOptions(withBatch)).toEqual([{ id: 'b1', name: 'Foundations · Nov' }])
  })

  it('says how long ago something happened', () => {
    expect(agoLabel(null, NOW)).toBe('Never')
    expect(agoLabel('2026-11-10T01:00:00Z', NOW)).toBe('Today')
    expect(agoLabel('2026-11-09T01:00:00Z', NOW)).toBe('Yesterday')
    expect(agoLabel('2026-11-05T12:00:00Z', NOW)).toBe('5 days ago')
  })
})

describe('choosing members to message', () => {
  const person = (id: string, overrides: Partial<PickableMember> = {}): PickableMember => ({
    participantId: id,
    participantName: `Member ${id}`,
    programId: 'foundations',
    stage: 'active',
    gender: 'woman',
    ...overrides,
  })

  it('treats the same person in two programs as two members', () => {
    expect(memberKey(person('1'))).not.toBe(memberKey(person('1', { programId: 'other' })))
  })

  it('filters by name, stage, gender and program', () => {
    const members = [
      person('1', { participantName: 'Amina' }),
      person('2', { participantName: 'Brian', gender: 'man' }),
      person('3', { participantName: 'Cate', stage: 'frozen', programId: 'other' }),
    ]
    const run = (filters: Partial<typeof EMPTY_PICK_FILTERS>) =>
      filterMembers(members, { ...EMPTY_PICK_FILTERS, ...filters }).map((m) => m.participantId)
    expect(run({})).toEqual(['1', '2', '3'])
    expect(run({ search: 'bri' })).toEqual(['2'])
    expect(run({ gender: 'man' })).toEqual(['2'])
    expect(run({ stage: 'frozen' })).toEqual(['3'])
    expect(run({ program: 'other' })).toEqual(['3'])
  })

  it('toggles a member on and off', () => {
    const on = toggleKey(new Set(), 'a')
    expect([...on]).toEqual(['a'])
    expect(toggleKey(on, 'a').size).toBe(0)
  })

  it('does not go past the limit of 70', () => {
    const full = new Set(Array.from({ length: BROADCAST_MAX }, (_, i) => `k${i}`))
    expect(toggleKey(full, 'extra').size).toBe(BROADCAST_MAX)
    expect(toggleKey(full, 'k0').size).toBe(BROADCAST_MAX - 1)
  })

  it('selects everyone in view but stops at the limit', () => {
    const view = Array.from({ length: 80 }, (_, i) => person(String(i)))
    const picked = selectAllInView(new Set(), view)
    expect(picked.size).toBe(BROADCAST_MAX)
    expect(allInViewSelected(picked, view)).toBe(false)
    expect(allInViewSelected(selectAllInView(new Set(), view.slice(0, 5)), view.slice(0, 5))).toBe(true)
    expect(allInViewSelected(new Set(), [])).toBe(false)
  })

  it('keeps members chosen outside the view when selecting or clearing the view', () => {
    const outside = person('out')
    const view = [person('1'), person('2')]
    const start = new Set([memberKey(outside)])
    const all = selectAllInView(start, view)
    expect(all.size).toBe(3)
    const cleared = clearView(all, view)
    expect([...cleared]).toEqual([memberKey(outside)])
  })

  it('turns the selection into recipients', () => {
    const members = [person('1'), person('2', { programId: 'other' }), person('3')]
    const picked = new Set([memberKey(members[0]), memberKey(members[1])])
    expect(toRecipients(picked, members)).toEqual([
      { programId: 'foundations', userId: '1' },
      { programId: 'other', userId: '2' },
    ])
  })
})
