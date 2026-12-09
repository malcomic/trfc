import { describe, it, expect, vi, beforeEach } from 'vitest'
import jwt from 'jsonwebtoken'
import {
  broadcastGroupEvent,
  subscribeToGroup,
  unsubscribeClient,
  verifyWsToken,
  type WsClient,
} from '../../utils/groupWsHub.js'

const makeSocket = (readyState = 1): WsClient => ({
  readyState,
  send: vi.fn(),
  close: vi.fn(),
})

describe('groupWsHub', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-ws-secret'
  })

  it('verifies valid JWTs and rejects invalid or missing tokens', () => {
    const token = jwt.sign({ id: 'u1', role: 'member' }, 'test-ws-secret')
    expect(verifyWsToken(token)).toEqual({ id: 'u1', role: 'member' })
    expect(verifyWsToken('bad-token')).toBeNull()
    expect(verifyWsToken(null)).toBeNull()
  })

  it('fans out events only to open subscribers in the same group and cleans up on unsubscribe', () => {
    const openA = makeSocket(1)
    const closedA = makeSocket(3)
    const openB = makeSocket(1)

    subscribeToGroup('g1', openA)
    subscribeToGroup('g1', closedA)
    subscribeToGroup('g2', openB)

    broadcastGroupEvent('g1', { type: 'message:removed', messageId: 'm1' })

    expect(openA.send).toHaveBeenCalledTimes(1)
    expect(JSON.parse(vi.mocked(openA.send).mock.calls[0][0])).toEqual({
      type: 'message:removed',
      messageId: 'm1',
      groupId: 'g1',
    })
    expect(closedA.send).not.toHaveBeenCalled()
    expect(openB.send).not.toHaveBeenCalled()

    unsubscribeClient(openA)
    broadcastGroupEvent('g1', { type: 'message:removed', messageId: 'm2' })
    expect(openA.send).toHaveBeenCalledTimes(1)

    unsubscribeClient(closedA)
    unsubscribeClient(openB)
  })
})
