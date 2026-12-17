import { describe, expect, it } from 'vitest'
import {
  coachMoreHubDestinations,
  coachMoreNav,
  coachMorePath,
  coachNavItems,
  coachPrimaryNav,
  isCoachMoreActive,
  isCoachNavActive,
} from '../../components/coach/coachNav'

describe('coachNav', () => {
  it('exposes Figma primary labels and paths', () => {
    expect(coachPrimaryNav.map((i) => i.label)).toEqual(['Today', 'Tasks', 'Members', 'Programs'])
    expect(coachPrimaryNav.map((i) => i.path)).toEqual([
      '/dashboard/coach',
      '/dashboard/coach/week',
      '/dashboard/coach/members',
      '/dashboard/coach/programs',
    ])
  })

  it('keeps secondary destinations including Groups, Schedule, Commissions', () => {
    expect(coachMoreNav.some((i) => i.path === '/dashboard/coach/groups')).toBe(true)
    expect(coachMoreNav.some((i) => i.path === '/dashboard/coach/schedule')).toBe(true)
    expect(coachMoreNav.some((i) => i.path === '/dashboard/coach/pay' && i.label === 'Commissions')).toBe(true)
    expect(coachNavItems.some((i) => i.path === '/dashboard/coach/week')).toBe(true)
    expect(coachNavItems.some((i) => i.path === '/dashboard/coach/pay')).toBe(true)
  })

  it('marks More active on hub and secondary routes only', () => {
    expect(isCoachMoreActive(coachMorePath)).toBe(true)
    expect(isCoachMoreActive('/dashboard/coach/groups')).toBe(true)
    expect(isCoachMoreActive('/dashboard/coach/groups/g1')).toBe(true)
    expect(isCoachMoreActive('/dashboard/coach/inbox')).toBe(true)
    expect(isCoachMoreActive('/dashboard/coach/pay')).toBe(true)
    expect(isCoachMoreActive('/dashboard/coach/profile')).toBe(true)
    expect(isCoachMoreActive('/dashboard/coach/schedule')).toBe(true)
    expect(isCoachMoreActive('/dashboard/coach')).toBe(false)
    expect(isCoachMoreActive('/dashboard/coach/week')).toBe(false)
    expect(isCoachMoreActive('/dashboard/coach/members')).toBe(false)
    expect(isCoachMoreActive('/dashboard/coach/programs')).toBe(false)
  })

  it('matches primary Today only on the coach index', () => {
    expect(isCoachNavActive('/dashboard/coach', '/dashboard/coach')).toBe(true)
    expect(isCoachNavActive('/dashboard/coach/', '/dashboard/coach')).toBe(true)
    expect(isCoachNavActive('/dashboard/coach/week', '/dashboard/coach')).toBe(false)
  })

  it('includes hub destinations for Figma coaching list plus app extras', () => {
    const paths = coachMoreHubDestinations.map((i) => i.path)
    expect(paths).toContain('/dashboard/coach')
    expect(paths).toContain('/dashboard/coach/pay')
    expect(paths).toContain('/dashboard/coach/groups')
    expect(paths).toContain('/dashboard/coach/schedule')
    expect(paths).toContain('/dashboard/coach/inbox')
  })
})
