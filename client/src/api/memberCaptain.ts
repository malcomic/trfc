import api from './index'
import type { CaptainChatMessage } from './captains'

export interface MemberCaptainThreadResponse {
  conversation: {
    id: string
    captainId: string
    memberId: string
    lastMessageAt: string
  } | null
  messages: CaptainChatMessage[]
  captain: { id: string; name: string } | null
  unreadCount: number
}

export const getMyCaptainMessages = async (): Promise<MemberCaptainThreadResponse> => {
  const response = await api.get('/me/captain/messages')
  return response.data
}

export const postMyCaptainMessage = async (
  body: string
): Promise<{ message: CaptainChatMessage; captain: { id: string; name: string } }> => {
  const response = await api.post('/me/captain/messages', { body })
  return response.data
}

export const getMyCaptainMessagesUnreadCount = async (): Promise<number> => {
  const response = await api.get<{ count: number }>('/me/captain/messages/unread-count')
  return response.data.count
}
