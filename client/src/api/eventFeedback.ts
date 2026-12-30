import api from './index'

export interface EventFeedbackForm {
  eventId: string
  title: string
  eventDate: string
  replied: boolean
  replyKind: 'feedback' | 'testimonial' | null
}

export const getMyEventFeedbackForm = async (eventId: string): Promise<EventFeedbackForm> =>
  (await api.get(`/users/me/events/${eventId}/feedback`)).data

export const submitMyEventFeedback = async (
  eventId: string,
  data: { kind: 'feedback' | 'testimonial'; message: string; memberName?: string; rating?: number }
) => (await api.post(`/users/me/events/${eventId}/feedback`, data)).data
