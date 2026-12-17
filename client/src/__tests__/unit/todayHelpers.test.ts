import { describe, expect, it } from 'vitest'
import {
  checkinRatePercent,
  encouragementLine,
  formatTodayEyebrow,
  isWeekTaskOpen,
  partitionWeekTasks,
  tasksTodayCount,
  weekTaskCategory,
  weekTaskProgressPercent,
} from '../../components/coach/home/todayHelpers'

const posts = { count: 1, target: 3, met: false }
const postsMet = { count: 3, target: 3, met: true }

describe('todayHelpers', () => {
  it('formats a uppercase date eyebrow', () => {
    const s = formatTodayEyebrow(new Date('2026-06-24T12:00:00'))
    expect(s).toMatch(/JUNE/)
    expect(s).toMatch(/24/)
    expect(s).toBe(s.toUpperCase())
  })

  it('computes check-in rate percent', () => {
    expect(checkinRatePercent(9, 10)).toBe(90)
    expect(checkinRatePercent(0, 0)).toBe(0)
    expect(checkinRatePercent(2, 0)).toBe(100)
  })

  it('treats posts as open until met and other tasks by count', () => {
    expect(isWeekTaskOpen({ id: 'posts', count: 1 }, posts)).toBe(true)
    expect(isWeekTaskOpen({ id: 'posts', count: 3 }, postsMet)).toBe(false)
    expect(isWeekTaskOpen({ id: 'quiet', count: 2 }, posts)).toBe(true)
    expect(isWeekTaskOpen({ id: 'quiet', count: 0 }, posts)).toBe(false)
  })

  it('partitions and progresses week tasks', () => {
    const tasks = [
      { id: 'quiet', count: 2 },
      { id: 'reviews', count: 0 },
      { id: 'posts', count: 1 },
    ]
    const { open, done, all } = partitionWeekTasks(tasks, posts)
    expect(all).toHaveLength(3)
    expect(open.map((t) => t.id)).toEqual(['quiet', 'posts'])
    expect(done.map((t) => t.id)).toEqual(['reviews'])
    expect(weekTaskProgressPercent(tasks, posts).percent).toBe(33)
    expect(weekTaskProgressPercent(tasks, postsMet).doneCount).toBe(2)
  })

  it('counts open duties for Tasks today glance', () => {
    const tasks = [
      { id: 'quiet', count: 1 },
      { id: 'reviews', count: 0 },
      { id: 'posts', count: 1 },
    ]
    expect(tasksTodayCount(tasks, 5, posts)).toBe(2)
    expect(tasksTodayCount(null, 4, null)).toBe(4)
  })

  it('maps task categories and encouragement copy', () => {
    expect(weekTaskCategory('reviews')).toBe('CHECK-IN')
    expect(weekTaskCategory('unknown')).toBe('UNKNOWN')
    expect(encouragementLine({ checkinsDone: 12 })).toContain('12 check-ins')
    expect(encouragementLine({ checkinsDone: 0, postsCount: 2, postsTarget: 3 })).toContain('2 of 3')
  })
})
