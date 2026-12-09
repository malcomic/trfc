import type http from 'node:http'
import jwt from 'jsonwebtoken'
import { WebSocketServer, WebSocket } from 'ws'
import {
  assertCoachGroupAccess,
  assertMemberGroupAccess,
  type AutoPostSettings,
  type GroupMessageItem,
  type PostingMode,
} from './coachGroups.js'

export type GroupWsEvent =
  | { type: 'message:new'; message: GroupMessageItem }
  | { type: 'message:removed'; messageId: string }
  | { type: 'message:pinned'; pinnedMessage: GroupMessageItem | null }
  | { type: 'reaction:updated'; messageId: string; reactions: { emoji: string; count: number }[] }
  | { type: 'group:settings'; postingMode: PostingMode; autoPostSettings: AutoPostSettings }

export interface WsClient {
  readyState: number
  send: (data: string) => void
  close: (code?: number, reason?: string) => void
  ping?: () => void
}

const OPEN = 1
const rooms = new Map<string, Set<WsClient>>()
const clientGroups = new Map<WsClient, Set<string>>()

export function subscribeToGroup(groupId: string, client: WsClient): void {
  let set = rooms.get(groupId)
  if (!set) {
    set = new Set()
    rooms.set(groupId, set)
  }
  set.add(client)
  let groups = clientGroups.get(client)
  if (!groups) {
    groups = new Set()
    clientGroups.set(client, groups)
  }
  groups.add(groupId)
}

export function unsubscribeClient(client: WsClient): void {
  const groups = clientGroups.get(client)
  if (!groups) return
  for (const groupId of groups) {
    const set = rooms.get(groupId)
    if (!set) continue
    set.delete(client)
    if (set.size === 0) rooms.delete(groupId)
  }
  clientGroups.delete(client)
}

export function broadcastGroupEvent(groupId: string, event: GroupWsEvent): void {
  const set = rooms.get(groupId)
  if (!set || set.size === 0) return
  const payload = JSON.stringify({ ...event, groupId })
  for (const client of set) {
    if (client.readyState === OPEN) {
      try {
        client.send(payload)
      } catch {
        // Ignore broken sockets; heartbeat / close handler cleans them up.
      }
    }
  }
}

export function verifyWsToken(token: string | null | undefined): { id: string; role: string } | null {
  if (!token) return null
  const secret = process.env.JWT_SECRET
  if (!secret) return null
  try {
    const decoded = jwt.verify(token, secret) as { id?: string; role?: string }
    if (!decoded?.id || !decoded?.role) return null
    return { id: decoded.id, role: decoded.role }
  } catch {
    return null
  }
}

export function attachGroupWebSocketServer(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws/groups' })
  const alive = new WeakMap<WebSocket, boolean>()

  wss.on('connection', async (ws: WebSocket, req: http.IncomingMessage) => {
    alive.set(ws, true)
    ws.on('pong', () => alive.set(ws, true))
    ws.on('close', () => unsubscribeClient(ws))
    ws.on('error', () => unsubscribeClient(ws))

    try {
      const url = new URL(req.url ?? '', 'http://localhost')
      const authHeader = req.headers.authorization
      const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
      const token = url.searchParams.get('token') ?? bearer
      const groupId = url.searchParams.get('groupId')

      const user = verifyWsToken(token)
      if (!user) {
        ws.close(4401, 'Unauthorized')
        return
      }
      if (!groupId) {
        ws.close(4400, 'Missing groupId')
        return
      }

      if (user.role === 'coach') {
        await assertCoachGroupAccess(user.id, groupId)
      } else {
        await assertMemberGroupAccess(user.id, groupId)
      }

      subscribeToGroup(groupId, ws)
      ws.send(JSON.stringify({ type: 'connected', groupId }))
    } catch {
      ws.close(4403, 'Forbidden')
    }
  })

  const interval = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.get(ws)) {
        unsubscribeClient(ws)
        ws.terminate()
        continue
      }
      alive.set(ws, false)
      ws.ping()
    }
  }, 30_000)

  wss.on('close', () => clearInterval(interval))
  return wss
}
