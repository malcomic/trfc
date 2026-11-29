import type { FinderAnswers } from './types'

export const DEFAULT_COHORT_START = '2027-01-11'
export const PACE_MIN_KG = 0.34
export const PACE_MAX_KG = 0.64

export interface GoalWindow {
  goalLabel: string
  earliestMonth: string
  latestMonthYear: string
  weeksMin: number
  weeksMax: number
  startDate: Date
  startKg?: number
  halfwayKg?: number
  goalKg?: number
  footnote: string
  headline: string
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function addWeeks(date: Date, weeks: number): Date {
  const d = new Date(date.getTime())
  d.setDate(d.getDate() + weeks * 7)
  return d
}

function formatLongDate(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

function monthName(date: Date): string {
  return MONTHS[date.getMonth()]!
}

function monthYear(date: Date): string {
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

/** Parse startsLabel like "Monday 11 January 2027" or "11 January 2027". */
export function parseStartsLabel(label?: string | null): Date | null {
  if (!label?.trim()) return null
  const m = label.match(/(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/i)
  if (!m) return null
  const day = Number(m[1])
  const month = MONTHS.findIndex((name) => name.toLowerCase() === m[2]!.toLowerCase())
  const year = Number(m[3])
  if (month < 0 || !day || !year) return null
  return new Date(year, month, day)
}

function resolveStartDate(startsOn?: string | null, startsLabel?: string | null): Date {
  if (startsOn) {
    const [y, m, d] = startsOn.split('-').map(Number)
    if (y && m && d) return new Date(y, m - 1, d)
  }
  const fromLabel = parseStartsLabel(startsLabel)
  if (fromLabel) return fromLabel
  const [y, m, d] = DEFAULT_COHORT_START.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}

function muscleAddKg(value?: FinderAnswers['muscleAddKg']): number {
  if (!value || value === 'unsure') return 4
  if (value === '8_plus') return 8
  return Number(value) || 4
}

function nonFatGoalLabel(answers: FinderAnswers): string {
  if (answers.goal === 'build_muscle' || answers.goal === 'get_stronger') {
    const add = muscleAddKg(answers.muscleAddKg)
    if (typeof answers.weightKg === 'number') return `${Math.round(answers.weightKg + add)} kg`
    return 'your strength goal'
  }
  if (answers.goal === 'start_running') return 'your first run goal'
  if (answers.goal === 'longer_race') {
    const map: Record<string, string> = {
      '10k': 'your first 10K',
      '15k': 'your first 15K',
      '21k': 'your first 21K',
      '42k': 'your first 42K',
    }
    return (answers.raceDistance && map[answers.raceDistance]) || 'your race'
  }
  if (answers.goal === 'hike') return 'your hike'
  return 'your goal'
}

export function computeGoalWindow(
  answers: FinderAnswers,
  program?: { weekCount?: number; page?: { startsLabel?: string; startsOn?: string | null } } | null
): GoalWindow {
  const startDate = resolveStartDate(program?.page?.startsOn, program?.page?.startsLabel)
  const isFatLoss =
    answers.goal === 'lose_fat' &&
    typeof answers.weightKg === 'number' &&
    typeof answers.goalWeightKg === 'number'

  if (isFatLoss) {
    const startKg = answers.weightKg!
    const goalKg = answers.goalWeightKg!
    const deltaKg = Math.abs(startKg - goalKg)
    const weeksMin = Math.max(1, Math.ceil(deltaKg / PACE_MAX_KG))
    const weeksMax = Math.max(weeksMin, Math.ceil(deltaKg / PACE_MIN_KG))
    const earliest = addWeeks(startDate, weeksMin)
    const latest = addWeeks(startDate, weeksMax)
    const goalLabel = `${Math.round(goalKg)} kg`
    const earliestMonth = monthName(earliest)
    const latestMonthYear = monthYear(latest)
    const footnote = `${weeksMin} to ${weeksMax} weeks from your start on ${formatLongDate(startDate)}, at ${PACE_MIN_KG} to ${PACE_MAX_KG} kg a week. Your dates come from your weight, your goal and a pace that is safe for you.`
    return {
      goalLabel,
      earliestMonth,
      latestMonthYear,
      weeksMin,
      weeksMax,
      startDate,
      startKg,
      halfwayKg: Math.round(((startKg + goalKg) / 2) * 10) / 10,
      goalKg,
      footnote,
      headline: `You can reach ${goalLabel} between ${earliestMonth} and ${latestMonthYear}!`,
    }
  }

  let weeks = Math.max(1, program?.weekCount ?? 12)
  if (answers.runDays === '2') weeks += 2
  const weeksMin = weeks
  const weeksMax = weeks
  const earliest = addWeeks(startDate, weeksMin)
  const latest = addWeeks(startDate, weeksMax)
  const goalLabel = nonFatGoalLabel(answers)
  const earliestMonth = monthName(earliest)
  const latestMonthYear = monthYear(latest)
  const footnote = `${weeksMin} weeks from your start on ${formatLongDate(startDate)}. Your dates come from your program length and training days.`
  return {
    goalLabel,
    earliestMonth,
    latestMonthYear,
    weeksMin,
    weeksMax,
    startDate,
    footnote,
    headline: `You can reach ${goalLabel} between ${earliestMonth} and ${latestMonthYear}!`,
  }
}
