import { Request, Response } from 'express'
import {
  canPostInGroup,
  createGroupMessage,
  findMemberGroupForProgram,
  GroupError,
  listMemberGroups,
  loadGroupMessages,
  loadSingleMessage,
  markGroupRead,
  toggleGroupReaction,
  validateGroupMessageBody,
} from '../utils/coachGroups.js'
import { broadcastGroupEvent } from '../utils/groupWsHub.js'

function fail(res: Response, error: unknown) {
  if (error instanceof GroupError) return res.status(error.status).json({ error: error.message })
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

export async function getMyGroups(req: Request, res: Response) {
  try {
    const groups = await listMemberGroups(req.user!.id)
    res.json({ groups })
  } catch (error) {
    fail(res, error)
  }
}

export async function getProgramGroup(req: Request, res: Response) {
  try {
    const found = await findMemberGroupForProgram(req.user!.id, req.params.program)
    if (found.needsGender) {
      return res.json({ group: null, needsGender: true, canPost: false, readOnlyReason: 'Set your gender in Settings to join your group.' })
    }
    if (!found.group) return res.status(404).json({ error: 'Group not found' })
    const pinnedMessage = found.group.pinnedMessageId
      ? await loadSingleMessage(found.group.pinnedMessageId, req.user!.id)
      : null
    const postCheck = canPostInGroup({
      role: 'member',
      stage: found.stage,
      postingMode: found.group.postingMode,
      archivedAt: found.group.archivedAt,
    })
    res.json({
      group: found.group,
      needsGender: false,
      pinnedMessage,
      canPost: postCheck.allowed,
      readOnlyReason: postCheck.reason ?? null,
    })
  } catch (error) {
    fail(res, error)
  }
}

export async function getProgramGroupMessages(req: Request, res: Response) {
  try {
    const found = await findMemberGroupForProgram(req.user!.id, req.params.program)
    if (!found.group) return res.status(404).json({ error: 'Group not found' })
    const messages = await loadGroupMessages(found.group.id, req.user!.id, {
      before: typeof req.query.before === 'string' ? req.query.before : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    })
    await markGroupRead(found.group.id, req.user!.id)
    res.json({ messages })
  } catch (error) {
    fail(res, error)
  }
}

export async function postProgramGroupMessage(req: Request, res: Response) {
  try {
    const found = await findMemberGroupForProgram(req.user!.id, req.params.program)
    if (!found.group) return res.status(404).json({ error: 'Group not found' })
    const check = canPostInGroup({
      role: 'member',
      stage: found.stage,
      postingMode: found.group.postingMode,
      archivedAt: found.group.archivedAt,
    })
    if (!check.allowed) return res.status(403).json({ error: check.reason })

    const body = validateGroupMessageBody(req.body?.body)
    const message = await createGroupMessage({
      groupId: found.group.id,
      senderId: req.user!.id,
      kind: 'text',
      body,
      meta: null,
    })
    await markGroupRead(found.group.id, req.user!.id)
    broadcastGroupEvent(found.group.id, { type: 'message:new', message })
    res.status(201).json({ message })
  } catch (error) {
    fail(res, error)
  }
}

export async function postProgramGroupReaction(req: Request, res: Response) {
  try {
    const found = await findMemberGroupForProgram(req.user!.id, req.params.program)
    if (!found.group) return res.status(404).json({ error: 'Group not found' })
    const result = await toggleGroupReaction(found.group.id, req.params.messageId, req.user!.id, req.body?.emoji)
    broadcastGroupEvent(found.group.id, {
      type: 'reaction:updated',
      messageId: result.messageId,
      reactions: result.reactions.map(({ emoji, count }) => ({ emoji, count })),
    })
    res.json(result)
  } catch (error) {
    fail(res, error)
  }
}
