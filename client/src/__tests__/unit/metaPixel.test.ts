import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  buildPurchaseParams,
  metaInitiateCheckoutEventId,
  metaLeadEventId,
  metaPurchaseEventId,
  trackMetaInitiateCheckout,
  trackMetaLead,
  trackMetaPurchase,
} from '../../utils/metaPixel'

describe('buildPurchaseParams', () => {
  it('always sends KES and a numeric value', () => {
    expect(buildPurchaseParams(1499.999, [{ id: 'event_1', quantity: 2 }])).toEqual({
      value: 1500,
      currency: 'KES',
      content_type: 'product',
      content_ids: ['event_1'],
      contents: [{ id: 'event_1', quantity: 2 }],
      num_items: 2,
    })
  })
})

describe('trackMetaPurchase', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.fbq = vi.fn()
  })

  it('fires once per reference with the shared event id', () => {
    trackMetaPurchase('ws_CO_1', 3000, [{ id: 'event_1', quantity: 2 }])
    trackMetaPurchase('ws_CO_1', 3000, [{ id: 'event_1', quantity: 2 }])
    expect(window.fbq).toHaveBeenCalledTimes(1)
    expect(window.fbq).toHaveBeenCalledWith(
      'track',
      'Purchase',
      expect.objectContaining({ currency: 'KES', value: 3000 }),
      { eventID: metaPurchaseEventId('ws_CO_1') }
    )
  })

  it('skips free or unknown totals', () => {
    trackMetaPurchase('ref-a', 0, [])
    trackMetaPurchase('ref-b', undefined, [])
    trackMetaPurchase('ref-c', Number.NaN, [])
    expect(window.fbq).not.toHaveBeenCalled()
  })
})

describe('trackMetaLead', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.fbq = vi.fn()
  })

  it('fires once per lead id with the shared event id', () => {
    trackMetaLead('lead-42', 'fat_loss')
    trackMetaLead('lead-42', 'fat_loss')
    expect(window.fbq).toHaveBeenCalledTimes(1)
    expect(window.fbq).toHaveBeenCalledWith(
      'track',
      'Lead',
      { content_category: 'onboarding', content_name: 'fat_loss' },
      { eventID: metaLeadEventId('lead-42') }
    )
  })
})

describe('trackMetaInitiateCheckout', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.fbq = vi.fn()
  })

  it('fires once per signup id with KES params and shared event id', () => {
    trackMetaInitiateCheckout('sig-99', 3500, [{ id: 'program_fat_loss_plus', quantity: 1, item_price: 3500 }])
    trackMetaInitiateCheckout('sig-99', 3500, [{ id: 'program_fat_loss_plus', quantity: 1, item_price: 3500 }])
    expect(window.fbq).toHaveBeenCalledTimes(1)
    expect(window.fbq).toHaveBeenCalledWith(
      'track',
      'InitiateCheckout',
      expect.objectContaining({ currency: 'KES', value: 3500, content_ids: ['program_fat_loss_plus'] }),
      { eventID: metaInitiateCheckoutEventId('sig-99') }
    )
  })

  it('skips free or invalid totals', () => {
    trackMetaInitiateCheckout('sig-free', 0, [])
    trackMetaInitiateCheckout('sig-bad', undefined, [])
    expect(window.fbq).not.toHaveBeenCalled()
  })
})
