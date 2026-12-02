import { query } from '../config/db.js';
import type { CheckinQuestion } from '../types/programContent.js';
import { getPublishedContent } from './programCatalog.js';
import {
  dateOpenWeek,
  effectiveGraduationDate,
  effectiveWeekOpens,
  loadEnrollmentState,
  openWeekFor,
  type BatchInfo,
  type FreezeInfo,
} from './programBatches.js';
import { nairobiToday } from './nairobiDate.js';

export interface CompletedDay {
  week: number;
  day: number;
  rounds_done: number;
  done: boolean;
}

export interface ProgramProgress {
  /** The week the member is on, from their check-ins. */
  currentWeek: number;
  totalWeeks: number;
  completed: CompletedDay[];
  checkedInWeeks: number[];
  graduated: boolean;
  /**
   * The highest week the member can use. Rolling members: same as currentWeek.
   * Batch members: also needs the week's open date to have passed, so 0 before the batch starts.
   */
  openWeek: number;
  batch: { id: string; name: string; startDate: string; graduationDate: string | null } | null;
  /** Date the next week opens, when the member is waiting on the date and not on a check-in. */
  nextWeekOpensOn: string | null;
  /** The member's freeze, if they have used it (past, current or upcoming). */
  freeze: FreezeInfo | null;
  /** Set only while the freeze is running. */
  frozenUntil: string | null;
}

export interface BatchProgressState {
  openWeek: number;
  nextWeekOpensOn: string | null;
  frozenUntil: string | null;
  batch: ProgramProgress['batch'];
}

/** Combines the check-in week with the batch dates and any freeze. */
export function batchProgressState(input: {
  currentWeek: number;
  totalWeeks: number;
  batch: BatchInfo | null;
  freeze: FreezeInfo | null;
  today: string;
}): BatchProgressState {
  const { currentWeek, totalWeeks, batch, freeze, today } = input;
  const frozenUntil = freeze && freeze.startsOn <= today && today < freeze.endsOn ? freeze.endsOn : null;
  if (!batch) {
    return { openWeek: currentWeek, nextWeekOpensOn: null, frozenUntil, batch: null };
  }
  const weekOpens = effectiveWeekOpens(batch, freeze);
  const dateWeek = Math.min(totalWeeks, dateOpenWeek(weekOpens, today));
  const openWeek = openWeekFor(currentWeek, dateWeek);
  const waitingOnDate = openWeek < currentWeek && openWeek < totalWeeks;
  return {
    openWeek,
    nextWeekOpensOn: waitingOnDate ? (weekOpens[openWeek] ?? null) : null,
    frozenUntil,
    batch: {
      id: batch.id,
      name: batch.name,
      startDate: batch.startDate,
      graduationDate: effectiveGraduationDate(batch, freeze),
    },
  };
}

const MAX_TEXT_ANSWER = 1000;

/** Week N + 1 opens when week N's check-in is sent. */
export function currentWeekFrom(checkinCount: number, totalWeeks: number): number {
  if (totalWeeks <= 0) return 1;
  return Math.min(totalWeeks, Math.max(0, checkinCount) + 1);
}

export function isWeekOpen(week: number, currentWeek: number): boolean {
  return Number.isInteger(week) && week >= 1 && week <= currentWeek;
}

export function parsePositiveInt(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function requireEnrollment(userId: string, program: string): Promise<boolean> {
  const result = await query(
    `SELECT 1 FROM program_enrollments WHERE user_id = $1 AND program = $2 AND status = 'active'`,
    [userId, program]
  );
  return result.rows.length > 0;
}

export async function getTotalWeeks(program: string): Promise<number> {
  const content = await getPublishedContent(program);
  return content?.weeks?.length ?? 0;
}

/** Pass totalWeeks when the caller already has the published content, to skip a lookup. */
export async function loadProgress(userId: string, program: string, knownTotalWeeks?: number): Promise<ProgramProgress> {
  const [totalWeeks, checkins, sessions, enrollment] = await Promise.all([
    knownTotalWeeks ?? getTotalWeeks(program),
    query(`SELECT week FROM program_checkins WHERE user_id = $1 AND program = $2 ORDER BY week`, [userId, program]),
    query(
      `SELECT week, day, rounds_done, completed_at IS NOT NULL AS done
       FROM program_session_progress
       WHERE user_id = $1 AND program = $2
       ORDER BY week, day`,
      [userId, program]
    ),
    loadEnrollmentState(userId, program),
  ]);
  const checkedInWeeks = checkins.rows.map((r: { week: number }) => Number(r.week));
  const currentWeek = currentWeekFrom(checkedInWeeks.length, totalWeeks);
  const batchState = batchProgressState({
    currentWeek,
    totalWeeks,
    batch: enrollment?.batch ?? null,
    freeze: enrollment?.freeze ?? null,
    today: nairobiToday(),
  });
  return {
    currentWeek,
    totalWeeks,
    openWeek: batchState.openWeek,
    batch: batchState.batch,
    nextWeekOpensOn: batchState.nextWeekOpensOn,
    freeze: enrollment?.freeze ?? null,
    frozenUntil: batchState.frozenUntil,
    completed: sessions.rows.map((r: CompletedDay) => ({
      week: Number(r.week),
      day: Number(r.day),
      rounds_done: Number(r.rounds_done),
      done: Boolean(r.done),
    })),
    checkedInWeeks,
    graduated: totalWeeks > 0 && checkedInWeeks.length >= totalWeeks,
  };
}

export type CheckinValidation = { ok: true; answers: Record<string, string> } | { ok: false; error: string };

/** Keeps only answers to known questions; choice answers must be one of the listed options. */
export function validateCheckinAnswers(questions: CheckinQuestion[], answers: unknown): CheckinValidation {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return { ok: false, error: 'Please answer the check-in questions' };
  }
  const source = answers as Record<string, unknown>;
  const clean: Record<string, string> = {};
  for (const q of questions) {
    const raw = source[q.id];
    const value = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' ? String(raw) : '';
    if (!value) {
      if (q.required) return { ok: false, error: `Please answer: ${q.label}` };
      continue;
    }
    if ((q.type === 'choice' || q.type === 'scale') && q.options?.length && !q.options.includes(value)) {
      return { ok: false, error: `Please pick an answer for: ${q.label}` };
    }
    if (value.length > MAX_TEXT_ANSWER) return { ok: false, error: `Your answer to "${q.label}" is too long` };
    clean[q.id] = value;
  }
  return { ok: true, answers: clean };
}
