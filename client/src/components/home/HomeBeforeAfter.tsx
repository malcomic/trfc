import { HOME_COPY } from '../../content/home'

export default function HomeBeforeAfter() {
  const copy = HOME_COPY.beforeAfter

  return (
    <div className="flex flex-col gap-3.5">
      <div>
        <span className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</span>
        <h3 className="mt-1.5 mb-0 font-barlow-condensed font-extrabold text-[clamp(28px,4vw,36px)] leading-none uppercase text-chalk light:text-chalk-light">
          {copy.heading}
        </h3>
      </div>
      <div className="flex md:flex-wrap gap-3.5 overflow-x-auto md:overflow-visible pb-2 -mr-[6%] pr-[6%] md:mr-0 md:pr-0 scrollbar-none">
        {copy.items.map((item) => (
          <div
            key={item.src + item.title}
            className="flex-none w-[62%] md:flex-1 md:basis-[250px] md:max-w-[282px] md:min-w-0 box-border bg-ink light:bg-white border border-white/10 light:border-black/10 rounded-xl overflow-hidden flex flex-col"
          >
            <img src={item.src} alt={item.title} className="w-full aspect-square object-cover" />
            <div className="px-3 py-2.5">
              <div className="font-barlow-condensed font-extrabold text-[22px] leading-tight uppercase text-chalk light:text-chalk-light">
                {item.title}
              </div>
              <div className="text-[13px] text-fog light:text-fog-light">{item.caption}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="m-0 text-xs text-fog light:text-fog-light">{copy.disclaimer}</p>
    </div>
  )
}
