import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { assertAssigned, CoachAccessError, getAssignedProgramIds } from '../utils/coachAccess.js'
import { ENGAGEMENT_ATTENTION_LIMIT, type EngagementStatus } from '../utils/coachEngagement.js'
import { loadRoster } from '../utils/coachRoster.js'

function coachId(req: Request): string {
  return req.user!.id
}

function handleAccess(res: Response, error: unknown) {
  if (error instanceof CoachAccessError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

const DEFAULT_STATUSES: EngagementStatus[] = ['needs_attention', 'inactive']

function parseStatusFilter(raw: unknown): EngagementStatus[] {
  if (typeof raw !== 'string' || !raw.trim()) return DEFAULT_STATUSES
  const allowed = new Set<EngagementStatus>(['on_track', 'needs_attention', 'inactive', 'completed'])
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is EngagementStatus => allowed.has(s as EngagementStatus))
  return parts.length > 0 ? parts : DEFAULT_STATUSES
}

export async function getEngagementAttention(req: Request, res: Response) {
  try {
    const id = coachId(req)
    let programIds = await getAssignedProgramIds(id)
    if (programIds.length === 0) {
      return res.json({ items: [] })
    }

    const programFilter = typeof req.query.program === 'string' ? req.query.program : null
    if (programFilter) {
      const program = await assertAssigned(id, programFilter)
      programIds = [program.id]
    }

    const statusFilter = new Set(parseStatusFilter(req.query.status))

    const programs = await query(`SELECT id, slug, name FROM programs WHERE id = ANY($1::varchar[])`, [programIds])
    const programById = new Map(programs.rows.map((p) => [p.id, p]))

    const roster = await loadRoster(programIds)
    const items = roster
      .filter((m) => statusFilter.has(m.engagement.status) && programById.has(m.programId))
      .map((m) => {
        const program = programById.get(m.programId)
        return {
          participantId: m.userId,
          participantName: m.name,
          programId: program.id as string,
          programSlug: program.slug as string,
          programName: program.name as string,
          engagementStatus: m.engagement.status,
          stage: m.stage,
          quiet: m.quiet,
          daysSinceActivity: m.engagement.daysSinceActivity,
          currentWeek: m.currentWeek,
          totalWeeks: m.totalWeeks,
          reasons: m.engagement.reasons,
          lastActivityAt: (m.lastActivityAt ?? m.enrolledAt).toISOString(),
        }
      })

    const rank = (s: EngagementStatus) => (s === 'inactive' ? 0 : s === 'needs_attention' ? 1 : 2)
    items.sort((a, b) => {
      const byStatus = rank(a.engagementStatus) - rank(b.engagementStatus)
      if (byStatus !== 0) return byStatus
      return b.daysSinceActivity - a.daysSinceActivity
    })

    res.json({ items: items.slice(0, ENGAGEMENT_ATTENTION_LIMIT) })
  } catch (error) {
    handleAccess(res, error)
  }
}
