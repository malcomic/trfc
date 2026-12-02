import { describe, it, expect, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({ query: vi.fn(), getClient: vi.fn() }))

import { isSiteImageSlot, parseSiteImageInput } from '../../controllers/siteImagesController.js'

const IMAGE_URL = 'https://res.cloudinary.com/demo/image/upload/v1/trfc_site/coach.jpg'

describe('parseSiteImageInput', () => {
  it('keeps an https image and trims the alt text', () => {
    expect(parseSiteImageInput({ image_url: ` ${IMAGE_URL} `, alt_text: '  Coach Maurice  ' })).toEqual({
      imageUrl: IMAGE_URL,
      altText: 'Coach Maurice',
    })
  })

  it('stores empty alt text as null', () => {
    expect(parseSiteImageInput({ image_url: IMAGE_URL, alt_text: '   ' })).toEqual({ imageUrl: IMAGE_URL, altText: null })
    expect(parseSiteImageInput({ image_url: IMAGE_URL })).toEqual({ imageUrl: IMAGE_URL, altText: null })
  })

  it('rejects non-https URLs, non-text alt text and alt text that is too long', () => {
    expect(parseSiteImageInput({ image_url: 'http://example.com/a.jpg' })).toMatch(/https/)
    expect(parseSiteImageInput({ image_url: 'javascript:alert(1)' })).toMatch(/https/)
    expect(parseSiteImageInput({})).toMatch(/https/)
    expect(parseSiteImageInput({ image_url: IMAGE_URL, alt_text: 42 })).toMatch(/text/)
    expect(parseSiteImageInput({ image_url: IMAGE_URL, alt_text: 'a'.repeat(256) })).toMatch(/255/)
  })
})

describe('isSiteImageSlot', () => {
  it('only allows the known slots', () => {
    expect(isSiteImageSlot('coach')).toBe(true)
    expect(isSiteImageSlot('program_hiking')).toBe(true)
    expect(isSiteImageSlot('find_results_cover')).toBe(true)
    expect(isSiteImageSlot('finder_body_women_1')).toBe(true)
    expect(isSiteImageSlot('finder_body_men_5')).toBe(true)
    expect(isSiteImageSlot('find_client_1')).toBe(true)
    expect(isSiteImageSlot('find_client_3')).toBe(true)
    expect(isSiteImageSlot('home_hero')).toBe(false)
    expect(isSiteImageSlot(undefined)).toBe(false)
  })
})

describe('finder story slots', () => {
  it('recognises the story and plan slideshow slots only', () => {
    expect(isSiteImageSlot('finder_story_1_women_photo_1')).toBe(true)
    expect(isSiteImageSlot('finder_story_2_men_photo_2')).toBe(true)
    expect(isSiteImageSlot('finder_result_women_today')).toBe(true)
    expect(isSiteImageSlot('finder_result_men_goal')).toBe(true)
    expect(isSiteImageSlot('finder_story_3_men_photo_1')).toBe(false)
    expect(isSiteImageSlot('finder_result_men_finish')).toBe(false)
  })

  it('trims badge, caption and quote and stores blanks as null', () => {
    expect(
      parseSiteImageInput(
        { image_url: IMAGE_URL, badge: '  140 to 99 kg ', caption: ' David, TRFC member ', quote: ' Great plan. ' },
        'finder_story_1_men_photo_2'
      )
    ).toEqual({
      imageUrl: IMAGE_URL,
      altText: null,
      badge: '140 to 99 kg',
      caption: 'David, TRFC member',
      storyQuote: 'Great plan.',
    })
    expect(parseSiteImageInput({ image_url: IMAGE_URL, badge: '   ' }, 'finder_result_women_today')).toEqual({
      imageUrl: IMAGE_URL,
      altText: null,
      badge: null,
      caption: null,
      storyQuote: null,
    })
  })

  it('rejects text that is too long or not text', () => {
    expect(parseSiteImageInput({ image_url: IMAGE_URL, badge: 'a'.repeat(61) }, 'finder_result_men_goal')).toMatch(/60/)
    expect(parseSiteImageInput({ image_url: IMAGE_URL, caption: 'a'.repeat(161) }, 'finder_result_men_goal')).toMatch(/160/)
    expect(
      parseSiteImageInput({ image_url: IMAGE_URL, quote: 'a'.repeat(401) }, 'finder_story_2_women_photo_2')
    ).toMatch(/400/)
    expect(parseSiteImageInput({ image_url: IMAGE_URL, badge: 5 }, 'finder_result_men_goal')).toMatch(/text/)
  })

  it('ignores story text on other slots', () => {
    expect(parseSiteImageInput({ image_url: IMAGE_URL, badge: 'x', caption: 'y' }, 'coach')).toEqual({
      imageUrl: IMAGE_URL,
      altText: null,
    })
  })
})

describe('parseSiteImageInput client stories', () => {
  it('requires category, quote, name and result for find_client slots', () => {
    expect(parseSiteImageInput({ image_url: IMAGE_URL }, 'find_client_1')).toMatch(/Category/)
    expect(
      parseSiteImageInput(
        {
          image_url: IMAGE_URL,
          category: 'Fat loss',
          quote: 'I finally stuck with a plan.',
          client_name: 'Amina',
          result: 'Lost 8 kg in 12 weeks',
        },
        'find_client_1'
      )
    ).toEqual({
      imageUrl: IMAGE_URL,
      altText: 'Amina, Lost 8 kg in 12 weeks',
      category: 'Fat loss',
      quote: 'I finally stuck with a plan.',
      clientName: 'Amina',
      result: 'Lost 8 kg in 12 weeks',
    })
  })
})
