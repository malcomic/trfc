import { describe, expect, it } from 'vitest'
import {
  MEMBER_TABS,
  memberTabHref,
  parseMemberRoute,
  resolveMemberTab,
} from '../../components/coach/member/memberTabs'
import {
  accessTierLabel,
  freezeText,
  phaseBannerText,
  sinceLabel,
} from '../../components/coach/member/memberLabels'

describe('member page routes', () => {
  it('recognises both the long and the short member page address', () => {
    expect(parseMemberRoute('/dashboard/coach/programs/foundations/participants/u1')).toEqual({ slug: 'foundations', userId: 'u1' })
    expect(parseMemberRoute('/dashboard/coach/members/foundations/u1/')).toEqual({ slug: 'foundations', userId: 'u1' })
  })

  it('leaves every other coach page on the normal coach menu', () => {
    for (const path of [
      '/dashboard/coach',
      '/dashboard/coach/members',
      '/dashboard/coach/programs',
      '/dashboard/coach/programs/foundations',
      '/dashboard/coach/inbox',
    ]) {
      expect(parseMemberRoute(path)).toBeNull()
    }
  })

  it('picks the active section from ?tab= and defaults to Summary', () => {
    expect(resolveMemberTab('')).toBe('summary')
    expect(resolveMemberTab('?tab=progress')).toBe('progress')
    expect(resolveMemberTab('?tab=notes')).toBe('notes')
    expect(resolveMemberTab('?tab=nonsense')).toBe('summary')
  })

  it('keeps old #messages links opening Messages', () => {
    expect(resolveMemberTab('', '#messages')).toBe('messages')
    expect(resolveMemberTab('?tab=training', '#messages')).toBe('training')
  })

  it('builds a link for every section and the menu lists all six', () => {
    const route = { slug: 'foundations', userId: 'u1' }
    expect(MEMBER_TABS.map((t) => t.label)).toEqual(['Summary', 'Training', 'Messages', 'Progress', 'Notes', 'Forms'])
    expect(memberTabHref(route, 'summary')).toBe('/dashboard/coach/members/foundations/u1')
    expect(memberTabHref(route, 'notes')).toBe('/dashboard/coach/members/foundations/u1?tab=notes')
    for (const { tab } of MEMBER_TABS) {
      expect(resolveMemberTab(new URL(memberTabHref(route, tab), 'http://x').search)).toBe(tab)
    }
  })
})

describe('member page labels', () => {
  const now = new Date('2026-12-10T12:00:00Z')

  it('says how long ago something was', () => {
    expect(sinceLabel(null, now)).toBe('Never')
    expect(sinceLabel('not a date', now)).toBe('Never')
    expect(sinceLabel('2026-12-10T08:00:00Z', now)).toBe('Today')
    expect(sinceLabel('2026-12-09T08:00:00Z', now)).toBe('Yesterday')
    expect(sinceLabel('2026-12-05T12:00:00Z', now)).toBe('5 days ago')
  })

  it('names access tiers, with a fallback for ones it does not know', () => {
    expect(accessTierLabel('elite')).toBe('Elite')
    expect(accessTierLabel('gold')).toBe('Gold')
    expect(accessTierLabel(null)).toBe('Not set')
  })

  it('writes a banner only when a phase warning applies', () => {
    expect(phaseBannerText(null, 'Amina Njoroge')).toBeNull()
    expect(phaseBannerText(undefined, 'Amina Njoroge')).toBeNull()
    expect(phaseBannerText('ending', 'Amina Njoroge')).toMatch(/Amina's program is about to end/)
    expect(phaseBannerText('expired', 'Amina Njoroge')).toMatch(/no other program/)
  })

  it('describes the one freeze in every state', () => {
    const base = { used: false, startsOn: null, endsOn: null, frozenNow: false, available: true }
    expect(freezeText(base)).toMatch(/still freeze once/)
    expect(freezeText({ ...base, available: false })).toMatch(/no longer available/)
    expect(freezeText({ used: true, startsOn: '2026-12-01', endsOn: '2026-12-08', frozenNow: false, available: false })).toBe(
      'Used from 2026-12-01 to 2026-12-08'
    )
    expect(freezeText({ used: true, startsOn: '2026-12-01', endsOn: '2026-12-08', frozenNow: true, available: false })).toBe(
      'Frozen now until 2026-12-08'
    )
  })
})
