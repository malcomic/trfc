const STORAGE_KEY = 'trfc_invite_prompt_v1'

interface InvitePromptState {
  lastShownAt: number | null
  dismissedOn: string | null
  shared: boolean
  used: boolean
}

const DEFAULT_STATE: InvitePromptState = {
  lastShownAt: null,
  dismissedOn: null,
  shared: false,
  used: false,
}

function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function getInvitePromptState(): InvitePromptState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_STATE }
    const parsed = JSON.parse(raw) as Partial<InvitePromptState>
    return {
      lastShownAt: typeof parsed.lastShownAt === 'number' ? parsed.lastShownAt : null,
      dismissedOn: typeof parsed.dismissedOn === 'string' ? parsed.dismissedOn : null,
      shared: Boolean(parsed.shared),
      used: Boolean(parsed.used),
    }
  } catch {
    return { ...DEFAULT_STATE }
  }
}

function saveInvitePromptState(next: InvitePromptState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* storage unavailable */
  }
}

export function markInvitePromptShown(now = Date.now()): void {
  const next = getInvitePromptState()
  next.lastShownAt = now
  saveInvitePromptState(next)
}

export function markInvitePromptDismissed(now = new Date()): void {
  const next = getInvitePromptState()
  next.dismissedOn = todayKey(now)
  saveInvitePromptState(next)
}

export function markInviteShared(): void {
  const next = getInvitePromptState()
  next.shared = true
  saveInvitePromptState(next)
}

export function shouldAutoOpenInvitePrompt(now = new Date()): boolean {
  const state = getInvitePromptState()
  if (state.used || state.shared) return false
  if (state.dismissedOn === todayKey(now)) return false
  return true
}

export function resetInvitePromptState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable */
  }
}
