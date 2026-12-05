import { FIND_COPY } from '../quiz'

export interface GrantedBonusDetail {
  number: number
  title: string
  arrives: string
}

/** Map persisted bonus numbers to marketing titles / arrives lines. */
export function detailsForGrantedBonuses(bonusNumbers: number[]): GrantedBonusDetail[] {
  const byNumber = new Map(FIND_COPY.offer.schedule.bonuses.map((b) => [b.number, b]))
  return bonusNumbers
    .map((n) => byNumber.get(n))
    .filter((b): b is NonNullable<typeof b> => Boolean(b))
    .map((b) => ({ number: b.number, title: b.title, arrives: b.arrives }))
}
