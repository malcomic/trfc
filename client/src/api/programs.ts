import api from './index';
import type { FinderAnswers } from '../content/finder/types';
import type { ProgramId } from '../content/programs';
import type { DaysAnswer, ExperienceAnswer, GoalAnswer } from '../content/quiz';
import { PHOTO_ANGLES, type EntryCheckpoint, type MemberProgressState, type PhotoAngle, type ProgressEntry } from './memberProgress';

export interface ProgramEnrollment {
  program: ProgramId;
  status: string;
  amount: number;
  enrolled_at: string;
  batch?: { id: string; name: string; startDate: string; graduationDate: string | null } | null;
}

export interface EnrollQuizAnswers {
  goal: GoalAnswer;
  experience: ExperienceAnswer;
  days: DaysAnswer;
}

export type EnrollQuizPayload =
  | EnrollQuizAnswers
  | { version: number; answers: FinderAnswers | Record<string, unknown>; derived?: unknown }

export const enrollProgram = async (
  program: ProgramId,
  quizAnswers?: EnrollQuizPayload | null,
  gender?: 'woman' | 'man'
): Promise<ProgramEnrollment> => {
  const response = await api.post('/programs/enroll', { program, quizAnswers: quizAnswers ?? undefined, gender });
  return response.data;
};

export const getMyPrograms = async (): Promise<ProgramEnrollment[]> => {
  const response = await api.get('/programs/mine');
  return Array.isArray(response.data) ? response.data : [];
};

export type DayKind = 'run' | 'strength' | 'rest' | 'community';

export interface DaySteps {
  warmUp: string[];
  mainSet?: { label: string; rounds: number; work: string; rest?: string };
  coolDown: string[];
  durationMinutes?: number;
}

export interface CheckinQuestion {
  id: string;
  label: string;
  type: 'choice' | 'scale' | 'text';
  options?: string[];
  required: boolean;
}

export interface CompletedDay {
  week: number;
  day: number;
  rounds_done: number;
  done: boolean;
}

export interface ProgramProgress {
  currentWeek: number;
  totalWeeks: number;
  completed: CompletedDay[];
  checkedInWeeks: number[];
  graduated: boolean;
  /** Highest week the member can use. Behind currentWeek while a batch week has not opened. */
  openWeek?: number;
  batch?: { id: string; name: string; startDate: string; graduationDate: string | null } | null;
  /** Set when the member is waiting on a date, not on a check-in. */
  nextWeekOpensOn?: string | null;
  freeze?: { startsOn: string; endsOn: string } | null;
  /** Set only while the freeze is running. */
  frozenUntil?: string | null;
}

export interface PlanWeekSummary {
  week_number: number;
  title: string;
  summary: string;
  locked: boolean;
  checkedIn: boolean;
}

export interface ProgramPlan {
  program: ProgramId;
  slug: string;
  name: string;
  howYourWeekWorks: string[];
  howWeeksOpen: string[];
  graduation: { heading?: string; body?: string };
  checkinQuestions: CheckinQuestion[];
  weeks: PlanWeekSummary[];
  progress: ProgramProgress;
  locked?: false;
}

/** A paid program before its launch day: only the name and the opening date are sent. */
export interface LockedProgramPlan {
  program: ProgramId;
  slug: string;
  name: string;
  locked: true;
  opensOn: string;
}

export function isLockedPlan(plan: ProgramPlan | LockedProgramPlan): plan is LockedProgramPlan {
  return plan.locked === true;
}

export interface ProgramDay {
  day_number: number;
  kind: DayKind;
  title: string;
  steps: DaySteps;
  done: boolean;
  rounds_done: number;
}

export interface ProgramWeekDetail {
  week: {
    week_number: number;
    title: string;
    summary: string;
    purpose: string;
    coach_note: string;
    voice_note_url: string | null;
    tip: string;
  };
  days: ProgramDay[];
  checkedIn: boolean;
  isCurrentWeek: boolean;
  totalWeeks: number;
}

export interface SessionResult {
  week: number;
  day: number;
  rounds_done: number;
  done: boolean;
}

export interface CheckinResult {
  week: number;
  nextWeek: number | null;
  graduated: boolean;
  progress: ProgramProgress;
}

export const getProgramPlan = async (program: ProgramId): Promise<ProgramPlan | LockedProgramPlan> => {
  const response = await api.get(`/programs/${encodeURIComponent(program)}/plan`);
  return response.data;
};

export interface MemberProgramSchedule {
  program: string
  slug: string
  locked: boolean
  sunday: {
    callDate: string
    startsAt: string | null
    zoomLink: string | null
    linkVisible: boolean
    agenda: Record<string, string>
    enabled: boolean
  } | null
  availability: {
    note: string
    timezone: string
    slots: Array<{ weekday: number; startMinute: number; endMinute: number }>
  } | null
  sessions: Array<{
    id: string
    kind: string
    title: string
    description: string
    startsAt: string
    durationMinutes: number
    seatLimit: number | null
  }>
}

export const getProgramSchedule = async (program: ProgramId): Promise<MemberProgramSchedule> => {
  const response = await api.get(`/programs/${encodeURIComponent(program)}/schedule`);
  return response.data;
};

export const getProgramWeek = async (program: ProgramId, week: number): Promise<ProgramWeekDetail> => {
  const response = await api.get(`/programs/${program}/weeks/${week}`);
  return response.data;
};

export const getProgramProgress = async (program: ProgramId): Promise<ProgramProgress> => {
  const response = await api.get(`/programs/${program}/progress`);
  return response.data;
};

export const setSessionDone = async (
  program: ProgramId,
  week: number,
  day: number,
  body: { done: boolean; roundsDone?: number }
): Promise<SessionResult> => {
  const response = await api.put(`/programs/${program}/sessions/${week}/${day}`, body);
  return response.data;
};

export const sendCheckin = async (
  program: ProgramId,
  week: number,
  answers: Record<string, string>
): Promise<CheckinResult> => {
  const response = await api.post(`/programs/${program}/checkins/${week}`, { answers });
  return response.data;
};

export interface CoachingFeedbackItem {
  id: string
  body: string
  relatedReviewId: string | null
  createdAt: string
  coachName: string
}

export const getCoachingFeedback = async (program: ProgramId): Promise<CoachingFeedbackItem[]> => {
  const response = await api.get<{ feedback: CoachingFeedbackItem[] }>(`/programs/${program}/coaching-feedback`)
  return response.data.feedback
}

export interface ProgramCoachMessage {
  id: string
  senderId: string
  body: string
  createdAt: string
  readAt: string | null
  /** Automatic messages: the coach's welcome, and the notice that a pain flag was raised. */
  kind?: 'message' | 'welcome' | 'pain_flag'
  mine: boolean
}

export interface ProgramMessagesResponse {
  conversation: {
    id: string
    programId: string
    participantId: string
    lastMessageAt: string
  } | null
  messages: ProgramCoachMessage[]
  coach: { userId: string; name: string } | null
  unreadCount?: number
}

export const getProgramMessages = async (program: ProgramId): Promise<ProgramMessagesResponse> => {
  const response = await api.get<ProgramMessagesResponse>(`/programs/${program}/messages`)
  return response.data
}

export const postProgramMessage = async (
  program: ProgramId,
  body: string
): Promise<{ message: ProgramCoachMessage; coach: { userId: string; name: string } }> => {
  const response = await api.post<{ message: ProgramCoachMessage; coach: { userId: string; name: string } }>(
    `/programs/${program}/messages`,
    { body }
  )
  return response.data
}

export const getProgramMessagesUnreadCount = async (program: ProgramId): Promise<number> => {
  const response = await api.get<{ count: number }>(`/programs/${program}/messages/unread-count`)
  return response.data.count
}

export interface FreezeStatus {
  canFreeze: boolean;
  reason: string | null;
  message: string | null;
  freeze: { startsOn: string; endsOn: string } | null;
  frozenNow: boolean;
}

export const getProgramFreeze = async (program: ProgramId): Promise<FreezeStatus> => {
  const response = await api.get(`/programs/${program}/freeze`);
  return response.data;
};

export const startProgramFreeze = async (program: ProgramId): Promise<FreezeStatus> => {
  const response = await api.post(`/programs/${program}/freeze`);
  return response.data;
};

// ---------- Weigh-ins and progress photos ----------

export const getBodyProgress = async (program: ProgramId): Promise<MemberProgressState> => {
  const response = await api.get<MemberProgressState>(`/programs/${program}/body-progress`);
  return response.data;
};

export const grantProgressConsent = async (program: ProgramId): Promise<void> => {
  await api.post(`/programs/${program}/body-progress/consent`);
};

/** Stopping removes every photo straight away. */
export const withdrawProgressConsent = async (program: ProgramId): Promise<{ photosDeleted: number }> => {
  const response = await api.delete<{ photosDeleted: number }>(`/programs/${program}/body-progress/consent`);
  return response.data;
};

export const saveBodyProgress = async (
  program: ProgramId,
  input: { checkpoint: EntryCheckpoint; weightKg: string; photos: Partial<Record<PhotoAngle, File>> }
): Promise<ProgressEntry> => {
  const form = new FormData();
  form.append('checkpoint', input.checkpoint);
  if (input.weightKg.trim()) form.append('weightKg', input.weightKg.trim());
  for (const angle of PHOTO_ANGLES) {
    const file = input.photos[angle];
    if (file) form.append(angle, file);
  }
  const response = await api.post<{ entry: ProgressEntry }>(`/programs/${program}/body-progress`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data.entry;
};

export const deleteBodyProgressEntry = async (program: ProgramId, entryId: string): Promise<void> => {
  await api.delete(`/programs/${program}/body-progress/${entryId}`);
};

export const deleteBodyProgressPhoto = async (program: ProgramId, photoId: string): Promise<void> => {
  await api.delete(`/programs/${program}/body-progress/photos/${photoId}`);
};

/** A short-lived link to one of the member's own photos. */
export const getBodyProgressPhotoUrl = async (program: ProgramId, photoId: string): Promise<string> => {
  const response = await api.get<{ url: string }>(`/programs/${program}/body-progress/photos/${photoId}/url`);
  return response.data.url;
};
