import { describe, expect, it } from 'vitest'
import {
  attentionCounts,
  filterByAttention,
  memberAttentionKind,
  memberStatusLabel,
  needsAttention,
} from '../../components/coach/member/memberStatus'

const row = (over: { quiet?: boolean; red?: number; orange?: number }) => ({
  quiet: over.quiet ?? false,
  flags: { red: over.red ?? 0, orange: over.orange ?? 0, reasons: [] },
})

describe('memberStatus', () => {
  it('prefers flags over quiet for attention kind', () => {
    expect(memberAttentionKind(row({ quiet: true, red: 1 }))).toBe('attention')
    expect(memberAttentionKind(row({ quiet: true }))).toBe('nudge')
    expect(memberAttentionKind(row({}))).toBe('on_track')
    expect(memberAttentionKind(row({ orange: 2 }))).toBe('attention')
  })

  it('labels statuses for cards', () => {
    expect(memberStatusLabel('nudge')).toBe('NEEDS A NUDGE')
    expect(memberStatusLabel('attention')).toBe('NEEDS ATTENTION')
    expect(memberStatusLabel('on_track')).toBe('ON TRACK')
  })

  it('filters and counts attention buckets', () => {
    const rows = [row({ quiet: true }), row({ red: 1 }), row({}), row({ orange: 1, quiet: true })]
    expect(needsAttention(rows[0])).toBe(true)
    expect(needsAttention(rows[2])).toBe(false)
    expect(filterByAttention(rows, 'needs')).toHaveLength(3)
    expect(filterByAttention(rows, 'on_track')).toHaveLength(1)
    expect(attentionCounts(rows)).toEqual({ all: 4, needs: 3, onTrack: 1 })
  })
})
