import { Request, Response } from 'express'
import {
  EventFeedbackError,
  getEventFeedbackForm,
  submitEventFeedback,
} from '../utils/eventFeedback.js'

export async function getMyEventFeedbackForm(req: Request, res: Response) {
  try {
    res.json(await getEventFeedbackForm(String(req.params.eventId), req.user!.id))
  } catch (error) {
    if (error instanceof EventFeedbackError) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Failed to load the feedback form' })
  }
}

export async function postMyEventFeedback(req: Request, res: Response) {
  try {
    const kind = req.body?.kind
    res.status(201).json(
      await submitEventFeedback({
        eventId: String(req.params.eventId),
        userId: req.user!.id,
        kind,
        message: typeof req.body?.message === 'string' ? req.body.message : '',
        memberName: typeof req.body?.memberName === 'string' ? req.body.memberName : undefined,
        rating: req.body?.rating != null ? Number(req.body.rating) : undefined,
      })
    )
  } catch (error) {
    if (error instanceof EventFeedbackError) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Failed to save the reply' })
  }
}
