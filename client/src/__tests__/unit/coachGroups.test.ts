import { describe, expect, it } from 'vitest'
import {
  appendUniqueMessage,
  applyReactionUpdate,
  formatQuietDays,
  groupTitle,
  markMessageRemoved,
  type GroupMessageItem,
} from '../../api/groups'
import { coachNavItems, isCoachNavActive } from '../../components/coach/coachNav'

const msg = (over: Partial<GroupMessageItem> = {}): GroupMessageItem => ({
  id: 'm1',
  groupId: 'g1',
  senderId: 'u1',
  senderName: 'Amina',
  senderRole: 'member',
  kind: 'text',
  body: 'Great run today!',
  meta: null,
  removed: false,
  createdAt: '2026-12-09T08:00:00Z',
  reactions: [{ emoji: 'clap', count: 1, mine: true }],
  ...over,
})

describe('group chat helpers', () => {
  it('formats group title and quiet days', () => {
    expect(groupTitle('10K Run', 'woman')).toBe('10K Run · Women')
    expect(groupTitle('10K Run', 'man')).toBe('10K Run · Men')
    expect(formatQuietDays(null)).toBe('Never posted')
    expect(formatQuietDays(16)).toBe('16d quiet')
  })

  it('appends messages without duplicates and marks removed messages cleanly', () => {
    const first = msg({ id: 'm1' })
    const list = appendUniqueMessage([first], first)
    expect(list).toHaveLength(1)
    const removed = markMessageRemoved(list, 'm1')
    expect(removed[0].removed).toBe(true)
    expect(removed[0].body).toBe('Message removed by coach')
    expect(removed[0].reactions).toEqual([])
  })

  it('updates reactions while preserving local mine flag on WS updates', () => {
    const list = [msg({ id: 'm1', reactions: [{ emoji: 'clap', count: 1, mine: true }] })]
    const updated = applyReactionUpdate(list, 'm1', [{ emoji: 'clap', count: 2 }, { emoji: 'fire', count: 1 }], true)
    expect(updated[0].reactions).toEqual([
      { emoji: 'clap', count: 2, mine: true },
      { emoji: 'fire', count: 1, mine: false },
    ])
  })

  it('includes Groups in coach nav and matches subroutes', () => {
    expect(coachNavItems.some((i) => i.path === '/dashboard/coach/groups')).toBe(true)
    expect(isCoachNavActive('/dashboard/coach/groups', '/dashboard/coach/groups')).toBe(true)
    expect(isCoachNavActive('/dashboard/coach/groups/g1', '/dashboard/coach/groups')).toBe(true)
  })

  it('includes Schedule in coach nav', () => {
    expect(coachNavItems.some((i) => i.path === '/dashboard/coach/schedule')).toBe(true)
    expect(isCoachNavActive('/dashboard/coach/schedule', '/dashboard/coach/schedule')).toBe(true)
  })

  it('includes My week and My pay in coach nav', () => {
    expect(coachNavItems.some((i) => i.path === '/dashboard/coach/week')).toBe(true)
    expect(coachNavItems.some((i) => i.path === '/dashboard/coach/pay')).toBe(true)
  })
})
