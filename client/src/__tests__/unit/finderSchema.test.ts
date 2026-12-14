import { describe, expect, it } from 'vitest'
import { isFinderStepDisabled, nextStep, phaseProgress } from '../../content/finder/schema'
import type { FinderAnswers } from '../../content/finder/types'

describe('phaseProgress', () => {
  it('starts low and increases through Getting Started', () => {
    expect(phaseProgress('Main')).toBe(0)
    expect(phaseProgress('Progress')).toBeGreaterThan(0)
    expect(phaseProgress('Progress')).toBeLessThan(phaseProgress('NameMsg'))
    expect(phaseProgress('NameMsg')).toBeCloseTo(1 / 3, 5)
  })

  it('advances through Your Goal then lean Your Plan', () => {
    expect(phaseProgress('Photo')).toBeGreaterThan(1 / 3)
    expect(phaseProgress('Chart')).toBeCloseTo(2 / 3, 5)
    expect(phaseProgress('L7')).toBeGreaterThan(2 / 3)
    expect(phaseProgress('Building')).toBeGreaterThan(phaseProgress('L7'))
    expect(phaseProgress('Building')).toBeLessThan(1)
  })

  it('completes at Result and stays complete for checkout', () => {
    expect(phaseProgress('Result')).toBe(1)
    expect(phaseProgress('Offer')).toBe(1)
    expect(phaseProgress('Checkout')).toBe(1)
  })
})

describe('finder nextStep lean path', () => {
  it('routes running goals through Race then R1', () => {
    const answers: FinderAnswers = { goal: 'start_running' }
    expect(nextStep('Goal', answers)).toBe('Race')
    expect(nextStep('NameMsg', { ...answers, sex: 'women' })).toBe('R1')
  })

  it('routes hike goals through H1 and skips H5 persistence path into FatAreas', () => {
    const answers: FinderAnswers = { goal: 'hike', sex: 'men' }
    expect(nextStep('NameMsg', answers)).toBe('H1')
    expect(nextStep('H5', answers)).toBe('FatAreas')
  })

  it('routes fat loss through Photo then Chart to L7 and Testimonial2', () => {
    const answers: FinderAnswers = { goal: 'lose_fat', sex: 'women', trainWhere: 'gym' }
    expect(nextStep('NameMsg', answers)).toBe('Photo')
    expect(nextStep('Chart', answers)).toBe('L7')
    expect(nextStep('L7', answers)).toBe('Testimonial2')
    expect(nextStep('L7', { ...answers, trainWhere: 'home' })).toBe('Testimonial2')
  })

  it('routes Testimonial2 through Children for women, else Building', () => {
    expect(nextStep('Testimonial2', { sex: 'women' })).toBe('Children')
    expect(nextStep('Children', { sex: 'women' })).toBe('Building')
    expect(nextStep('Testimonial2', { sex: 'men' })).toBe('Building')
    expect(nextStep('Building', { sex: 'women' })).toBe('Building2')
    expect(nextStep('Building', { sex: 'men' })).toBe('Building4')
  })

  it('skips disabled lifestyle steps when walking from L1', () => {
    expect(isFinderStepDisabled('L1')).toBe(true)
    expect(nextStep('L1', {})).toBe('L7')
    expect(isFinderStepDisabled('S3')).toBe(true)
    expect(nextStep('L13', { sex: 'men' })).toBe('Building')
    expect(nextStep('L13', { sex: 'women' })).toBe('Children')
  })

  it('routes Result to Offer to Checkout, then terminal pay steps', () => {
    expect(nextStep('Result', {})).toBe('Offer')
    expect(nextStep('Offer', {})).toBe('Checkout')
    expect(nextStep('Checkout', {})).toBeNull()
    expect(nextStep('MpesaWaiting', {})).toBeNull()
    expect(nextStep('Success', {})).toBeNull()
    expect(nextStep('Failed', {})).toBeNull()
  })
})
