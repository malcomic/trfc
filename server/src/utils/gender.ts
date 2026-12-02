import { query } from '../config/db.js'

/** Members join a women's or a men's group, so gender is one of these two. */
export type Gender = 'woman' | 'man'

export function parseGender(value: unknown): Gender | null {
  return value === 'woman' || value === 'man' ? value : null
}

/** The program finder asks "women" or "men". */
export function genderFromFinderSex(sex: unknown): Gender | null {
  if (sex === 'women') return 'woman'
  if (sex === 'men') return 'man'
  return null
}

/** Reads the finder's sex answer out of stored or submitted quiz answers (version 2 shape). */
export function genderFromQuizAnswers(quizAnswers: unknown): Gender | null {
  if (!quizAnswers || typeof quizAnswers !== 'object') return null
  const answers = (quizAnswers as { answers?: unknown }).answers
  if (!answers || typeof answers !== 'object') return null
  return genderFromFinderSex((answers as { sex?: unknown }).sex)
}

export class GenderRequiredError extends Error {
  code = 'GENDER_REQUIRED' as const
  status = 400
  constructor() {
    super('Choose Women or Men in your profile first. It decides which group you join.')
  }
}

/**
 * The member's gender for joining a program. A choice sent with the request wins and is saved;
 * otherwise the saved value is used, then the finder answer. Returns null when none is known.
 */
export async function resolveMemberGender(
  userId: string,
  chosen: unknown,
  quizAnswers?: unknown
): Promise<Gender | null> {
  const explicit = parseGender(chosen)
  if (chosen !== undefined && chosen !== null && chosen !== '' && !explicit) return null
  if (explicit) {
    await query('UPDATE users SET gender = $1 WHERE id = $2', [explicit, userId])
    return explicit
  }
  const existing = await query('SELECT gender FROM users WHERE id = $1', [userId])
  const saved = parseGender(existing.rows[0]?.gender)
  if (saved) return saved
  const fromQuiz = genderFromQuizAnswers(quizAnswers)
  if (fromQuiz) {
    await query('UPDATE users SET gender = $1 WHERE id = $2 AND gender IS NULL', [fromQuiz, userId])
    return fromQuiz
  }
  return null
}
