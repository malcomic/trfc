import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getInvitePromptState,
  markInvitePromptDismissed,
  markInvitePromptShown,
  markInviteShared,
  resetInvitePromptState,
  shouldAutoOpenInvitePrompt,
} from '../../utils/invitePrompt'

function withStore() {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  })
}

describe('invitePrompt state', () => {
  beforeEach(() => {
    withStore()
    resetInvitePromptState()
  })

  it('auto-opens by default', () => {
    expect(shouldAutoOpenInvitePrompt(new Date('2026-12-10T09:00:00.000Z'))).toBe(true)
  })

  it('suppresses auto-open after same-day dismissal', () => {
    markInvitePromptDismissed(new Date('2026-12-10T09:00:00.000Z'))
    expect(shouldAutoOpenInvitePrompt(new Date('2026-12-10T21:00:00.000Z'))).toBe(false)
    expect(shouldAutoOpenInvitePrompt(new Date('2026-12-11T09:00:00.000Z'))).toBe(true)
  })

  it('suppresses auto-open after share', () => {
    markInviteShared()
    expect(shouldAutoOpenInvitePrompt()).toBe(false)
  })

  it('stores shown timestamp', () => {
    markInvitePromptShown(12345)
    expect(getInvitePromptState().lastShownAt).toBe(12345)
  })
})
