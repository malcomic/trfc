import { useEffect, useRef } from 'react'
import type { AutoPostSettings, GroupMessageItem, GroupReaction, PostingMode } from '../api/groups'

export type GroupWsIncoming =
  | { type: 'connected'; groupId: string }
  | { type: 'message:new'; groupId: string; message: GroupMessageItem }
  | { type: 'message:removed'; groupId: string; messageId: string }
  | { type: 'message:pinned'; groupId: string; pinnedMessage: GroupMessageItem | null }
  | { type: 'reaction:updated'; groupId: string; messageId: string; reactions: { emoji: GroupReaction; count: number }[] }
  | { type: 'group:settings'; groupId: string; postingMode: PostingMode; autoPostSettings: AutoPostSettings }

function buildWsUrl(groupId: string, token: string): string {
  const apiUrl = import.meta.env.VITE_API_URL as string | undefined
  let base: string
  if (apiUrl && /^https?:\/\//.test(apiUrl)) {
    const parsed = new URL(apiUrl)
    const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
    base = `${proto}//${parsed.host}`
  } else {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    base = `${proto}//${window.location.host}`
  }
  return `${base}/ws/groups?groupId=${encodeURIComponent(groupId)}&token=${encodeURIComponent(token)}`
}

/**
 * Connects to `/ws/groups` for live group chat events. Reconnects with backoff on drop and
 * calls `onReconnect` so the caller can catch up via REST.
 */
export function useGroupSocket(
  groupId: string | null | undefined,
  onEvent: (event: GroupWsIncoming) => void,
  onReconnect?: () => void
) {
  const onEventRef = useRef(onEvent)
  const onReconnectRef = useRef(onReconnect)
  onEventRef.current = onEvent
  onReconnectRef.current = onReconnect

  useEffect(() => {
    if (!groupId) return
    const token = localStorage.getItem('token')
    if (!token) return

    let closed = false
    let socket: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let attempt = 0
    let connectedOnce = false

    const connect = () => {
      if (closed) return
      try {
        socket = new WebSocket(buildWsUrl(groupId, token))
      } catch {
        scheduleReconnect()
        return
      }

      socket.onopen = () => {
        attempt = 0
        if (connectedOnce) onReconnectRef.current?.()
        connectedOnce = true
      }

      socket.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as GroupWsIncoming
          onEventRef.current(parsed)
        } catch {
          // Ignore malformed frames.
        }
      }

      socket.onclose = (evt) => {
        if (closed) return
        if (evt.code === 4401 || evt.code === 4403) return
        scheduleReconnect()
      }

      socket.onerror = () => {
        socket?.close()
      }
    }

    const scheduleReconnect = () => {
      if (closed) return
      const delay = Math.min(1000 * Math.pow(2, attempt), 15_000)
      attempt += 1
      timer = setTimeout(connect, delay)
    }

    connect()
    return () => {
      closed = true
      if (timer) clearTimeout(timer)
      socket?.close()
    }
  }, [groupId])
}
