import { useEffect, useState, type ReactNode } from 'react'

const TRUTH_PARAS = [
  'Every one of them is real. How your body changes depends on your history, your training and how your body responds.',
  'Slow weeks, small dips and even a little weight going up while you get leaner are part of how the body changes.',
  'TRFC builds your plan around you and changes it as you go, so a slow week never means you are off track.',
]

const YELLOW_PATH = 'M6 100 C60 96 80 60 130 64 S200 30 294 14'
const DRAW_MS = 1600

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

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

/** Small finish-line flag at the end of the yellow path. */
function CheckeredFlag({ x, y, visible }: { x: number; y: number; visible: boolean }) {
  const size = 16
  const cells = 2
  const cell = size / cells
  return (
    <g
      transform={`translate(${x - size / 2} ${y - size / 2})`}
      opacity={visible ? 1 : 0}
      style={{ transition: 'opacity 280ms ease-out' }}
      aria-hidden="true"
    >
      {Array.from({ length: cells * cells }, (_, i) => {
        const col = i % cells
        const row = Math.floor(i / cells)
        const dark = (col + row) % 2 === 0
        return (
          <rect
            key={i}
            x={col * cell}
            y={row * cell}
            width={cell}
            height={cell}
            fill={dark ? '#111' : '#fff'}
          />
        )
      })}
      <rect width={size} height={size} rx="1.5" fill="none" stroke="#111" strokeWidth="0.8" />
    </g>
  )
}

export default function TruthReply({ title }: { title: string }) {
  const [drawn, setDrawn] = useState(false)
  const [showFlag, setShowFlag] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    const reduced = prefersReducedMotion()
    setReduceMotion(reduced)
    if (reduced) {
      setDrawn(true)
      setShowFlag(true)
      return
    }

    // Start draw on next frame so the initial dashoffset paints first.
    const start = requestAnimationFrame(() => setDrawn(true))
    const flagTimer = window.setTimeout(() => setShowFlag(true), DRAW_MS)
    return () => {
      cancelAnimationFrame(start)
      window.clearTimeout(flagTimer)
    }
  }, [])

  return (
    <div className="w-full flex flex-col items-center gap-3.5 text-center py-2">
      <svg
        width="300"
        height="110"
        viewBox="0 0 300 110"
        role="img"
        aria-label="Your path drawing toward the finish"
        className="max-w-full h-auto"
      >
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
        <path
          d={YELLOW_PATH}
          fill="none"
          stroke="#FFC83D"
          strokeWidth="4"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={drawn ? 0 : 1}
          style={{
            transition: reduceMotion ? undefined : `stroke-dashoffset ${DRAW_MS}ms ease-out`,
          }}
        />
        <CheckeredFlag x={294} y={14} visible={showFlag} />
      </svg>
      <h1 className="m-0 font-barlow-condensed font-bold text-[28px] leading-[1.2] text-night">
        {highlightPath(title)}
      </h1>
      {TRUTH_PARAS.map((para) => (
        <p key={para} className="m-0 text-[15px] leading-relaxed text-fog">
          {para}
        </p>
      ))}
    </div>
  )
}
