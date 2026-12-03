export interface FinderLine {
  label: string
  value: string
}

const GOALS: Record<string, string> = {
  lose_fat: 'Lose fat',
  build_muscle: 'Build muscle',
  get_stronger: 'Get stronger',
  start_running: 'Start running',
  longer_race: 'Run a longer race',
  hike: 'Hike',
}
const SEX: Record<string, string> = { women: 'Women', men: 'Men' }
const AGE: Record<string, string> = {
  '18_29': '18 to 29',
  '30_39': '30 to 39',
  '40_49': '40 to 49',
  '50_59': '50 to 59',
  '60_plus': '60 and over',
}
const RUN_DISTANCE: Record<string, string> = {
  under_1: 'Runs under 1 km',
  '1_to_5': 'Runs 1 to 5 km',
  about_5k: 'Runs about 5 km',
  about_10k: 'Runs about 10 km',
  '21_plus': 'Runs 21 km or more',
}
const HIKE_LEVEL: Record<string, string> = {
  never: 'Has never hiked',
  '1h': 'Hikes up to 1 hour',
  '2_3h': 'Hikes 2 to 3 hours',
  '4_6h': 'Hikes 4 to 6 hours',
  '6h_plus': 'Hikes over 6 hours',
}
const TRAIN_WHERE: Record<string, string> = { home: 'At home', gym: 'At the gym', outside: 'Outside', mix: 'A mix' }

const MAX_LENGTH = 80

function pretty(value: string): string {
  const text = value.replace(/_/g, ' ').trim()
  return (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, MAX_LENGTH)
}

function pick(map: Record<string, string>, value: unknown): string | null {
  if (typeof value === 'number') return `${value}`
  if (typeof value !== 'string' || !value.trim()) return null
  return map[value] ?? pretty(value)
}

/**
 * What the member told the program finder, in plain words, for the coach. Only goal, sex, age band,
 * level, days and where they train are shown. Body details and health answers are left out on purpose.
 */
export function describeFinder(quiz: unknown): FinderLine[] {
  if (!quiz || typeof quiz !== 'object' || Array.isArray(quiz)) return []
  const source = quiz as Record<string, unknown>
  const answers =
    source.answers && typeof source.answers === 'object' && !Array.isArray(source.answers)
      ? (source.answers as Record<string, unknown>)
      : source

  const level =
    pick({ beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }, answers.gymExperience) ??
    pick(RUN_DISTANCE, answers.runDistance) ??
    pick(HIKE_LEVEL, answers.hikeLevel) ??
    pick({}, answers.experience)

  const days = pick({}, answers.runDays) ?? pick({}, answers.trainDays) ?? pick({}, answers.days)

  const lines: [string, string | null][] = [
    ['Goal', pick(GOALS, answers.goal)],
    ['Group', pick(SEX, answers.sex)],
    ['Age', pick(AGE, answers.age)],
    ['Level', level],
    ['Days a week', days],
    ['Trains', pick(TRAIN_WHERE, answers.trainWhere)],
  ]
  return lines.filter((l): l is [string, string] => l[1] !== null).map(([label, value]) => ({ label, value }))
}
