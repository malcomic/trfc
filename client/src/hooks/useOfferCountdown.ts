import { useEffect, useState } from 'react'

export interface OfferCountdown {
  dd: string
  hh: string
  mm: string
  ss: string
  ended: boolean
}

function pad(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0')
}

const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000

/** End of the Nairobi calendar day for YYYY-MM-DD (offer still open through 23:59:59.999 EAT). */
export function offerEndMs(endsAt: string): number {
  const [y, m, d] = endsAt.split('-').map(Number)
  return Date.UTC(y, m - 1, d + 1) - NAIROBI_OFFSET_MS - 1
}

export function calcOfferCountdown(endsAt: string, now: Date = new Date()): OfferCountdown {
  const remaining = offerEndMs(endsAt) - now.getTime()
  if (remaining <= 0) {
    return { dd: '00', hh: '00', mm: '00', ss: '00', ended: true }
  }
  const totalSec = Math.floor(remaining / 1000)
  const dd = Math.floor(totalSec / 86400)
  const hh = Math.floor((totalSec % 86400) / 3600)
  const mm = Math.floor((totalSec % 3600) / 60)
  const ss = totalSec % 60
  return { dd: pad(dd), hh: pad(hh), mm: pad(mm), ss: pad(ss), ended: false }
}

export function useOfferCountdown(endsAt: string): OfferCountdown {
  const [state, setState] = useState(() => calcOfferCountdown(endsAt))

  useEffect(() => {
    setState(calcOfferCountdown(endsAt))
    const id = window.setInterval(() => setState(calcOfferCountdown(endsAt)), 1000)
    return () => window.clearInterval(id)
  }, [endsAt])

  return state
}
