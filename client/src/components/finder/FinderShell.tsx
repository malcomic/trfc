import type { ReactNode } from 'react'
import { HOME_COPY, HOME_OFFER } from '../../content/home'
import { resolveOfferSchedule } from '../../content/finder/offerSchedule'
import { PHASE_LABELS, phaseFor, phaseProgress } from '../../content/finder/schema'
import type { FinderStepId } from '../../content/finder/types'
import { useOfferCountdown } from '../../hooks/useOfferCountdown'
import CtaButton from '../programs/CtaButton'
import OfferCountdownCells from '../home/OfferCountdownCells'

const CHECKOUT_STEPS = new Set<FinderStepId>(['Checkout', 'MpesaWaiting', 'Success', 'Failed'])

export default function FinderShell({
  stepId,
  title,
  subtitle,
  chip,
  children,
  onBack,
  onContinue,
  continueLabel = 'Continue',
  continueDisabled,
  hideContinue,
  hideTitle,
  dark,
  highlightWord,
  continueHint,
}: {
  stepId: FinderStepId
  title: string
  subtitle?: string
  chip?: string
  children?: ReactNode
  onBack?: () => void
  onContinue?: () => void
  continueLabel?: string
  continueDisabled?: boolean
  hideContinue?: boolean
  /** When true, title/subtitle render outside the shell (Main owns layout). */
  hideTitle?: boolean
  dark?: boolean
  /** Phrase in the title to mark with the yellow highlight. */
  highlightWord?: string
  /** Optional lock/secure line under the primary CTA (checkout). */
  continueHint?: string
}) {
  const phase = phaseFor(stepId)
  const progress = phaseProgress(stepId)
  const countdown = useOfferCountdown(HOME_OFFER.schedule.endsAt)
  const schedule = resolveOfferSchedule(HOME_OFFER.schedule)
  const offerBar = HOME_COPY.offerBar
  const isMain = stepId === 'Main'
  const isCheckout = CHECKOUT_STEPS.has(stepId)
  const isSuccess = stepId === 'Success'
  const highlight = (text: string) => {
    const words = [highlightWord, 'progress', 'your path', 'ready'].filter(Boolean) as string[]
    let out: ReactNode = text
    for (const word of words) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`(${escaped})`, 'i')
      if (typeof out === 'string' && re.test(out)) {
        const parts = out.split(re)
        out = parts.map((part, i) =>
          re.test(part) ? (
            <span key={i} className="bg-cta/25 px-1 rounded-sm">
              {part}
            </span>
          ) : (
            part
          )
        )
        break
      }
    }
    return out
  }

  return (
    <div
      className={`min-h-[100dvh] flex flex-col font-barlow ${
        dark ? 'bg-night text-white' : 'bg-white text-night light:text-night-light'
      }`}
    >
      <div className="h-9 bg-night text-white flex items-center justify-center gap-2 text-[12px] font-semibold px-3 text-center whitespace-nowrap overflow-x-auto">
        {isSuccess ? (
          <span className="font-semibold">Payment received</span>
        ) : isCheckout ? (
          <span className="font-medium">
            December offer:{' '}
            <span className="text-cta font-bold">
              all {schedule.ended ? 0 : schedule.openCount} bonuses are open
            </span>
          </span>
        ) : (
          <>
            <span className="bg-cta text-cta-ink font-bold text-[11px] tracking-[1px] uppercase px-1.5 py-0.5 rounded shrink-0">
              {offerBar.badge}
            </span>
            {!countdown.ended && (
              <>
                <span className="text-fog font-medium shrink-0">Ends in</span>
                <OfferCountdownCells countdown={countdown} />
              </>
            )}
          </>
        )}
      </div>

      {!isMain && !isCheckout && (
        <div className="px-5 pt-3.5">
          <div className="relative h-[18px]">
            <div className="absolute left-0 right-0 top-2 h-[3px] rounded bg-black/10" />
            <div
              className="absolute left-0 top-2 h-[3px] rounded bg-cta transition-[width] duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
            {(['getting_started', 'your_goal', 'your_plan'] as const).map((p, i) => {
              // Your Plan lights only when progress is complete (Result), not during Building.
              const done =
                i === 0
                  ? true
                  : i === 1
                    ? phase === 'your_goal' || phase === 'your_plan'
                    : progress >= 1
              const left = i === 0 ? '0' : i === 1 ? 'calc(50% - 7px)' : 'auto'
              const right = i === 2 ? '0' : undefined
              return (
                <div
                  key={p}
                  className={`absolute top-0.5 w-3.5 h-3.5 rounded-full ${done ? 'bg-cta' : 'bg-black/15'}`}
                  style={{ left, right }}
                />
              )
            })}
          </div>
          <div className="flex justify-between text-[12px] text-fog mt-1.5">
            {(['getting_started', 'your_goal', 'your_plan'] as const).map((p) => (
              <span key={p} className={phase === p ? 'font-semibold text-night' : ''}>
                {PHASE_LABELS[p]}
              </span>
            ))}
          </div>
        </div>
      )}

      {onBack && (
        <div className="px-5 pt-2">
          <button
            type="button"
            onClick={onBack}
            className="text-[14px] text-fog min-h-8 inline-flex items-center bg-transparent border-0 cursor-pointer p-0"
          >
            ‹ Back
          </button>
        </div>
      )}

      <div
        className={`flex-1 flex flex-col ${
          isMain
            ? 'px-0 py-0'
            : 'px-5 py-4 items-center gap-3.5 text-center max-w-lg mx-auto w-full'
        }`}
      >
        {!hideTitle && (
          <>
            {chip && (
              <span className="text-[11px] tracking-[1.5px] font-bold text-[#7a5a10] bg-[#f3ead0] px-2.5 py-1 rounded-[10px] uppercase">
                {chip}
              </span>
            )}
            <h1
              className={`m-0 font-barlow-condensed font-bold leading-[1.2] ${
                dark ? 'text-[32px] text-white' : 'text-[28px] text-night'
              }`}
            >
              {highlight(title)}
            </h1>
            {subtitle && (
              <p className={`m-0 text-[15px] leading-snug ${dark ? 'text-[#cfcfcf]' : 'text-fog'}`}>
                {subtitle}
              </p>
            )}
          </>
        )}
        <div
          className={`w-full flex flex-col gap-2.5 ${
            isMain ? 'flex-1 min-h-0' : 'mt-1 text-left'
          }`}
        >
          {children}
        </div>
      </div>

      {!hideContinue && onContinue && (
        <div className={`px-5 pb-7 w-full space-y-2 ${isMain ? 'max-w-none' : 'max-w-lg mx-auto'}`}>
          <CtaButton onClick={onContinue} disabled={continueDisabled} className="w-full !rounded-full">
            {continueLabel}
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </CtaButton>
          {continueHint && (
            <div className="flex items-center justify-center gap-1.5 text-[12px] text-fog">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 018 0v3" />
              </svg>
              {continueHint}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
