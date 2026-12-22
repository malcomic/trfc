import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import FinderCheckout, { type FinderPayMethod } from '../../components/finder/FinderCheckout'
import type { CatalogProgram } from '../../content/programs'

const program: CatalogProgram = {
  id: 'fat_loss',
  slug: 'fat-loss',
  name: 'Fat Loss & Fitness',
  is_core: true,
  sort_order: 2,
  weekCount: 12,
  page: {
    title: 'Fat Loss & Fitness',
    tagline: '',
    price: 3497,
    memberPrice: 2997,
    startsLabel: 'Monday 11 January 2027',
    startsOn: '2027-01-11',
    chips: [],
    heroNote: '',
    forYou: [],
    whatYouGet: [],
    howItWorks: [],
    coachLine: '',
    story: '',
    faqs: [],
    join: { heading: '', body: '', footnote: '' },
    cta: '',
    barCta: '',
  },
  card: { tag: '', blurb: '', button: '', category: '' },
}

function methodButton(title: string) {
  return screen.getByRole('button', { name: new RegExp(`^${title}\\b`, 'i') })
}

function renderCheckout(method: FinderPayMethod, onMethodChange = vi.fn()) {
  return render(
    <FinderCheckout
      program={program}
      name="Ada"
      phone="0712345678"
      email="ada@example.com"
      onNameChange={vi.fn()}
      onPhoneChange={vi.fn()}
      onEmailChange={vi.fn()}
      method={method}
      onMethodChange={onMethodChange}
    />
  )
}

describe('FinderCheckout Paystack methods', () => {
  it('enables Card and Airtel Money alongside M-PESA', () => {
    renderCheckout('mpesa')
    expect(methodButton('M-PESA')).toBeEnabled()
    expect(methodButton('Card')).toBeEnabled()
    expect(methodButton('Airtel Money')).toBeEnabled()
  })

  it('lets the member switch to card', () => {
    const onMethodChange = vi.fn()
    renderCheckout('mpesa', onMethodChange)
    fireEvent.click(methodButton('Card'))
    expect(onMethodChange).toHaveBeenCalledWith('card')
  })

  it('lets the member switch to airtel', () => {
    const onMethodChange = vi.fn()
    renderCheckout('mpesa', onMethodChange)
    fireEvent.click(methodButton('Airtel Money'))
    expect(onMethodChange).toHaveBeenCalledWith('airtel')
  })
})
