import type { ReactNode } from 'react'
import type { MessageIcon, MessageInterstitial } from '../../content/finder/interstitials'

function MessageIconSvg({ icon }: { icon: MessageIcon }) {
  const common = {
    width: 36,
    height: 36,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: '#8a6414',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  }

  switch (icon) {
    case 'target':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" fill="#8a6414" stroke="none" />
        </svg>
      )
    case 'heart':
      return (
        <svg {...common}>
          <path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 00-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 000-7.8z" />
        </svg>
      )
    case 'gift':
      return (
        <svg {...common}>
          <rect x="3" y="8" width="18" height="13" rx="2" />
          <path d="M12 8v13M3 12h18" />
          <path d="M12 8c-1.5-3-4-4-6-3.5S4 8 6.5 8H12c1.5-3 4-4 6-3.5S20 8 17.5 8H12z" />
        </svg>
      )
    case 'star':
      return (
        <svg {...common}>
          <path d="M12 2l2.9 6.9L22 10.2l-5 4.5 1.5 7.3L12 18.5 5.5 22 7 14.7 2 10.2l7.1-1.3L12 2z" />
        </svg>
      )
    case 'shield':
      return (
        <svg {...common}>
          <path d="M12 3l8 3v6c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V6l8-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      )
    case 'people':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M3 19c0-3 2.5-5 6-5s6 2 6 5" />
          <path d="M14 19c.3-2 1.8-3.5 4-3.8 1.8.2 3 1.4 3 3.3" />
        </svg>
      )
  }
}

function highlightTitle(title: string, highlight?: string): ReactNode {
  if (!highlight?.trim()) return title
  const escaped = highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(${escaped})`, 'i')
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

export default function FinderMessage({ content }: { content: MessageInterstitial }) {
  return (
    <div className="w-full flex flex-col items-center justify-center gap-4 text-center py-6 px-1">
      <div className="w-[72px] h-[72px] rounded-full bg-[#fff1c9] flex items-center justify-center shrink-0">
        <MessageIconSvg icon={content.icon} />
      </div>
      <h1 className="m-0 font-barlow-condensed font-bold text-[28px] leading-[1.2] text-night">
        {highlightTitle(content.title, content.highlight)}
      </h1>
      {content.paragraphs.map((para) => (
        <p key={para} className="m-0 text-[15px] leading-relaxed text-fog max-w-sm">
          {para}
        </p>
      ))}
    </div>
  )
}
