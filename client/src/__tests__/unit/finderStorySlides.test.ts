import { describe, it, expect } from 'vitest'
import {
  resultSlots,
  storyPhotoSlots,
  type SiteImage,
  type SiteImageSlot,
} from '../../api/siteImages'
import { resolveResultSlides, resolveTestimonial } from '../../content/finder/storySlides'
import { getTestimonialInterstitial } from '../../content/finder/interstitials'

type ImageMap = Partial<Record<SiteImageSlot, SiteImage>>

const img = (slot: SiteImageSlot, extra: Partial<SiteImage> = {}): SiteImage => ({
  slot,
  image_url: `https://cdn.test/${slot}.jpg`,
  alt_text: null,
  updated_at: '2026-12-02T00:00:00Z',
  ...extra,
})

describe('resolveTestimonial', () => {
  it('uses built-in content per sex when nothing is uploaded', () => {
    const women = resolveTestimonial(1, 'women', {})
    const men = resolveTestimonial(1, 'men', {})
    expect(women.caption).toMatch(/Amina/)
    expect(men.caption).toMatch(/David/)
    expect(women.photos[0]!.src).not.toBe(men.photos[0]!.src)
    expect(resolveTestimonial(2, 'men', {}).photos.map((p) => p.src)).not.toEqual(men.photos.map((p) => p.src))
  })

  it('uses the uploaded pair, with caption and quote from the second photo', () => {
    const [a, b] = storyPhotoSlots(1, 'men')
    const images: ImageMap = {
      [a]: img(a, { badge: 'Start' }),
      [b]: img(b, { badge: 'Now', caption: 'Peter, TRFC member', quote: 'It worked.' }),
    }
    const result = resolveTestimonial(1, 'men', images)
    expect(result.photos.map((p) => p.src)).toEqual([images[a]!.image_url, images[b]!.image_url])
    expect(result.photos.map((p) => p.badge)).toEqual(['Start', 'Now'])
    expect(result.caption).toBe('Peter, TRFC member')
    expect(result.quote).toBe('It worked.')
  })

  it('falls back to built-in photos when only one of the pair is uploaded', () => {
    const [a] = storyPhotoSlots(1, 'women')
    const result = resolveTestimonial(1, 'women', { [a]: img(a) })
    expect(result.photos[0]!.src).toBe('/home/results/b3.jpg')
  })

  it('keeps the built-in caption and quote when the admin leaves them blank', () => {
    const [a, b] = storyPhotoSlots(2, 'women')
    const result = resolveTestimonial(2, 'women', { [a]: img(a), [b]: img(b, { caption: '  ', quote: null }) })
    expect(result.caption).toBe(resolveTestimonial(2, 'women', {}).caption)
    expect(result.quote).toBe(resolveTestimonial(2, 'women', {}).quote)
    expect(result.photos.map((p) => p.badge)).toEqual(['', ''])
  })

  it('does not mix the women and men uploads', () => {
    const [a, b] = storyPhotoSlots(1, 'women')
    const images: ImageMap = { [a]: img(a), [b]: img(b) }
    expect(resolveTestimonial(1, 'men', images).photos[0]!.src).toBe('/home/results/b2.jpg')
    expect(resolveTestimonial(2, 'women', images).photos[0]!.src).toBe('/home/results/b1.jpg')
  })

  it('picks the screen and sex from the step and answers', () => {
    expect(getTestimonialInterstitial('Testimonial', { sex: 'men' }).caption).toMatch(/David/)
    expect(getTestimonialInterstitial('Testimonial2', { sex: 'men' }).caption).toMatch(/James/)
    expect(getTestimonialInterstitial('Testimonial', { sex: 'women' }).caption).toMatch(/Amina/)
  })
})

describe('resolveResultSlides', () => {
  it('uses the built-in three slides when the set is incomplete', () => {
    const [today, halfway] = resultSlots('men')
    expect(resolveResultSlides('men', {})).toHaveLength(3)
    const partial = resolveResultSlides('men', { [today]: img(today), [halfway]: img(halfway) })
    expect(partial[0]!.src).toBe('/home/results/b2.jpg')
  })

  it('uses all three uploads in order with stage labels as fallback badges', () => {
    const [today, halfway, goal] = resultSlots('women')
    const slides = resolveResultSlides('women', {
      [today]: img(today, { badge: '80 kg', caption: 'Start.' }),
      [halfway]: img(halfway),
      [goal]: img(goal, { badge: '70 kg', caption: 'Done.', alt_text: 'Goal photo' }),
    })
    expect(slides.map((s) => s.src)).toEqual([today, halfway, goal].map((s) => `https://cdn.test/${s}.jpg`))
    expect(slides.map((s) => s.badge)).toEqual(['80 kg', 'Halfway', '70 kg'])
    expect(slides.map((s) => s.caption)).toEqual(['Start.', '', 'Done.'])
    expect(slides[2]!.alt).toBe('Goal photo')
  })
})
