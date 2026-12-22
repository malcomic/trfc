import { Request, Response } from 'express'
import {
  CaptainMessagingError,
  findConversation,
  getMemberCaptain,
  getOrCreateConversation,
  listMessages,
  markConversationRead,
  postMessage,
  unreadCountForMember,
} from '../utils/captainMessaging.js'

function handleError(res: Response, error: unknown, fallback: string) {
  if (error instanceof CaptainMessagingError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: fallback })
}

/** Thread with the member's registered captain. */
export async function getMyCaptainMessages(req: Request, res: Response) {
  try {
    const captain = await getMemberCaptain(req.user!.id)
    if (!captain) {
      return res.json({ conversation: null, messages: [], captain: null, unreadCount: 0 })
    }

    const conversation = await findConversation(captain.captainId, req.user!.id)
    if (!conversation) {
      return res.json({
        conversation: null,
        messages: [],
        captain: { id: captain.captainId, name: captain.captainName },
        unreadCount: 0,
      })
    }

    const unreadCount = await unreadCountForMember(req.user!.id)
    await markConversationRead(conversation.id, req.user!.id)
    const messages = await listMessages(conversation.id, req.user!.id)
    res.json({
      conversation: {
        id: conversation.id,
        captainId: conversation.captain_id,
        memberId: conversation.member_id,
        lastMessageAt: conversation.last_message_at,
      },
      messages,
      captain: { id: captain.captainId, name: captain.captainName },
      unreadCount,
    })
  } catch (error) {
    handleError(res, error, 'Failed to load captain messages')
  }
}

/** Member reply to their captain. */
export async function postMyCaptainMessage(req: Request, res: Response) {
  try {
    const captain = await getMemberCaptain(req.user!.id)
    if (!captain) {
      return res.status(400).json({ error: 'You need to pick a captain before messaging them' })
    }

    const conversation = await getOrCreateConversation(captain.captainId, req.user!.id)
    const message = await postMessage({
      conversationId: conversation.id,
      senderId: req.user!.id,
      body: req.body?.body,
      kind: 'message',
    })
    res.status(201).json({
      conversation: {
        id: conversation.id,
        captainId: conversation.captain_id,
        memberId: conversation.member_id,
        lastMessageAt: conversation.last_message_at,
      },
      message,
      captain: { id: captain.captainId, name: captain.captainName },
    })
  } catch (error) {
    handleError(res, error, 'Failed to send message')
  }
}

export async function getMyCaptainMessagesUnreadCount(req: Request, res: Response) {
  try {
    const captain = await getMemberCaptain(req.user!.id)
    if (!captain) return res.json({ count: 0 })
    res.json({ count: await unreadCountForMember(req.user!.id) })
  } catch (error) {
    handleError(res, error, 'Failed to load unread count')
  }
}
