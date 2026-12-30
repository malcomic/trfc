import { Request, Response } from 'express';
import { query } from '../config/db.js';
import { maybePostCheckinWins, maybePostSessionWins } from '../utils/groupAutoPosts.js';
import type { ProgramContent, ProgramWeekContent } from '../types/programContent.js';
import { findProgram, getPublishedContent, type ProgramRow } from '../utils/programCatalog.js';
import {
  isWeekOpen,
  loadProgress,
  parsePositiveInt,
  requireEnrollment,
  validateCheckinAnswers,
  type ProgramProgress,
} from '../utils/programProgress.js';
import { notifyCaptainOfCheckin } from '../utils/programCheckinNotify.js';
import { sendWelcomeMessage } from '../utils/coachWelcome.js';
import { batchSummary, planJoin, sendJoinError } from '../utils/programJoin.js';
import { describeDay, nairobiToday } from '../utils/nairobiDate.js';
import { lockedBody, paidProgramLock, type ProgramLock } from '../config/programLaunch.js';
export { sanitizeQuizAnswers } from '../utils/sanitizeFinderAnswers.js';
import { sanitizeQuizAnswers } from '../utils/sanitizeFinderAnswers.js';
import { markFinderLeadConverted } from '../utils/finderLeads.js';

/** Free published programs can be joined straight away. Paid programs open with M-Pesa joining. */
export function isEnrollable(row: ProgramRow, content: ProgramContent | null): boolean {
  return row.status === 'published' && !!content && Number(content.page?.price ?? 0) === 0;
}

export const enrollProgram = async (req: Request, res: Response) => {
  try {
    const { program: key, quizAnswers } = req.body ?? {};
    const row = await findProgram(key);
    if (!row) return res.status(400).json({ error: 'Unknown program' });
    const content = await getPublishedContent(row.id);
    if (!isEnrollable(row, content)) {
      return res.status(409).json({ error: 'Coming soon' });
    }
    const answers = sanitizeQuizAnswers(quizAnswers);
    const plan = await planJoin({
      userId: req.user!.id,
      programId: row.id,
      gender: req.body?.gender,
      quizAnswers: answers,
    });
    const result = await query(
      `INSERT INTO program_enrollments (user_id, program, amount, quiz_answers, batch_id)
       VALUES ($1, $2, 0, $3, $4)
       ON CONFLICT (user_id, program)
       DO UPDATE SET status = 'active',
                     quiz_answers = COALESCE(EXCLUDED.quiz_answers, program_enrollments.quiz_answers),
                     batch_id = COALESCE(program_enrollments.batch_id, EXCLUDED.batch_id)
       RETURNING program, status, amount, enrolled_at`,
      [req.user!.id, row.id, answers ? JSON.stringify(answers) : null, plan.batch?.id ?? null]
    );
    // The coach's welcome goes out once, when the member first joins. It never throws.
    if (!plan.alreadyEnrolled) await sendWelcomeMessage({ userId: req.user!.id, programId: row.id });
    await markFinderLeadConverted(req.user!.email);
    res.status(201).json({ ...result.rows[0], batch: batchSummary(plan.batch) });
  } catch (error) {
    if (sendJoinError(res, error)) return;
    console.error(error);
    res.status(500).json({ error: 'Failed to join the program' });
  }
};

export const getMyPrograms = async (req: Request, res: Response) => {
  try {
    const result = await query(
      `SELECT e.program, p.slug, p.name, e.status, e.amount, e.enrolled_at
       FROM program_enrollments e
       LEFT JOIN programs p ON p.id = e.program
       WHERE e.user_id = $1
       ORDER BY e.enrolled_at DESC`,
      [req.user!.id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to load your programs' });
  }
};

const MAX_ROUNDS = 100;

interface EnrolledProgram {
  row: ProgramRow;
  content: ProgramContent;
  /** Set only when `allowLocked` is passed and the paid program has not opened yet. */
  lock: ProgramLock | null;
}

/**
 * Sends the error response and returns null unless the program exists, the user has joined it
 * and it has published content. Archived programs stay open to members who already joined.
 * A paid program before the launch day answers 423, unless the caller passes `allowLocked`
 * and handles `lock` itself.
 */
async function enrolledProgram(
  req: Request,
  res: Response,
  options: { allowLocked?: boolean } = {}
): Promise<EnrolledProgram | null> {
  const row = await findProgram(req.params.program);
  if (!row) {
    res.status(400).json({ error: 'Unknown program' });
    return null;
  }
  if (!(await requireEnrollment(req.user!.id, row.id))) {
    res.status(403).json({ error: 'Join this program first' });
    return null;
  }
  const content = await getPublishedContent(row.id);
  if (!content) {
    res.status(404).json({ error: 'This program is not ready yet' });
    return null;
  }
  const lock = paidProgramLock(content.page?.price, nairobiToday());
  if (lock && !options.allowLocked) {
    res.status(423).json(lockedBody(lock));
    return null;
  }
  return { row, content, lock };
}

function lockedMessage(progress: ProgramProgress): string {
  if (progress.batch && progress.openWeek === 0) return `Your batch starts on ${describeDay(progress.batch.startDate)}`;
  if (progress.nextWeekOpensOn) return `This week opens on ${describeDay(progress.nextWeekOpensOn)}`;
  return 'This week opens after your Sunday check-in';
}

function frozenMessage(until: string): string {
  return `Your program is frozen until ${describeDay(until)}. Weeks and check-ins open again after that.`;
}

function findWeek(content: ProgramContent, weekNumber: number): ProgramWeekContent | undefined {
  return content.weeks.find((w) => w.week === weekNumber);
}

/** Feedback left by coaches for the logged-in member in this program. */
export const getCoachingFeedback = async (req: Request, res: Response) => {
  try {
    const found = await enrolledProgram(req, res);
    if (!found) return;
    const result = await query(
      `SELECT f.id, f.body, f.related_review_id, f.created_at, u.name AS coach_name
       FROM coach_feedback f
       JOIN users u ON u.id = f.coach_id
       WHERE f.participant_id = $1 AND f.program_id = $2
       ORDER BY f.created_at DESC`,
      [req.user!.id, found.row.id]
    );
    res.json({
      feedback: result.rows.map((r) => ({
        id: r.id,
        body: r.body,
        relatedReviewId: r.related_review_id ?? null,
        createdAt: r.created_at,
        coachName: r.coach_name,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to load coaching feedback' });
  }
};

export const getProgramPlan = async (req: Request, res: Response) => {
  try {
    const found = await enrolledProgram(req, res, { allowLocked: true });
    if (!found) return;
    const { row, content, lock } = found;
    if (lock) {
      // Nothing about the plan is sent until the program opens.
      return res.json({ program: row.id, slug: row.slug, name: row.name, locked: true, opensOn: lock.opensOn });
    }
    const progress = await loadProgress(req.user!.id, row.id, content.weeks.length);
    res.json({
      program: row.id,
      slug: row.slug,
      name: row.name,
      howYourWeekWorks: content.plan.howYourWeekWorks,
      howWeeksOpen: content.plan.howWeeksOpen,
      graduation: content.plan.graduation,
      checkinQuestions: content.plan.checkinQuestions,
      weeks: content.weeks.map((w) => ({
        week_number: w.week,
        title: w.title,
        summary: w.summary,
        locked: !isWeekOpen(w.week, progress.openWeek),
        checkedIn: progress.checkedInWeeks.includes(w.week),
      })),
      progress,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to load your program' });
  }
};

export const getProgramWeek = async (req: Request, res: Response) => {
  try {
    const found = await enrolledProgram(req, res);
    if (!found) return;
    const { row, content } = found;
    const weekNumber = parsePositiveInt(req.params.week);
    if (!weekNumber) return res.status(400).json({ error: 'Unknown week' });
    const week = findWeek(content, weekNumber);
    if (!week) return res.status(404).json({ error: 'Unknown week' });
    const progress = await loadProgress(req.user!.id, row.id, content.weeks.length);
    if (!isWeekOpen(weekNumber, progress.openWeek)) {
      return res.status(403).json({ error: lockedMessage(progress), locked: true, opensOn: progress.nextWeekOpensOn });
    }
    const doneByDay = new Map(progress.completed.filter((c) => c.week === weekNumber).map((c) => [c.day, c]));
    res.json({
      week: {
        week_number: weekNumber,
        title: week.title,
        summary: week.summary,
        purpose: week.purpose,
        coach_note: week.coachNote,
        voice_note_url: week.voiceNoteUrl,
        tip: week.tip,
      },
      days: [...week.days]
        .sort((a, b) => a.day - b.day)
        .map((d) => {
          const p = doneByDay.get(d.day);
          return {
            day_number: d.day,
            kind: d.kind,
            title: d.title,
            steps: d.steps,
            done: p?.done ?? false,
            rounds_done: p?.rounds_done ?? 0,
          };
        }),
      checkedIn: progress.checkedInWeeks.includes(weekNumber),
      isCurrentWeek: weekNumber === progress.currentWeek && !progress.graduated,
      totalWeeks: progress.totalWeeks,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to load this week' });
  }
};

export const getProgramProgress = async (req: Request, res: Response) => {
  try {
    const found = await enrolledProgram(req, res);
    if (!found) return;
    res.json(await loadProgress(req.user!.id, found.row.id, found.content.weeks.length));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to load your progress' });
  }
};

export const setSessionProgress = async (req: Request, res: Response) => {
  try {
    const found = await enrolledProgram(req, res);
    if (!found) return;
    const { row, content } = found;
    const week = parsePositiveInt(req.params.week);
    const day = parsePositiveInt(req.params.day);
    if (!week || !day || day > 7) return res.status(400).json({ error: 'Unknown day' });

    const { done, roundsDone } = req.body ?? {};
    if (typeof done !== 'boolean') return res.status(400).json({ error: 'Say whether the day is done' });
    let rounds: number | null = null;
    if (roundsDone !== undefined) {
      if (!Number.isInteger(roundsDone) || roundsDone < 0 || roundsDone > MAX_ROUNDS) {
        return res.status(400).json({ error: 'Invalid rounds' });
      }
      rounds = roundsDone;
    }

    const weekContent = findWeek(content, week);
    if (!weekContent || !weekContent.days.some((d) => d.day === day)) {
      return res.status(404).json({ error: 'Unknown day' });
    }
    const progress = await loadProgress(req.user!.id, row.id, content.weeks.length);
    if (!isWeekOpen(week, progress.openWeek)) {
      return res.status(403).json({ error: lockedMessage(progress), locked: true, opensOn: progress.nextWeekOpensOn });
    }
    if (progress.frozenUntil) {
      return res.status(409).json({ error: frozenMessage(progress.frozenUntil), frozenUntil: progress.frozenUntil });
    }

    const result = await query(
      `INSERT INTO program_session_progress (user_id, program, week, day, rounds_done, completed_at)
       VALUES ($1, $2, $3, $4, COALESCE($5::int, 0), CASE WHEN $6::boolean THEN NOW() ELSE NULL END)
       ON CONFLICT (user_id, program, week, day) DO UPDATE SET
         rounds_done = COALESCE($5::int, program_session_progress.rounds_done),
         completed_at = CASE WHEN $6::boolean THEN COALESCE(program_session_progress.completed_at, NOW()) ELSE NULL END,
         updated_at = NOW()
       RETURNING week, day, rounds_done, completed_at IS NOT NULL AS done`,
      [req.user!.id, row.id, week, day, rounds, done]
    );
    if (done) {
      maybePostSessionWins(req.user!.id, row.id, week).catch(() => undefined);
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to save this workout' });
  }
};

export const submitCheckin = async (req: Request, res: Response) => {
  try {
    const found = await enrolledProgram(req, res);
    if (!found) return;
    const { row, content } = found;
    const week = parsePositiveInt(req.params.week);
    if (!week) return res.status(400).json({ error: 'Unknown week' });

    const totalWeeks = content.weeks.length;
    const progress = await loadProgress(req.user!.id, row.id, totalWeeks);
    if (progress.checkedInWeeks.includes(week)) {
      return res.status(409).json({ error: 'You already sent this check-in' });
    }
    if (progress.graduated || week !== progress.currentWeek) {
      return res.status(409).json({ error: 'You can only check in for your current week' });
    }
    if (!isWeekOpen(week, progress.openWeek)) {
      return res.status(409).json({ error: lockedMessage(progress), locked: true, opensOn: progress.nextWeekOpensOn });
    }
    if (progress.frozenUntil) {
      return res.status(409).json({ error: frozenMessage(progress.frozenUntil), frozenUntil: progress.frozenUntil });
    }

    const validation = validateCheckinAnswers(content.plan.checkinQuestions ?? [], req.body?.answers);
    if (!validation.ok) return res.status(400).json({ error: validation.error });

    const inserted = await query(
      `INSERT INTO program_checkins (user_id, program, week, answers)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, program, week) DO NOTHING
       RETURNING week`,
      [req.user!.id, row.id, week, JSON.stringify(validation.answers)]
    );
    if (!inserted.rows[0]) return res.status(409).json({ error: 'You already sent this check-in' });

    const next = await loadProgress(req.user!.id, row.id, totalWeeks);
    notifyCaptainOfCheckin(req.user!.id, row.id, week, validation.answers).catch((error) =>
      console.error('Check-in captain notice failed:', error)
    );
    maybePostCheckinWins(req.user!.id, row.id, week, totalWeeks, next.graduated).catch(() => undefined);
    if (next.graduated) {
      import('../utils/captainPoints.js')
        .then(({ awardProgramFinish }) => awardProgramFinish(req.user!.id, row.id))
        .catch((error) => console.error('Captain program finish points failed:', error))
    }
    res.status(201).json({
      week,
      nextWeek: next.graduated ? null : next.currentWeek,
      graduated: next.graduated,
      progress: next,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to send your check-in' });
  }
};

/** Next Sunday call, coach availability, and upcoming sessions for the member program home. */
export const getProgramSchedule = async (req: Request, res: Response) => {
  try {
    const found = await enrolledProgram(req, res, { allowLocked: true });
    if (!found) return;
    const { row, lock } = found;
    if (lock) {
      return res.json({
        program: row.id,
        slug: row.slug,
        locked: true,
        sunday: null,
        availability: null,
        sessions: [],
      });
    }

    const { getAvailabilityForProgram } = await import('../utils/coachAvailability.js');
    const { listUpcomingSessionsForProgram } = await import('../utils/coachSessions.js');
    const {
      ensureSundayOccurrence,
      getSundaySettings,
      isSundayLinkVisible,
      upcomingSundayDate,
    } = await import('../utils/sundayCheckin.js');

    const settings = await getSundaySettings(row.id);
    const callDate = upcomingSundayDate();
    const occurrence = settings.enabled ? await ensureSundayOccurrence(row.id, callDate) : null;
    const showLink = occurrence ? isSundayLinkVisible(occurrence.callDate) : false;

    const coachRow = await query(
      `SELECT coach_id FROM coach_program_assignments WHERE program_id = $1 LIMIT 1`,
      [row.id]
    );
    const coachId = coachRow.rows[0]?.coach_id as string | undefined;
    const [availability, sessions] = await Promise.all([
      getAvailabilityForProgram(row.id),
      listUpcomingSessionsForProgram(row.id, coachId),
    ]);

    res.json({
      program: row.id,
      slug: row.slug,
      locked: false,
      sunday: occurrence
        ? {
            callDate: occurrence.callDate,
            startsAt: occurrence.startsAt,
            zoomLink: showLink ? occurrence.zoomLink : null,
            linkVisible: showLink,
            agenda: occurrence.agenda,
            enabled: settings.enabled,
          }
        : settings.enabled
          ? {
              callDate,
              startsAt: null,
              zoomLink: null,
              linkVisible: false,
              agenda: settings.agenda,
              enabled: true,
            }
          : null,
      availability: availability
        ? { note: availability.note, timezone: availability.timezone, slots: availability.slots }
        : null,
      sessions: sessions.map((s) => ({
        id: s.id,
        kind: s.kind,
        title: s.title,
        description: s.description,
        startsAt: s.startsAt,
        durationMinutes: s.durationMinutes,
        seatLimit: s.seatLimit,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to load schedule' });
  }
};
