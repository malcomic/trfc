import { Request, Response } from 'express'
import {
  MemberIssueError,
  listAdminIssues,
  listCaptainIssues,
  listMyIssues,
  solveMemberIssue,
  submitMemberIssue,
} from '../utils/memberIssues.js'

function sendError(res: Response, error: unknown, fallback: string) {
  if (error instanceof MemberIssueError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: fallback })
}

export async function getMyIssuesHandler(req: Request, res: Response) {
  try {
    res.json(await listMyIssues(req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to load your feedback')
  }
}

export async function postMyIssueHandler(req: Request, res: Response) {
  try {
    const row = await submitMemberIssue(req.user!.id, {
      kind: req.body?.kind,
      message: req.body?.message,
    })
    res.status(201).json(row)
  } catch (error) {
    sendError(res, error, 'Failed to send your message')
  }
}

export async function getMyCaptainIssuesHandler(req: Request, res: Response) {
  try {
    res.json(await listCaptainIssues(req.user!.id))
  } catch (error) {
    sendError(res, error, 'Failed to load issues')
  }
}

export async function solveMyCaptainIssueHandler(req: Request, res: Response) {
  try {
    const result = await solveMemberIssue({
      issueId: String(req.params.id),
      solvedBy: req.user!.id,
      actorCaptainId: req.user!.id,
    })
    res.json(result)
  } catch (error) {
    sendError(res, error, 'Failed to solve the issue')
  }
}

export async function listAdminIssuesHandler(req: Request, res: Response) {
  try {
    const openIssuesOnly = req.query.open === '1' || req.query.open === 'true'
    res.json(await listAdminIssues({ openIssuesOnly }))
  } catch (error) {
    sendError(res, error, 'Failed to load issues')
  }
}

export async function solveAdminIssueHandler(req: Request, res: Response) {
  try {
    const result = await solveMemberIssue({
      issueId: String(req.params.id),
      solvedBy: req.user!.id,
    })
    res.json(result)
  } catch (error) {
    sendError(res, error, 'Failed to solve the issue')
  }
}
