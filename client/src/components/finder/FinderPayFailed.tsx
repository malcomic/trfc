export default function FinderPayFailed({
  onRetry,
  onChooseAnother,
  methodLabel = 'M-PESA',
}: {
  onRetry: () => void
  onChooseAnother: () => void
  methodLabel?: string
}) {
  return (
    <div className="w-full flex flex-col items-center justify-center gap-3.5 text-center py-6">
      <div className="w-[72px] h-[72px] rounded-full bg-[#fdecea] flex items-center justify-center">
        <svg
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#b3261e"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </div>
      <p className="m-0 text-[15px] leading-relaxed text-fog">
        Payment did not complete. This can happen if the prompt timed out, was cancelled, or the
        details were wrong. You have not been charged for an unfinished payment.
      </p>
      <p className="m-0 text-[14px] leading-relaxed text-fog">
        Your place and your December bonuses are held while you try again.
      </p>
      <div className="w-full flex flex-col gap-2.5 pt-2">
        <button
          type="button"
          onClick={onRetry}
          className="w-full min-h-[52px] rounded-full bg-cta text-cta-ink font-bold text-lg border-0 cursor-pointer"
        >
          Try {methodLabel} again
        </button>
        <button
          type="button"
          onClick={onChooseAnother}
          className="w-full min-h-12 rounded-full border-[1.5px] border-cta bg-transparent text-night font-semibold text-[16px] cursor-pointer"
        >
          Choose another way to pay
        </button>
      </div>
    </div>
  )
}
