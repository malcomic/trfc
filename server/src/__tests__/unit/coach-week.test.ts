import { describe, expect, it } from 'vitest'
import {
  groupPostsProgress,
  isFinishMember,
  isHalfwayMember,
  journeyStageFromOpenWeek,
} from '../../utils/coachWeek.js'

describe('coach week helpers', () => {
  it('maps open week into journey stages', () => {
    expect(journeyStageFromOpenWeek(0, 8)).toBe('welcome')
    expect(journeyStageFromOpenWeek(1, 8)).toBe('welcome')
    expect(journeyStageFromOpenWeek(2, 12)).toBe('settle_in')
    expect(journeyStageFromOpenWeek(4, 8)).toBe('early_warning')
    expect(journeyStageFromOpenWeek(5, 8)).toBe('halfway')
    expect(journeyStageFromOpenWeek(8, 8)).toBe('finish')
  })

  it('flags halfway and finish members', () => {
    expect(isHalfwayMember(4, 8)).toBe(true)
    expect(isHalfwayMember(2, 8)).toBe(false)
    expect(isFinishMember(7, 8, false)).toBe(true)
    expect(isFinishMember(8, 8, true)).toBe(false)
  })

  it('tracks group post progress against the weekly target', () => {
    expect(groupPostsProgress(1, 3)).toEqual({ count: 1, target: 3, remaining: 2, met: false })
    expect(groupPostsProgress(3, 3).met).toBe(true)
  })
})
