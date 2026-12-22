/** Shared class strings for coach dashboard UI kit (TRFC tokens). */

export const coachCardBorder = 'border border-white/10 light:border-black/10'
export const coachCardPad = 'p-4 sm:p-5'
export const coachSectionGap = 'space-y-5'
export const coachAvatar =
  'w-9 h-9 shrink-0 rounded-full bg-accent/15 light:bg-accent-light/20 text-accent light:text-accent-light font-barlow font-semibold text-sm flex items-center justify-center'
export const coachMuted = 'font-barlow text-sm text-fog light:text-fog-light'
export const coachTitle = 'm-0 font-bebas text-2xl text-chalk light:text-chalk-light'
export const coachEyebrow =
  'm-0 font-barlow-condensed font-bold text-xs tracking-widest uppercase text-accent light:text-accent-light'

/** Shell chrome sizing (Figma mobile header + bottom tab bar). */
export const coachAppHeaderMinH = 'min-h-[56px]'
/** Fixed bottom nav block height including safe-area; use for main content clearance on mobile. */
export const coachBottomNavHeight = '4.5rem'
export const coachShellPadBottom = 'pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:pb-8'

/** Main content column: fluid, left-aligned beside the rail (not centered). */
export const coachContentShell = `w-full max-w-[1600px] px-4 sm:px-6 lg:px-8 py-6 lg:py-7 ${coachShellPadBottom}`

/** Initials from a display name (up to two letters). */
export function coachInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}
