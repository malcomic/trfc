import { Request, Response } from 'express'
import {
  EventPlannerError,
  closeEventPlanner,
  getEventPlanner,
  getEventPlannerSettings,
  listPreviousPlannerEvents,
  parsePlannerSettings,
  previewEventPlanner,
  publishPlannerPrices,
  saveEventPlanner,
  updateEventPlannerSettings,
  verifyHostChecklist,
} from '../utils/eventPlanner.js'

function sendPlannerError(res: Response, error: unknown, fallback: string) {
  if (error instanceof EventPlannerError) return res.status(error.status).json({ error: error.message })
  console.error(error)
  return res.status(500).json({ error: fallback })
}

export async function getPlannerSettingsHandler(_req: Request, res: Response) {
  try {
    res.json(await getEventPlannerSettings())
  } catch (error) {
    sendPlannerError(res, error, 'Failed to load planner settings')
  }
}

export async function putPlannerSettingsHandler(req: Request, res: Response) {
  try {
    const current = await getEventPlannerSettings()
    const next = parsePlannerSettings(req.body, current)
    res.json(await updateEventPlannerSettings(next, req.user!.id))
  } catch (error) {
    sendPlannerError(res, error, 'Failed to save planner settings')
  }
}

export async function getEventPlannerHandler(req: Request, res: Response) {
  try {
    res.json(await getEventPlanner(String(req.params.id)))
  } catch (error) {
    sendPlannerError(res, error, 'Failed to load the event planner')
  }
}

export async function putEventPlannerHandler(req: Request, res: Response) {
  try {
    res.json(await saveEventPlanner(String(req.params.id), req.body, req.user!.id))
  } catch (error) {
    sendPlannerError(res, error, 'Failed to save the event planner')
  }
}

export async function previewEventPlannerHandler(req: Request, res: Response) {
  try {
    res.json(await previewEventPlanner(String(req.params.id), req.body))
  } catch (error) {
    sendPlannerError(res, error, 'Failed to preview the event planner')
  }
}

export async function closeEventPlannerHandler(req: Request, res: Response) {
  try {
    res.json(await closeEventPlanner(String(req.params.id), req.body?.actualCosts, req.user!.id))
  } catch (error) {
    sendPlannerError(res, error, 'Failed to close the event planner')
  }
}

export async function previousPlannerEventsHandler(req: Request, res: Response) {
  try {
    res.json(await listPreviousPlannerEvents(String(req.params.id)))
  } catch (error) {
    sendPlannerError(res, error, 'Failed to list previous events')
  }
}

export async function publishPlannerPricesHandler(req: Request, res: Response) {
  try {
    res.json(await publishPlannerPrices(String(req.params.id), req.body?.confirmLiveChange === true, req.user!.id))
  } catch (error) {
    sendPlannerError(res, error, 'Failed to publish planner prices')
  }
}

export async function verifyHostChecklistHandler(req: Request, res: Response) {
  try {
    res.json(
      await verifyHostChecklist(String(req.params.id), req.body?.item, req.body?.confirmed === true, req.user!.id)
    )
  } catch (error) {
    sendPlannerError(res, error, 'Failed to update the host checklist')
  }
}
