import { Request, Response } from 'express'
import {
  SettlementError,
  addEventCost,
  addEventOtherRevenue,
  approveSettlement,
  deleteEventCost,
  deleteEventOtherRevenue,
  getSettlement,
} from '../utils/eventSettlement.js'

function sendSettlementError(res: Response, error: unknown, fallback: string) {
  if (error instanceof SettlementError) return res.status(error.status).json({ error: error.message })
  console.error(error)
  return res.status(500).json({ error: fallback })
}

export async function getEventFeedbackAdmin(req: Request, res: Response) {
  try {
    const { loadEventFeedbackSummary } = await import('../utils/eventFeedback.js')
    res.json(await loadEventFeedbackSummary(String(req.params.id)))
  } catch (error) {
    const { EventFeedbackError } = await import('../utils/eventFeedback.js')
    if (error instanceof EventFeedbackError) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Failed to load event feedback' })
  }
}

export async function sendEventFeedbackAdmin(req: Request, res: Response) {
  try {
    const { queueEventFeedbackEmails } = await import('../utils/eventFeedback.js')
    const result = await queueEventFeedbackEmails(String(req.params.id), req.user!.id)
    const { runEventFeedbackEmailTick } = await import('../jobs/eventFeedbackEmails.js')
    void runEventFeedbackEmailTick()
    res.json(result)
  } catch (error) {
    const { EventFeedbackError } = await import('../utils/eventFeedback.js')
    if (error instanceof EventFeedbackError) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Failed to send feedback email' })
  }
}

export async function getEventSettlement(req: Request, res: Response) {
  try {
    res.json(await getSettlement(String(req.params.id)))
  } catch (error) {
    sendSettlementError(res, error, 'Failed to load the event settlement')
  }
}

export async function createEventCost(req: Request, res: Response) {
  try {
    res.status(201).json(await addEventCost(String(req.params.id), req.body?.label, req.body?.amount, req.user!.id))
  } catch (error) {
    sendSettlementError(res, error, 'Failed to add the cost')
  }
}

export async function removeEventCost(req: Request, res: Response) {
  try {
    await deleteEventCost(String(req.params.id), String(req.params.costId))
    res.json({ message: 'Cost removed' })
  } catch (error) {
    sendSettlementError(res, error, 'Failed to remove the cost')
  }
}

export async function createEventOtherRevenue(req: Request, res: Response) {
  try {
    res
      .status(201)
      .json(await addEventOtherRevenue(String(req.params.id), req.body?.label, req.body?.amount, req.user!.id))
  } catch (error) {
    sendSettlementError(res, error, 'Failed to add the other revenue')
  }
}

export async function removeEventOtherRevenue(req: Request, res: Response) {
  try {
    await deleteEventOtherRevenue(String(req.params.id), String(req.params.revenueId))
    res.json({ message: 'Other revenue removed' })
  } catch (error) {
    sendSettlementError(res, error, 'Failed to remove the other revenue')
  }
}

export async function approveEventSettlement(req: Request, res: Response) {
  try {
    await approveSettlement(String(req.params.id), req.user!.id)
    res.json(await getSettlement(String(req.params.id)))
  } catch (error) {
    sendSettlementError(res, error, 'Failed to approve the settlement')
  }
}
