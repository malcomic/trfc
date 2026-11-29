import { HOME_COPY } from '../../content/home'

export default function HomeMemberResults() {
  const copy = HOME_COPY.memberResults

  return (
    <section className="bg-ink light:bg-ink-light border-b border-white/10 light:border-black/10">
      <div className="max-w-[1200px] mx-auto px-[6%] py-7 flex flex-wrap items-center gap-4 md:gap-7">
        <div className="flex-1 basis-[220px] min-w-0">
          <span className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</span>
          <div className="font-barlow-condensed font-extrabold text-[34px] leading-none uppercase text-chalk light:text-chalk-light mt-1.5">
            {copy.heading}
          </div>
        </div>
        <div className="flex-[3] basis-[560px] min-w-0 flex flex-wrap gap-3">
          {copy.items.map((item) => (
            <div key={item.src} className="flex-1 basis-[130px] min-w-0 flex gap-2.5 items-center">
              <img
                src={item.src}
                alt={item.title}
                className="w-[84px] h-[84px] object-cover rounded-lg flex-none"
              />
              <div className="min-w-0">
                <div className="font-barlow-condensed font-extrabold text-[22px] leading-tight uppercase text-chalk light:text-chalk-light">
                  {item.title}
                </div>
                <div className="text-xs text-fog light:text-fog-light">{item.caption}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
