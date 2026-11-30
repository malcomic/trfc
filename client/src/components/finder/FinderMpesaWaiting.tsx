import { useEffect, useRef, useState } from 'react'
import { formatKsh } from '../../content/programs'
import { usePaymentPolling } from '../../hooks/usePaymentPolling'
import { maskPhoneDisplay } from '../../utils/phoneDisplay'

export default function FinderMpesaWaiting({
  amount,
  phone,
  checkoutRequestId,
  onSuccess,
  onFailed,
  onPromptMissing,
}: {
  amount: number
  phone: string
  checkoutRequestId: string
  onSuccess: () => void
  onFailed: () => void
  onPromptMissing: () => void
}) {
  const { status } = usePaymentPolling(checkoutRequestId, Boolean(checkoutRequestId))
  const [elapsed, setElapsed] = useState(0)
  const reported = useRef<string | null>(null)

  useEffect(() => {
    setElapsed(0)
    reported.current = null
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [checkoutRequestId])

  useEffect(() => {
    if (status === 'pending' || reported.current === checkoutRequestId) return
    reported.current = checkoutRequestId
    if (status === 'success') onSuccess()
    if (status === 'failed') onFailed()
  }, [status, checkoutRequestId, onSuccess, onFailed])

  const mins = Math.floor(elapsed / 60)
  const secs = elapsed % 60
  const timer = `${mins}:${secs.toString().padStart(2, '0')}`

  return (
    <div className="w-full flex flex-col items-center justify-center gap-4 text-center py-6">
      <div className="w-[72px] h-[72px] rounded-full bg-[#e6f4ea] flex items-center justify-center">
        <svg
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#1e7a3c"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="7" y="2" width="10" height="20" rx="2" />
          <path d="M11 18h2" />
        </svg>
      </div>
      <p className="m-0 text-[15px] leading-relaxed text-fog">
        We sent an M-PESA request for{' '}
        <b className="text-night">{formatKsh(amount)}</b> to {maskPhoneDisplay(phone)}. Enter your
        M-PESA PIN to finish.
      </p>
      <div className="bg-black/[0.06] rounded-[10px] px-4 py-2.5 text-[14px] text-fog">
        Waiting for payment… <b className="text-night tabular-nums">{timer}</b>
      </div>
      <p className="m-0 text-[13px] text-fog">No prompt? Check your phone is on, then try again.</p>
      <button
        type="button"
        onClick={onPromptMissing}
        className="text-[14px] text-fog bg-transparent border-0 cursor-pointer min-h-8"
      >
        The prompt did not come
      </button>
    </div>
  )
}
