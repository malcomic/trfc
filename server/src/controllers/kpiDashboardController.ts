import { Request, Response } from 'express'
import { KpiDashboardError, getKpiMonth } from '../utils/kpiDashboard.js'
import {
  getKpiSplit,
  loadKpiChanges,
  saveKpiAdSpend,
  saveKpiTargets,
  saveKpiWhatsappSize,
} from '../utils/kpiPhase2.js'
import { parseKpiMonth } from '../utils/kpiDashboard.js'
import { closeKpiMonth, reopenKpiMonth } from '../utils/kpiPhase3.js'

function sendError(res: Response, error: unknown, fallback: string) {
  if (error instanceof KpiDashboardError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: fallback })
}

export async function getKpiMonthHandler(req: Request, res: Response) {
  try {
    res.json(await getKpiMonth(req.query.month))
  } catch (error) {
    sendError(res, error, 'Failed to load the KPI dashboard')
  }
}

export async function getKpiSplitHandler(req: Request, res: Response) {
  try {
    res.json(await getKpiSplit(req.query.month, req.query.metric))
  } catch (error) {
    sendError(res, error, 'Failed to load the KPI split')
  }
}

export async function putKpiTargetsHandler(req: Request, res: Response) {
  try {
    res.json(await saveKpiTargets(req.body?.month, req.body?.targets, req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to save KPI targets')
  }
}

export async function putKpiInputsHandler(req: Request, res: Response) {
  try {
    res.json(await saveKpiAdSpend(req.body?.month, req.body?.adSpend, req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to save ad spend')
  }
}

export async function putKpiWhatsappHandler(req: Request, res: Response) {
  try {
    res.json(
      await saveKpiWhatsappSize({
        month: req.body?.month,
        captainId: req.body?.captainId,
        headcount: req.body?.headcount,
        adminId: req.user!.id,
      })
    )
  } catch (error) {
    sendError(res, error, 'Failed to save WhatsApp size')
  }
}

export async function postKpiCloseHandler(req: Request, res: Response) {
  try {
    res.json(await closeKpiMonth(req.body?.month, req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to close the KPI month')
  }
}

export async function postKpiReopenHandler(req: Request, res: Response) {
  try {
    res.json(await reopenKpiMonth(req.body?.month, req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to reopen the KPI month')
  }
}

export async function getKpiChangesHandler(req: Request, res: Response) {
  try {
    const month = parseKpiMonth(req.query.month)
    res.json({ month, changes: await loadKpiChanges(month) })
  } catch (error) {
    sendError(res, error, 'Failed to load the KPI change log')
  }
}
