import { query } from '../config/db.js'
import { appendCaptainPoints, getCaptainPointsSettings } from './captainPoints.js'

export class MemberIssueError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export type MemberIssueKind = 'feedback' | 'issue'
export type MemberIssueStatus = 'open' | 'solved'

export interface MemberIssueRow {
  id: string
  user_id: string
  captain_id: string | null
  kind: MemberIssueKind
  message: string
  status: MemberIssueStatus
  created_at: Date | string
  solved_at: Date | string | null
  solved_by: string | null
  member_name?: string | null
  captain_name?: string | null
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function asKind(value: unknown): MemberIssueKind {
  if (value === 'feedback' || value === 'issue') return value
  throw new MemberIssueError('Kind must be feedback or issue')
}

function asMessage(value: unknown): string {
  if (typeof value !== 'string') throw new MemberIssueError('Message is required')
  const message = value.trim()
  if (message.length < 10 || message.length > 2000) {
    throw new MemberIssueError('Message must be 10 to 2000 characters')
  }
  return message
}

const LIST_SELECT = `
  SELECT i.id, i.user_id, i.captain_id, i.kind, i.message, i.status,
         i.created_at, i.solved_at, i.solved_by,
         u.name AS member_name,
         cuser.name AS captain_name
  FROM member_issues i
  JOIN users u ON u.id = i.user_id
  LEFT JOIN users cuser ON cuser.id = i.captain_id
`

export async function submitMemberIssue(
  userId: string,
  body: { kind?: unknown; message?: unknown }
): Promise<MemberIssueRow> {
  const kind = asKind(body.kind)
  const message = asMessage(body.message)
  const user = await query(`SELECT captain_id FROM users WHERE id = $1`, [userId])
  if (user.rows.length === 0) throw new MemberIssueError('Member not found', 404)
  const captainId = (user.rows[0].captain_id as string | null) ?? null
  const inserted = await query(
    `INSERT INTO member_issues (user_id, captain_id, kind, message)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, captain_id, kind, message, status, created_at, solved_at, solved_by`,
    [userId, captainId, kind, message]
  )
  return inserted.rows[0] as MemberIssueRow
}

export async function listMyIssues(userId: string): Promise<MemberIssueRow[]> {
  const result = await query(
    `${LIST_SELECT} WHERE i.user_id = $1 ORDER BY i.created_at DESC`,
    [userId]
  )
  return result.rows as MemberIssueRow[]
}

export async function listCaptainIssues(captainId: string): Promise<MemberIssueRow[]> {
  const result = await query(
    `${LIST_SELECT}
     WHERE i.captain_id = $1
     ORDER BY CASE WHEN i.status = 'open' THEN 0 ELSE 1 END, i.created_at DESC`,
    [captainId]
  )
  return result.rows as MemberIssueRow[]
}

export async function listAdminIssues(opts?: { openIssuesOnly?: boolean }): Promise<MemberIssueRow[]> {
  const filter = opts?.openIssuesOnly ? `WHERE i.kind = 'issue' AND i.status = 'open'` : ''
  const result = await query(
    `${LIST_SELECT} ${filter}
     ORDER BY CASE WHEN i.status = 'open' THEN 0 ELSE 1 END, i.created_at DESC`
  )
  return result.rows as MemberIssueRow[]
}

function withinSevenDays(createdAt: Date | string, solvedAt: Date | string): boolean {
  const created = new Date(createdAt).getTime()
  const solved = new Date(solvedAt).getTime()
  if (!Number.isFinite(created) || !Number.isFinite(solved)) return false
  return solved - created <= SEVEN_DAYS_MS
}

export async function solveMemberIssue(input: {
  issueId: string
  solvedBy: string
  actorCaptainId?: string | null
}): Promise<{ issue: MemberIssueRow; awarded: boolean; points: number }> {
  const existing = await query(`SELECT * FROM member_issues WHERE id = $1`, [input.issueId])
  const issue = existing.rows[0] as MemberIssueRow | undefined
  if (!issue) throw new MemberIssueError('Issue not found', 404)
  if (issue.kind !== 'issue') throw new MemberIssueError('Feedback cannot be marked solved')
  if (issue.status !== 'open') throw new MemberIssueError('This issue is already solved', 409)
  if (input.actorCaptainId && issue.captain_id !== input.actorCaptainId) {
    throw new MemberIssueError('This issue is not assigned to you', 403)
  }

  const updated = await query(
    `UPDATE member_issues
     SET status = 'solved', solved_at = NOW(), solved_by = $2
     WHERE id = $1 AND kind = 'issue' AND status = 'open'
     RETURNING id, user_id, captain_id, kind, message, status, created_at, solved_at, solved_by`,
    [input.issueId, input.solvedBy]
  )
  const solved = updated.rows[0] as MemberIssueRow | undefined
  if (!solved) throw new MemberIssueError('This issue is already solved', 409)

  let awarded = false
  let points = 0
  if (solved.captain_id && withinSevenDays(solved.created_at, solved.solved_at ?? new Date())) {
    const settings = await getCaptainPointsSettings()
    points = settings.issueSolvePoints
    if (points > 0) {
      const row = await appendCaptainPoints({
        captainId: solved.captain_id,
        points,
        kind: 'issue_solved',
        sourceType: 'member_issue',
        sourceId: solved.id,
        createdBy: input.solvedBy,
        note: 'Member issue solved within 7 days',
      })
      awarded = row != null
      if (!awarded) points = 0
    }
  }

  return { issue: solved, awarded, points: awarded ? points : 0 }
}
