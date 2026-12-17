import type { CoachWeekTask } from '../../../api/coaches'

export type WeekPostsProgress = {
  count: number
  target: number
  met: boolean
}

/** Uppercase date eyebrow, e.g. "MONDAY, 24 JUNE". */
export function formatTodayEyebrow(date: Date = new Date()): string {
  return date
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .toUpperCase()
}

/** Open week duties + unreviewed count for the Today glance “Tasks today” cell. */
export function tasksTodayCount(
  weekTasks: Array<Pick<CoachWeekTask, 'id' | 'count'>> | null | undefined,
  unreviewedCount: number,
  posts?: WeekPostsProgress | null
): number {
  if (!weekTasks?.length) return Math.max(0, unreviewedCount)
  let open = 0
  for (const task of weekTasks) {
    if (isWeekTaskOpen(task, posts ?? null)) open += 1
  }
  return open
}

export function checkinRatePercent(done: number, due: number): number {
  if (due <= 0) return done > 0 ? 100 : 0
  return Math.round((100 * done) / due)
}

/** Posts duty is open until met; other duties are open while count > 0. */
export function isWeekTaskOpen(
  task: Pick<CoachWeekTask, 'id' | 'count'>,
  posts: WeekPostsProgress | null | undefined
): boolean {
  if (task.id === 'posts') {
    if (posts) return !posts.met
    return task.count < 1
  }
  return task.count > 0
}

export function partitionWeekTasks<T extends Pick<CoachWeekTask, 'id' | 'count'>>(
  tasks: T[],
  posts: WeekPostsProgress
): { open: T[]; done: T[]; all: T[] } {
  const open: T[] = []
  const done: T[] = []
  for (const task of tasks) {
    if (isWeekTaskOpen(task, posts)) open.push(task)
    else done.push(task)
  }
  return { open, done, all: tasks }
}

export function weekTaskProgressPercent(
  tasks: Array<Pick<CoachWeekTask, 'id' | 'count'>>,
  posts: WeekPostsProgress
): { doneCount: number; total: number; percent: number } {
  const total = tasks.length
  if (total === 0) return { doneCount: 0, total: 0, percent: 0 }
  const doneCount = tasks.filter((t) => !isWeekTaskOpen(t, posts)).length
  return { doneCount, total, percent: Math.round((100 * doneCount) / total) }
}

const TASK_CATEGORY: Record<string, string> = {
  welcome: 'Welcome',
  reviews: 'Check-in',
  quiet: 'Reach out',
  sunday: 'Sunday',
  posts: 'Program',
  halfway: 'Halfway',
  finish: 'Finish',
}

export function weekTaskCategory(taskId: string): string {
  return (TASK_CATEGORY[taskId] ?? taskId).toUpperCase()
}

export function encouragementLine(input: {
  checkinsDone: number
  postsCount?: number
  postsTarget?: number
  postsMet?: boolean
}): string {
  const { checkinsDone, postsCount = 0, postsTarget = 3, postsMet } = input
  if (checkinsDone > 0) {
    return `${checkinsDone} check-in${checkinsDone === 1 ? '' : 's'} reviewed this week. Keep it going.`
  }
  if (postsMet) return `Group post duty met (${postsCount} of ${postsTarget}). Strong work.`
  if (postsCount > 0) {
    return `${postsCount} of ${postsTarget} group posts this week. Keep showing up.`
  }
  return 'A good day to make a difference with your members.'
}
