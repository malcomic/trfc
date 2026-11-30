import type { ReactNode } from 'react'

function highlightWhy(title: string): ReactNode {
  const re = /(why you're here\.)/i
  if (!re.test(title)) return title
  const parts = title.split(re)
  return parts.map((part, i) =>
    re.test(part) ? (
      <span key={i} className="text-cta">
        {part}
      </span>
    ) : (
      part
    )
  )
}

export default function MainStart({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="w-full flex-1 flex flex-col min-h-0">
      <div className="px-6 pt-1 flex items-center justify-between">
        <span className="text-[15px] font-bold tracking-[2px] text-white">TRFC</span>
        <span className="text-[12px] text-fog">Thika Road Fitness Community</span>
      </div>

      <div className="relative flex-1 min-h-[220px] mx-6 mt-4 rounded-[14px] overflow-hidden bg-[#1c1c1c]">
        <img
          src="/finder/start.jpg"
          alt="TRFC members training together with dumbbells"
          className="absolute inset-0 w-full h-full object-cover object-[45%_50%]"
        />
      </div>

      <div className="px-6 pt-5 pb-1 text-center">
        <h1 className="m-0 font-barlow-condensed font-bold text-[32px] leading-[1.15] text-white">
          {highlightWhy(title)}
        </h1>
        <p className="mt-3 mb-0 text-[15px] leading-relaxed text-[#cfcfcf]">{subtitle}</p>
      </div>
    </div>
  )
}
