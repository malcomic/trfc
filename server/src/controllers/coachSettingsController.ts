import { Request, Response } from 'express'
import { query } from '../config/db.js'
import {
  createSavedReply,
  deleteSavedReply,
  listSavedReplies,
  SavedReplyError,
  updateSavedReply,
} from '../utils/coachSavedReplies.js'
import {
  DEFAULT_WELCOME_TEMPLATE,
  getWelcomeTemplate,
  normalizeWelcomeTemplate,
  renderWelcome,
  WELCOME_PLACEHOLDERS,
  WELCOME_PREVIEW_VALUES,
  WELCOME_TEMPLATE_MAX_LENGTH,
} from '../utils/coachWelcome.js'

const coachId = (req: Request) => req.user!.id

function handleError(res: Response, error: unknown) {
  if (error instanceof SavedReplyError) return res.status(error.status).json({ error: error.message })
  console.error(error)
  return res.status(500).json({ error: 'Something went wrong' })
}

export async function getSavedReplies(req: Request, res: Response) {
  try {
    res.json({ replies: await listSavedReplies(coachId(req)) })
  } catch (error) {
    handleError(res, error)
  }
}

export async function postSavedReply(req: Request, res: Response) {
  try {
    res.status(201).json({ reply: await createSavedReply(coachId(req), req.body ?? {}) })
  } catch (error) {
    handleError(res, error)
  }
}

export async function putSavedReply(req: Request, res: Response) {
  try {
    res.json({ reply: await updateSavedReply(coachId(req), req.params.id, req.body ?? {}) })
  } catch (error) {
    handleError(res, error)
  }
}

export async function removeSavedReply(req: Request, res: Response) {
  try {
    await deleteSavedReply(coachId(req), req.params.id)
    res.json({ ok: true })
  } catch (error) {
    handleError(res, error)
  }
}

const templatePayload = (template: string, isDefault: boolean) => ({
  template,
  isDefault,
  defaultTemplate: DEFAULT_WELCOME_TEMPLATE,
  placeholders: WELCOME_PLACEHOLDERS,
  maxLength: WELCOME_TEMPLATE_MAX_LENGTH,
  preview: renderWelcome(template, WELCOME_PREVIEW_VALUES),
})

export async function getWelcomeTemplateSetting(req: Request, res: Response) {
  try {
    const template = await getWelcomeTemplate(coachId(req))
    res.json(templatePayload(template, template === DEFAULT_WELCOME_TEMPLATE))
  } catch (error) {
    handleError(res, error)
  }
}

/** Saves the welcome message. Empty text goes back to the default. With `preview: true` nothing is saved. */
export async function putWelcomeTemplateSetting(req: Request, res: Response) {
  try {
    let template: string | null
    try {
      template = normalizeWelcomeTemplate(req.body?.template)
    } catch (error) {
      return res.status(400).json({ error: (error as Error).message })
    }
    const effective = template ?? DEFAULT_WELCOME_TEMPLATE
    if (req.body?.preview === true) return res.json(templatePayload(effective, template === null))

    await query(`UPDATE coaches SET welcome_template = $2 WHERE user_id = $1`, [coachId(req), template])
    res.json(templatePayload(effective, template === null))
  } catch (error) {
    handleError(res, error)
  }
}
