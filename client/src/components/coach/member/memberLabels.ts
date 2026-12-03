import type { MemberStage, PhaseWarning } from '../../../api/coaches'

const DAY_MS = 24 * 60 * 60 * 1000

/** "Today", "Yesterday", "5 days ago" or "Never". */
export function sinceLabel(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return 'Never'
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return 'Never'
  const days = Math.floor((now.getTime() - then.getTime()) / DAY_MS)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

export const ACCESS_TIER_LABELS: Record<string, string> = {
  free: 'Free',
  plus: 'Plus',
  elite: 'Elite',
}

export function accessTierLabel(tier: string | null | undefined): string {
  if (!tier) return 'Not set'
  return ACCESS_TIER_LABELS[tier] ?? tier.charAt(0).toUpperCase() + tier.slice(1)
}

export function phaseBannerText(warning: PhaseWarning | undefined, name: string): string | null {
  const first = name.split(' ')[0] || 'This member'
  if (warning === 'ending') return `${first}'s program is about to end. A short message about what comes next helps them stay.`
  if (warning === 'expired') return `${first}'s program has ended and they have no other program. Reach out about what is next.`
  return null
}

export function stageText(stage: MemberStage | null | undefined, label: Record<MemberStage, string>): string | null {
  return stage ? label[stage] : null
}

export function freezeText(freeze: { used: boolean; startsOn: string | null; endsOn: string | null; frozenNow: boolean; available: boolean }): string {
  if (freeze.frozenNow && freeze.endsOn) return `Frozen now until ${freeze.endsOn}`
  if (freeze.used && freeze.startsOn && freeze.endsOn) return `Used from ${freeze.startsOn} to ${freeze.endsOn}`
  if (freeze.available) return 'Not used. The member can still freeze once.'
  return 'Not used and no longer available'
}
