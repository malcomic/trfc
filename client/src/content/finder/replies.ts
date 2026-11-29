import type { FinderAnswers, FinderStepId } from './types'

/** Remaining thin interstitials; PathShape/NameMsg/Reply/testimonials/messages use dedicated components. */
export function replyBody(stepId: FinderStepId, _answers: FinderAnswers): string | null {
  switch (stepId) {
    case 'Truth':
      return 'Every one of them is real. How your body changes depends on your history, your training and how your body responds.'

    case 'Thanks':
      return 'Thanks. We are putting your answers together. One more short set of questions and we show you the program.'

    case 'Building4':
      return 'Almost there. We are locking your timeline and the program that fits.'

    case 'H5':
      // Never persist H5; this reply is only shown if we land on an interstitial after
      return 'Thanks. If you have a heart or lung condition, talk to your doctor before high altitude. We still match you to a safe starting program.'

    default:
      return null
  }
}
