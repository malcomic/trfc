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
import { getCoachKpiMonth } from '../utils/coachKpiDashboard.js'
import { getCoachKpiSplit, saveCoachKpiTargets } from '../utils/coachKpiPhase2.js'
import { closeCoachKpiMonth, reopenCoachKpiMonth } from '../utils/coachKpiPhase3.js'
import { getKpiCaptainBoard, getKpiCaptainTable } from '../utils/kpiCaptains.js'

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

export async function getKpiCaptainTableHandler(req: Request, res: Response) {
  try {
    res.json(await getKpiCaptainTable(req.query.month))
  } catch (error) {
    sendError(res, error, 'Failed to load the captain KPI table')
  }
}

export async function getKpiCaptainBoardHandler(req: Request, res: Response) {
  try {
    res.json(await getKpiCaptainBoard(req.query.month, req.params.captainId))
  } catch (error) {
    sendError(res, error, 'Failed to load the captain KPI board')
  }
}

export async function getCoachKpiMonthHandler(req: Request, res: Response) {
  try {
    res.json(await getCoachKpiMonth(req.query.month))
  } catch (error) {
    sendError(res, error, 'Failed to load the coaches KPI dashboard')
  }
}

export async function getCoachKpiSplitHandler(req: Request, res: Response) {
  try {
    res.json(await getCoachKpiSplit(req.query.month, req.query.metric))
  } catch (error) {
    sendError(res, error, 'Failed to load the coaches KPI split')
  }
}

export async function putCoachKpiTargetsHandler(req: Request, res: Response) {
  try {
    res.json(await saveCoachKpiTargets(req.body?.month, req.body?.targets, req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to save coaches KPI targets')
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

export async function postCoachKpiCloseHandler(req: Request, res: Response) {
  try {
    res.json(await closeCoachKpiMonth(req.body?.month, req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to close the coaches KPI month')
  }
}

export async function postCoachKpiReopenHandler(req: Request, res: Response) {
  try {
    res.json(await reopenCoachKpiMonth(req.body?.month, req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to reopen the coaches KPI month')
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
