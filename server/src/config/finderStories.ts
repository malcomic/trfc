/** Program Finder "Real members, real results" screens and the plan slideshow photos. */
export const FINDER_STORY_SEXES = ['women', 'men'] as const
export type FinderStorySex = (typeof FINDER_STORY_SEXES)[number]

/** Screen 1 comes before the goal questions, screen 2 after. */
export const FINDER_STORY_SCREENS = [1, 2] as const
export const FINDER_STORY_PHOTOS = [1, 2] as const

export const FINDER_RESULT_STAGES = ['today', 'halfway', 'goal'] as const

export type FinderStorySlot =
  | `finder_story_${(typeof FINDER_STORY_SCREENS)[number]}_${FinderStorySex}_photo_${(typeof FINDER_STORY_PHOTOS)[number]}`
  | `finder_result_${FinderStorySex}_${(typeof FINDER_RESULT_STAGES)[number]}`

export const FINDER_STORY_SLOTS: FinderStorySlot[] = [
  ...FINDER_STORY_SCREENS.flatMap((screen) =>
    FINDER_STORY_SEXES.flatMap((sex) =>
      FINDER_STORY_PHOTOS.map((photo) => `finder_story_${screen}_${sex}_photo_${photo}` as FinderStorySlot)
    )
  ),
  ...FINDER_STORY_SEXES.flatMap((sex) =>
    FINDER_RESULT_STAGES.map((stage) => `finder_result_${sex}_${stage}` as FinderStorySlot)
  ),
]

export function isFinderStorySlot(value: unknown): value is FinderStorySlot {
  return typeof value === 'string' && (FINDER_STORY_SLOTS as readonly string[]).includes(value)
}
