import { FIND_COPY } from './quiz'
import type { ProgramFaq } from './programs'

/** Shared December offer schedule (ends 1 January 2027). */
export const HOME_OFFER = FIND_COPY.offer

export const HOME_COPY = {
  offerBar: {
    badge: 'December offer',
    line: 'Ends Friday 1 January.',
    highlight: 'One bonus leaves every Friday at 11:59pm.',
    link: 'See the offer →',
    to: '/find-my-program',
  },
  hero: {
    chip: 'December offer · Programs start Monday 11 January 2027',
    headlineLead: 'Find your program.',
    headlineAccent: 'Keep all 6 bonuses.',
    subline:
      '13 programs for women and men. Answer a few questions and see your program and the dates you can reach your goal.',
    button: 'Find my program',
    trust: 'About four minutes. Free to see your plan.',
    offerEndsLabel: 'Offer ends in',
    nextBonusFallback: 'One bonus leaves every Friday at 11:59pm',
    overlayBadge: '6 bonuses.\nOne leaves every Friday at 11:59pm.',
    goalsLabel: 'Pick your goal',
    goals: [
      { label: 'Lose fat and get fit', to: '/find-my-program' },
      { label: 'Run further', to: '/find-my-program' },
      { label: 'Build strength and muscle', to: '/find-my-program' },
      { label: 'Hike higher', to: '/find-my-program' },
      { label: 'Start moving', to: '/find-my-program' },
    ],
    stats: [
      { value: '20,000+', label: 'Community members, so you never train alone' },
      { value: '7,000+', valueNote: 'on WhatsApp', label: 'And 16+ successful events' },
    ],
  },
  memberResults: {
    eyebrow: 'Member results',
    heading: 'Your result is next.',
    items: [
      { src: '/home/results/b2.jpg', title: '140 to 99 kg', caption: 'Before and after' },
      { src: '/home/results/b4.jpg', title: '116 to 87.4 kg', caption: 'Before and after' },
      { src: '/home/results/b3.jpg', title: '69 to 62 kg', caption: '8-week challenge winner' },
      { src: '/home/results/b5.jpg', title: 'Size 40 to 34', caption: 'Before and after' },
    ],
  },
  offerSection: {
    eyebrow: 'The December offer',
    heading: 'Join a program in December and get 6 bonuses',
    body: 'Every Friday at 11:59pm one bonus is removed. You keep every bonus that is open on the day you join. The guides arrive inside your program, week by week, from 11 January.',
    darkTitle: 'Your 6 December bonuses',
    darkBadge: 'Join early, keep all 6',
    darkFootnote: 'One bonus is removed every Friday at 11:59pm (Nairobi time). You keep every bonus that is open the day you join.',
    /** Keyed by bonus.number so filtering closed bonuses cannot misalign copy. */
    byNumber: {
      1: {
        shortTitle: 'First-Week Guide',
        shortTag: 'No-Nerves Busy Members',
        shortBody: 'How to start strong and get your first week right, step by step',
      },
      2: {
        shortTitle: 'Weekly Planner',
        shortTag: 'Packed-Schedule Busy Members',
        shortBody: 'How to fit every session into your week, even with work, family and traffic',
      },
      3: {
        shortTitle: 'Weekly Tracker',
        shortTag: 'Proof-Of-Progress Busy Members',
        shortBody: 'How to see your progress every week with one 5-minute sheet',
      },
      4: {
        shortTitle: '10-Minute Recovery Guide',
        shortTag: 'Less-Sore Busy Members',
        shortBody: 'How to recover faster and feel less sore, with 10 minutes of stretches and simple food',
      },
      5: {
        shortTitle: 'Stay-On-Track Plan',
        shortTag: 'Life-Happens Busy Members',
        shortBody: 'How to get back on track the day after a missed session, without starting over',
      },
      6: {
        shortTitle: 'Graduation Day Plan',
        shortTag: 'Finish-Line Busy Members',
        shortBody: 'How to finish your program and cross the line feeling strong',
      },
    } as Record<number, { shortTitle: string; shortTag: string; shortBody: string }>,
  },
  programs: {
    eyebrow: 'Our programs',
    heading: 'Programs. One is right for you.',
    body: 'Every program comes in a women\'s and a men\'s version. Tap any card and answer a few questions. We show you the program that fits where you are today.',
    cardCta: 'Find my program →',
    unsureButton: 'Not sure? Find my program',
    unsureNote: 'Answer a few questions and we pick for you.',
    allPrograms: 'All programs →',
  },
  howItWorks: {
    heading: 'How it works',
    steps: [
      {
        title: 'Answer a few questions',
        body: 'About four minutes. Your goal, your week and what has stopped you before.',
      },
      {
        title: 'See your program and your dates',
        body: 'We pick the program that fits and show the dates you can reach your goal.',
      },
      {
        title: 'Join and start on 11 January',
        body: 'Join in December, keep the bonuses that are open, and start together on Monday 11 January 2027.',
      },
    ],
  },
  voices: {
    eyebrow: 'Community voices',
    heading: 'What members say',
    allLink: 'All testimonials →',
  },
  beforeAfter: {
    eyebrow: 'Before and after',
    heading: 'Real members. Real results.',
    disclaimer: 'Results shown are real client results and are not typical or guaranteed.',
    items: [
      { src: '/home/results/b1.jpg', title: 'Same jacket', caption: 'January to November 2025' },
      { src: '/home/results/b2.jpg', title: '140 to 99 kg', caption: 'Before and after' },
      { src: '/home/results/b3.jpg', title: '69 to 62 kg', caption: '8-week challenge winner' },
      { src: '/home/results/b4.jpg', title: '116 to 87.4 kg', caption: 'Before and after' },
      { src: '/home/results/b5.jpg', title: 'Size 40 to 34', caption: 'Before and after' },
      { src: '/home/results/b6.jpg', title: 'Week 1 to week 5', caption: '87 to 80.1 kg' },
      { src: '/home/results/b7.jpg', title: 'Marathon day', caption: 'Before and after' },
      { src: '/home/results/b8.jpg', title: 'Overall champion', caption: "Men's physique, in 7 weeks" },
    ],
  },
  messages: {
    eyebrow: 'In their own words',
    heading: 'Messages from my clients',
    items: [
      { src: '/home/messages/w1.jpg', caption: '97 kg to 80 kg' },
      { src: '/home/messages/w2.jpg', caption: '98.5 kg to 94 kg in 3 to 4 weeks' },
      { src: '/home/messages/w3.jpg', caption: 'Waist 32 to 26' },
      { src: '/home/messages/w4.jpg', caption: 'More energy at work' },
      { src: '/home/messages/w5.jpg', caption: '3 kg in one week' },
      { src: '/home/messages/w6.jpg', caption: 'Wearing dresses again' },
    ],
  },
  events: {
    eyebrow: 'On the calendar',
    heading: 'Upcoming events',
    allLink: 'All events →',
  },
  faqs: [
    {
      q: 'When does the December offer end?',
      a: 'Friday 1 January. One bonus leaves every Friday at 11:59pm (Nairobi time), so the sooner you join, the more bonuses you keep.',
    },
    {
      q: 'When do the programs start?',
      a: 'Monday 11 January 2027. Programs open in monthly batches, and one week opens at a time.',
    },
    {
      q: 'Do I see the price before I pay?',
      a: 'Yes. You answer the questions, see your program and your dates, and only then choose to join.',
    },
    {
      q: 'Is this for me if I have never trained or run?',
      a: 'Yes. If you are a beginner, say so in the questions and we start you at the right place. Nobody is judging you here.',
    },
    {
      q: 'Which bonuses do I get?',
      a: 'Every bonus that is open on the day you join. The guides arrive inside your program, week by week, from 11 January.',
    },
  ] as ProgramFaq[],
  finalCta: {
    heading: 'Find your program. Keep the bonuses that are open today.',
    body: 'About four minutes. Free to see your plan.',
    button: 'Find my program',
  },
} as const
