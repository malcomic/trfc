import { query } from '../config/db.js'
import { REPLY_TARGET_HOURS } from '../config/coaching.js'
import { getAssignedCoach } from './coachAccess.js'
import { getOrCreateConversation, MESSAGE_MAX_LENGTH, postMessage } from './coachMessaging.js'
import { describeDay } from './nairobiDate.js'

export const WELCOME_TEMPLATE_MAX_LENGTH = 1000

export const WELCOME_PLACEHOLDERS = ['first_name', 'program', 'coach_name', 'batch_start', 'goal'] as const
export type WelcomePlaceholder = (typeof WELCOME_PLACEHOLDERS)[number]

/** Each line is its own sentence group. A sentence with a missing value (no batch, no goal) is left out. */
export const DEFAULT_WELCOME_TEMPLATE = [
  `Hi {first_name}, welcome to {program}! I'm {coach_name}, your coach.`,
  `Your batch starts on {batch_start}.`,
  `I can see you want to {goal}, so we will build around that.`,
  `Message me here any time. I aim to reply within ${REPLY_TARGET_HOURS} hours.`,
].join('\n')

/** Finder goals written so they fit after "you want to". */
const GOAL_PHRASES: Record<string, string> = {
  lose_fat: 'lose fat',
  build_muscle: 'build muscle',
  get_stronger: 'get stronger',
  start_running: 'start running',
  longer_race: 'run a longer race',
  hike: 'hike',
}

export function goalPhrase(goal: unknown): string | null {
  return typeof goal === 'string' ? (GOAL_PHRASES[goal] ?? null) : null
}

export type WelcomeValues = Partial<Record<WelcomePlaceholder, string | null>>

const TOKEN = /\{([a-z_]+)\}/g

/** Splits a line after sentence-ending punctuation, keeping the punctuation with its sentence. */
function splitSentences(line: string): string[] {
  return line.match(/[^.!?]+[.!?]*\s*/g) ?? [line]
}

/**
 * Fills a coach's welcome template. A sentence that needs a value we do not have is dropped, and
 * unknown {placeholders} are removed so a typo never reaches a member.
 */
export function renderWelcome(template: string, values: WelcomeValues): string {
  const lines = template
    .split('\n')
    .map((line) => {
      const kept = splitSentences(line).filter((sentence) => {
        for (const match of sentence.matchAll(TOKEN)) {
          const name = match[1] as WelcomePlaceholder
          if (!(WELCOME_PLACEHOLDERS as readonly string[]).includes(name)) continue
          if (!values[name]) return false
        }
        return true
      })
      return kept
        .join('')
        .replace(TOKEN, (_all, name: string) => (values[name as WelcomePlaceholder] ?? '').toString())
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
    })
    .filter((line, index, all) => line !== '' || (index > 0 && all[index - 1] !== ''))
  return lines.join('\n').trim().slice(0, MESSAGE_MAX_LENGTH)
}

export function normalizeWelcomeTemplate(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new Error('Welcome message must be text')
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length > WELCOME_TEMPLATE_MAX_LENGTH) {
    throw new Error(`Welcome message must be ${WELCOME_TEMPLATE_MAX_LENGTH} characters or fewer`)
  }
  return trimmed
}

/** The sample member used for the template preview. */
export const WELCOME_PREVIEW_VALUES: WelcomeValues = {
  first_name: 'Amina',
  program: 'Run Club',
  coach_name: 'Coach',
  batch_start: 'Saturday 12 December',
  goal: 'start running',
}

export async function getWelcomeTemplate(coachId: string): Promise<string> {
  const result = await query(`SELECT welcome_template FROM coaches WHERE user_id = $1`, [coachId])
  return (result.rows[0]?.welcome_template as string | null) || DEFAULT_WELCOME_TEMPLATE
}

/**
 * Sends the coach's welcome message to a member who just joined. It goes out once per enrolment:
 * the database allows one welcome per conversation. Does nothing when the program has no coach yet
 * (members are not backfilled when a coach is assigned later). Never throws.
 */
export async function sendWelcomeMessage(input: { userId: string; programId: string }): Promise<boolean> {
  try {
    const coach = await getAssignedCoach(input.programId)
    if (!coach) return false

    const [details, template] = await Promise.all([
      query(
        `SELECT u.name, p.name AS program_name,
                to_char(b.start_date, 'YYYY-MM-DD') AS batch_start,
                pe.quiz_answers #>> '{answers,goal}' AS goal
         FROM program_enrollments pe
         JOIN users u ON u.id = pe.user_id
         JOIN programs p ON p.id = pe.program
         LEFT JOIN program_batches b ON b.id = pe.batch_id
         WHERE pe.user_id = $1 AND pe.program = $2`,
        [input.userId, input.programId]
      ),
      getWelcomeTemplate(coach.userId),
    ])
    const row = details.rows[0]
    if (!row) return false

    const body = renderWelcome(template, {
      first_name: String(row.name ?? '').trim().split(/\s+/)[0] || null,
      program: row.program_name,
      coach_name: coach.name,
      batch_start: row.batch_start ? describeDay(row.batch_start) : null,
      goal: goalPhrase(row.goal),
    })
    if (!body) return false

    const conversation = await getOrCreateConversation(input.programId, input.userId)
    const existing = await query(
      `SELECT 1 FROM coach_messages WHERE conversation_id = $1 AND kind = 'welcome' LIMIT 1`,
      [conversation.id]
    )
    if (existing.rows.length > 0) return false
    await postMessage({ conversationId: conversation.id, senderId: coach.userId, body, kind: 'welcome' })
    return true
  } catch (error) {
    // A second welcome loses to the unique index; anything else is logged. Joining must never fail because of this.
    const code = (error as { code?: string } | null)?.code
    if (code !== '23505') console.error(`Welcome message failed for ${input.userId} in ${input.programId}:`, error)
    return false
  }
}
