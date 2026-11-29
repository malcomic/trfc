import type { FinderAnswers, FinderStepId } from './types'

export type MessageIcon = 'target' | 'heart' | 'gift' | 'star' | 'shield' | 'people'

export type MessageStepId =
  | 'PathShape'
  | 'NameMsg'
  | 'Reply'
  | 'MsgFlex'
  | 'MsgGood'
  | 'MsgCircle'
  | 'EmailBack'

export interface MessageInterstitial {
  icon: MessageIcon
  title: string
  paragraphs: string[]
  cta: string
  /** Phrase to highlight in the title (usually the member name). */
  highlight?: string
}

export interface TestimonialPhoto {
  src: string
  badge: string
  kind: 'before' | 'after'
}

export interface TestimonialInterstitial {
  subtitle: string
  photos: TestimonialPhoto[]
  caption: string
  quote: string
  cta: string
}

const MESSAGE_CTAS: Record<MessageStepId, string> = {
  PathShape: "Show me what's next",
  NameMsg: 'Continue',
  Reply: 'Continue',
  MsgFlex: "I'm ready",
  MsgGood: "Let's do it",
  MsgCircle: "Let's do it",
  EmailBack: 'Continue',
}

export function getMessageInterstitial(
  stepId: MessageStepId,
  answers: FinderAnswers
): MessageInterstitial {
  const name = answers.name?.trim() || 'there'

  switch (stepId) {
    case 'PathShape':
      return {
        icon: 'target',
        title: 'Your path is taking shape.',
        paragraphs: [
          'Your training and food targets move with your body, not with a generic average.',
          'Your plan changes week by week as your body responds.',
          'When progress slows, the program adjusts before you have to ask why.',
        ],
        cta: MESSAGE_CTAS.PathShape,
        highlight: 'path',
      }
    case 'NameMsg':
      return {
        icon: 'heart',
        title: `Nice to meet you, ${name}.`,
        paragraphs: [
          'The next few questions help us build dates you can reach, so answer the way things are today.',
        ],
        cta: MESSAGE_CTAS.NameMsg,
        highlight: name,
      }
    case 'Reply':
      return {
        icon: 'gift',
        title: `Thank you for being honest, ${name}.`,
        paragraphs: [
          'Many of our members started right here. Next we look at your goal, so the dates we show you are ones you can reach.',
        ],
        cta: MESSAGE_CTAS.Reply,
        highlight: name,
      }
    case 'MsgFlex':
      return {
        icon: 'star',
        title: 'Smart training is flexible.',
        paragraphs: [
          'We help you make your time count. What matters most is showing up and sticking with it.',
        ],
        cta: MESSAGE_CTAS.MsgFlex,
        highlight: 'flexible',
      }
    case 'MsgGood':
      return {
        icon: 'shield',
        title: "You're in good hands.",
        paragraphs: [
          "Injuries are more common than you think. We work around them so they don't hold you back, and we keep your routine simple.",
        ],
        cta: MESSAGE_CTAS.MsgGood,
        highlight: 'good hands',
      }
    case 'MsgCircle':
      return {
        icon: 'people',
        title: 'Your support circle.',
        paragraphs: [
          'Your fitness journey is stronger when you share it with the people closest to you: friends, family or training partners.',
        ],
        cta: MESSAGE_CTAS.MsgCircle,
        highlight: 'support circle',
      }
    case 'EmailBack':
      return {
        icon: 'heart',
        title: `Welcome back, ${name}.`,
        paragraphs: [
          'We found your TRFC account, so we carry on with it.',
        ],
        cta: MESSAGE_CTAS.EmailBack,
        highlight: name,
      }
  }
}

export function getTestimonialInterstitial(
  stepId: 'Testimonial' | 'Testimonial2',
  answers: FinderAnswers
): TestimonialInterstitial {
  const sex = answers.sex === 'men' ? 'men' : 'women'

  if (stepId === 'Testimonial2') {
    return {
      subtitle: 'Real members, real results',
      photos: [
        { src: '/home/results/b2.jpg', badge: 'BEFORE: 140 kg', kind: 'before' },
        { src: '/home/results/b4.jpg', badge: 'AFTER: 99 kg', kind: 'after' },
      ],
      caption: 'James, TRFC member, Build Muscle',
      quote:
        'I stopped guessing and just followed the plan. The weekly check-ins kept me honest when life got busy.',
      cta: 'Continue',
    }
  }

  return {
    subtitle: 'Real members, real results',
    photos: [
      { src: '/home/results/b3.jpg', badge: 'BEFORE: 69 kg', kind: 'before' },
      { src: '/home/results/b5.jpg', badge: 'AFTER: 62 kg', kind: 'after' },
    ],
    caption:
      sex === 'men'
        ? 'David, TRFC member, Fat Loss for Men'
        : 'Amina, TRFC member, Fat Loss for Women',
    quote:
      'I finally had dates I believed. Seeing other members who started where I was made the plan feel possible.',
    cta: 'Continue',
  }
}

export function interstitialCta(stepId: FinderStepId): string | null {
  switch (stepId) {
    case 'PathShape':
      return MESSAGE_CTAS.PathShape
    case 'MsgFlex':
      return MESSAGE_CTAS.MsgFlex
    case 'MsgGood':
      return MESSAGE_CTAS.MsgGood
    case 'MsgCircle':
      return MESSAGE_CTAS.MsgCircle
    default:
      return null
  }
}

export const MESSAGE_STEP_IDS: MessageStepId[] = [
  'PathShape',
  'NameMsg',
  'Reply',
  'MsgFlex',
  'MsgGood',
  'MsgCircle',
  'EmailBack',
]

export function isMessageStep(stepId: FinderStepId): stepId is MessageStepId {
  return (MESSAGE_STEP_IDS as string[]).includes(stepId)
}
