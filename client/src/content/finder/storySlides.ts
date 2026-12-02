import {
  resultSlots,
  storyPhotoSlots,
  type FinderStoryScreen,
  type FinderStorySex,
  type SiteImage,
  type SiteImageSlot,
} from '../../api/siteImages'
import type { TestimonialInterstitial } from './interstitials'

type ImageMap = Partial<Record<SiteImageSlot, SiteImage>>

export interface ResultSlide {
  src: string
  badge: string
  caption: string
  alt: string
}

interface StoryDefault {
  photos: { src: string; badge: string }[]
  caption: string
  quote: string
}

const SUBTITLE = 'Real members, real results'

/** Built-in content, used until an admin uploads a complete set for that sex. */
const STORY_DEFAULTS: Record<FinderStoryScreen, Record<FinderStorySex, StoryDefault>> = {
  1: {
    women: {
      photos: [
        { src: '/home/results/b3.jpg', badge: '69 to 62 kg' },
        { src: '/home/results/b5.jpg', badge: 'Size 40 to 34' },
      ],
      caption: 'Amina, TRFC member, Fat Loss for Women',
      quote:
        'I finally had dates I believed. Seeing other members who started where I was made the plan feel possible.',
    },
    men: {
      photos: [
        { src: '/home/results/b2.jpg', badge: '140 to 99 kg' },
        { src: '/home/results/b4.jpg', badge: '116 to 87.4 kg' },
      ],
      caption: 'David, TRFC member, Fat Loss for Men',
      quote:
        'I finally had dates I believed. Seeing other members who started where I was made the plan feel possible.',
    },
  },
  2: {
    women: {
      photos: [
        { src: '/home/results/b1.jpg', badge: 'Same jacket, 10 months' },
        { src: '/home/results/b7.jpg', badge: 'Race day' },
      ],
      caption: "TRFC members, Women's Fitness",
      quote:
        'I stopped guessing and just followed the plan. The weekly check-ins kept me honest when life got busy.',
    },
    men: {
      photos: [
        { src: '/home/results/b6.jpg', badge: '87 to 80.1 kg in 5 weeks' },
        { src: '/home/results/b8.jpg', badge: 'Physique champion, 7 weeks' },
      ],
      caption: 'James, TRFC member, Build Muscle',
      quote:
        'I stopped guessing and just followed the plan. The weekly check-ins kept me honest when life got busy.',
    },
  },
}

const RESULT_DEFAULTS: Record<FinderStorySex, ResultSlide[]> = {
  women: [
    {
      src: '/home/results/b3.jpg',
      badge: '69 to 62 kg',
      caption: 'A real member, 69 kg to 62 kg in 8 weeks.',
      alt: '69 to 62 kg',
    },
    {
      src: '/home/results/b5.jpg',
      badge: 'Size 40 to 34',
      caption: 'A real member, size 40 to size 34.',
      alt: 'Size 40 to 34',
    },
    {
      src: '/home/results/b1.jpg',
      badge: 'Same jacket, 10 months',
      caption: 'A real member, same jacket, January to November.',
      alt: 'Same jacket, 10 months',
    },
  ],
  men: [
    {
      src: '/home/results/b2.jpg',
      badge: '140 to 99 kg',
      caption: 'A real member, 140 kg to 99 kg.',
      alt: '140 to 99 kg',
    },
    {
      src: '/home/results/b4.jpg',
      badge: '116 to 87.4 kg',
      caption: 'A real member, 116 kg to 87.4 kg.',
      alt: '116 to 87.4 kg',
    },
    {
      src: '/home/results/b6.jpg',
      badge: 'Week 1 to week 5',
      caption: 'A real member, 87 kg to 80.1 kg in 5 weeks.',
      alt: 'Week 1 to week 5',
    },
  ],
}

const STAGE_LABELS = ['Today', 'Halfway', 'Goal'] as const

const text = (value?: string | null) => value?.trim() || ''

/** Testimonial screen content: the admin's pair for this sex if both photos exist, else built-ins. */
export function resolveTestimonial(
  screen: FinderStoryScreen,
  sex: FinderStorySex,
  images: ImageMap
): TestimonialInterstitial {
  const fallback = STORY_DEFAULTS[screen][sex]
  const [first, second] = storyPhotoSlots(screen, sex).map((slot) => images[slot])
  const complete = Boolean(first?.image_url && second?.image_url)

  if (!complete || !first || !second) {
    return {
      subtitle: SUBTITLE,
      photos: fallback.photos.map((p) => ({ src: p.src, badge: p.badge, alt: p.badge })),
      caption: fallback.caption,
      quote: fallback.quote,
      cta: 'Continue',
    }
  }

  // The shared caption and quote are stored on the second photo.
  return {
    subtitle: SUBTITLE,
    photos: [first, second].map((img) => ({
      src: img.image_url,
      badge: text(img.badge),
      alt: text(img.alt_text) || text(img.badge) || 'TRFC member result',
    })),
    caption: text(second.caption) || fallback.caption,
    quote: text(second.quote) || fallback.quote,
    cta: 'Continue',
  }
}

/** Plan slideshow slides: the admin's three photos for this sex if all exist, else built-ins. */
export function resolveResultSlides(sex: FinderStorySex, images: ImageMap): ResultSlide[] {
  const uploaded = resultSlots(sex).map((slot) => images[slot])
  if (!uploaded.every((img) => Boolean(img?.image_url))) return RESULT_DEFAULTS[sex]

  return uploaded.map((img, i) => ({
    src: img!.image_url,
    badge: text(img!.badge) || STAGE_LABELS[i]!,
    caption: text(img!.caption),
    alt: text(img!.alt_text) || text(img!.badge) || STAGE_LABELS[i]!,
  }))
}
