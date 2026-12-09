import { Request, Response } from 'express'
import { COACH_MEMBER_LIMIT } from '../config/coaching.js'
import {
  assertCoachGroupAccess,
  buildWeekSheetForProgram,
  canPostInGroup,
  createGroupMessage,
  GroupError,
  listCoachGroups,
  loadGroupMessages,
  loadGroupStatsForCoach,
  loadSingleMessage,
  markGroupRead,
  pinGroupMessage,
  removeGroupMessage,
  toggleGroupReaction,
  updateGroupSettings,
  validateGroupMessageBody,
} from '../utils/coachGroups.js'
import { broadcastGroupEvent } from '../utils/groupWsHub.js'
import { getPublishedContent } from '../utils/programCatalog.js'

function fail(res: Response, error: unknown) {
  if (error instanceof GroupError) return res.status(error.status).json({ error: error.message })
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

export async function getCoachGroups(req: Request, res: Response) {
  try {
    const groups = await listCoachGroups(req.user!.id)
    const placesUsed = groups.reduce((sum, g) => sum + g.activeCount, 0)
    const totalUnread = groups.reduce((sum, g) => sum + g.unreadCount, 0)
    res.json({ groups, places: { used: placesUsed, limit: COACH_MEMBER_LIMIT }, totalUnread })
  } catch (error) {
    fail(res, error)
  }
}

export async function getCoachGroupDetail(req: Request, res: Response) {
  try {
    const group = await assertCoachGroupAccess(req.user!.id, req.params.groupId)
    const [stats, pinnedMessage, content] = await Promise.all([
      loadGroupStatsForCoach(group, req.user!.id),
      group.pinnedMessageId ? loadSingleMessage(group.pinnedMessageId, req.user!.id) : Promise.resolve(null),
      getPublishedContent(group.programId),
    ])
    const weeks = (content?.weeks ?? []).map((w) => ({ week: w.week, title: w.title?.trim() || `Week ${w.week}` }))
    res.json({ group, pinnedMessage, stats, weeks })
  } catch (error) {
    fail(res, error)
  }
}

export async function getCoachGroupMessages(req: Request, res: Response) {
  try {
    const group = await assertCoachGroupAccess(req.user!.id, req.params.groupId)
    const messages = await loadGroupMessages(group.id, req.user!.id, {
      before: typeof req.query.before === 'string' ? req.query.before : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    })
    await markGroupRead(group.id, req.user!.id)
    res.json({ messages })
  } catch (error) {
    fail(res, error)
  }
}

export async function postCoachGroupMessage(req: Request, res: Response) {
  try {
    const group = await assertCoachGroupAccess(req.user!.id, req.params.groupId)
    const check = canPostInGroup({ role: 'coach', postingMode: group.postingMode, archivedAt: group.archivedAt })
    if (!check.allowed) return res.status(403).json({ error: check.reason })

    const kind = req.body?.kind === 'week_sheet' ? 'week_sheet' : 'text'
    let body: string
    let meta: Record<string, unknown> | null = null

    if (kind === 'week_sheet') {
      const sheet = await buildWeekSheetForProgram(group.programId, Number(req.body?.week))
      body = typeof req.body?.body === 'string' && req.body.body.trim() ? validateGroupMessageBody(req.body.body) : sheet.body
      meta = sheet.meta
    } else {
      body = validateGroupMessageBody(req.body?.body)
    }

    const message = await createGroupMessage({
      groupId: group.id,
      senderId: req.user!.id,
      kind,
      body,
      meta,
    })
    await markGroupRead(group.id, req.user!.id)
    broadcastGroupEvent(group.id, { type: 'message:new', message })
    res.status(201).json({ message })
  } catch (error) {
    fail(res, error)
  }
}

export async function putCoachGroupPin(req: Request, res: Response) {
  try {
    const group = await assertCoachGroupAccess(req.user!.id, req.params.groupId)
    const raw = req.body?.messageId
    const messageId = raw === null || raw === undefined || raw === '' ? null : String(raw)
    const pinnedMessage = await pinGroupMessage(group.id, messageId)
    broadcastGroupEvent(group.id, { type: 'message:pinned', pinnedMessage })
    res.json({ pinnedMessage })
  } catch (error) {
    fail(res, error)
  }
}

export async function deleteCoachGroupMessage(req: Request, res: Response) {
  try {
    const group = await assertCoachGroupAccess(req.user!.id, req.params.groupId)
    await removeGroupMessage(group.id, req.params.messageId, req.user!.id)
    broadcastGroupEvent(group.id, { type: 'message:removed', messageId: req.params.messageId })
    res.json({ ok: true })
  } catch (error) {
    fail(res, error)
  }
}

export async function putCoachGroupSettings(req: Request, res: Response) {
  try {
    const group = await assertCoachGroupAccess(req.user!.id, req.params.groupId)
    const updated = await updateGroupSettings(group.id, {
      postingMode: req.body?.postingMode,
      autoPostSettings: req.body?.autoPostSettings,
    })
    broadcastGroupEvent(group.id, {
      type: 'group:settings',
      postingMode: updated.postingMode,
      autoPostSettings: updated.autoPostSettings,
    })
    res.json({ group: updated })
  } catch (error) {
    fail(res, error)
  }
}

export async function postCoachGroupReaction(req: Request, res: Response) {
  try {
    const group = await assertCoachGroupAccess(req.user!.id, req.params.groupId)
    const result = await toggleGroupReaction(group.id, req.params.messageId, req.user!.id, req.body?.emoji)
    broadcastGroupEvent(group.id, {
      type: 'reaction:updated',
      messageId: result.messageId,
      reactions: result.reactions.map(({ emoji, count }) => ({ emoji, count })),
    })
    res.json(result)
  } catch (error) {
    fail(res, error)
  }
}
