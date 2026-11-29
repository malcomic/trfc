import type { ReactNode } from 'react'

const TRUTH_PARAS = [
  'Every one of them is real. How your body changes depends on your history, your training and how your body responds.',
  'Slow weeks, small dips and even a little weight going up while you get leaner are part of how the body changes.',
  'TRFC builds your plan around you and changes it as you go, so a slow week never means you are off track.',
]

function highlightPath(title: string): ReactNode {
  const re = /(your path)/i
  if (!re.test(title)) return title
  const parts = title.split(re)
  return parts.map((part, i) =>
    re.test(part) ? (
      <span key={i} className="bg-cta/25 px-1 rounded-sm">
        {part}
      </span>
    ) : (
      part
    )
  )
}

export default function TruthReply({ title }: { title: string }) {
  return (
    <div className="w-full flex flex-col items-center gap-3.5 text-center py-2">
      <svg
        width="300"
        height="110"
        viewBox="0 0 300 110"
        role="img"
        aria-label="Three different progress lines"
        className="max-w-full h-auto"
      >
        <path
          d="M6 100 C60 96 80 60 130 64 S200 30 294 14"
          fill="none"
          stroke="#FFC83D"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M6 100 C50 70 90 90 140 52 S220 44 294 22"
          fill="none"
          stroke="#cfcfcf"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M6 100 C70 104 110 80 170 70 S250 30 294 20"
          fill="none"
          stroke="#cfcfcf"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="294" cy="14" r="6" fill="#FFC83D" />
      </svg>
      <h1 className="m-0 font-barlow-condensed font-bold text-[26px] leading-[1.2] text-night">
        {highlightPath(title)}
      </h1>
      {TRUTH_PARAS.map((para) => (
        <p key={para} className="m-0 text-sm leading-relaxed text-fog">
          {para}
        </p>
      ))}
    </div>
  )
}
