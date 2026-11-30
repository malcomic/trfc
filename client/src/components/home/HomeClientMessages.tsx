import { HOME_COPY } from '../../content/home'
import HomeScrollRow, { HOME_SCROLL_ITEM } from './HomeScrollRow'

export default function HomeClientMessages() {
  const copy = HOME_COPY.messages

  return (
    <div className="flex flex-col gap-3.5 mt-7">
      <div>
        <span className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</span>
        <h3 className="mt-1.5 mb-0 font-barlow-condensed font-extrabold text-[clamp(28px,4vw,36px)] leading-none uppercase text-chalk light:text-chalk-light">
          {copy.heading}
        </h3>
      </div>
      <HomeScrollRow className="md:flex-wrap items-start">
        {copy.items.map((item) => (
          <div
            key={item.src}
            className={`${HOME_SCROLL_ITEM} md:flex-1 md:basis-[220px] md:max-w-[280px] box-border bg-ink light:bg-white border border-white/10 light:border-black/10 rounded-xl overflow-hidden`}
          >
            <img src={item.src} alt={item.caption} className="w-full block" />
            <div className="px-3 py-2 text-[13px] font-semibold text-chalk light:text-chalk-light">
              {item.caption}
            </div>
          </div>
        ))}
      </HomeScrollRow>
    </div>
  )
}
