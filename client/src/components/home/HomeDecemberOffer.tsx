import { HOME_COPY, HOME_OFFER } from '../../content/home'
import { resolveOfferSchedule } from '../../content/finder/offerSchedule'
import HomeScrollRow, { HOME_SCROLL_ITEM } from './HomeScrollRow'

export default function HomeDecemberOffer() {
  const copy = HOME_COPY.offerSection
  const offer = HOME_OFFER
  const schedule = resolveOfferSchedule(offer.schedule)
  const openBonuses = schedule.bonuses.filter((b) => b.open)
  const totalBonuses = offer.schedule.bonuses.length

  return (
    <section id="offer" className="bg-ink light:bg-ink-light scroll-mt-24">
      <div className="max-w-[1200px] mx-auto px-[6%] pt-16 md:pt-20 pb-6 flex flex-col gap-3.5">
        <span className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</span>
        <h2 className="m-0 font-barlow-condensed font-extrabold text-[clamp(36px,5vw,52px)] leading-none uppercase text-chalk light:text-chalk-light max-w-[900px]">
          {copy.heading}
        </h2>
        <p className="m-0 text-[17px] leading-relaxed text-fog light:text-fog-light max-w-[720px]">{copy.body}</p>
        <div className="flex flex-wrap gap-2 mt-2">
          {offer.schedule.weekWindows.map((window, index) => {
            const active = index === schedule.activeWeekIndex && !schedule.ended
            return (
              <span
                key={window.label}
                className={`font-semibold text-[13px] px-3.5 py-2 rounded-lg ${
                  active
                    ? 'bg-cta text-cta-ink'
                    : 'bg-ash light:bg-ash-light text-fog light:text-fog-light'
                }`}
              >
                {window.count} bonuses · {window.label}
              </span>
            )
          })}
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-[6%] py-4">
        <div className="bg-night rounded-2xl p-6 flex flex-col gap-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-barlow-condensed font-extrabold text-[30px] uppercase text-white">
              {schedule.openCount > 0
                ? `Your ${schedule.openCount} December bonus${schedule.openCount === 1 ? '' : 'es'}`
                : copy.darkTitle}
            </span>
            <span className="bg-cta text-cta-ink font-bold text-xs px-3 py-1.5 rounded-[10px]">
              {copy.darkBadge}
            </span>
          </div>
          <HomeScrollRow className="md:flex-wrap">
            {openBonuses.map((bonus) => {
              const shorts = copy.byNumber[bonus.number]
              return (
                <div
                  key={bonus.number}
                  className={`${HOME_SCROLL_ITEM} md:flex-1 md:basis-[170px] md:max-w-[260px] box-border aspect-[3/4] relative overflow-hidden bg-black border border-white/15 rounded-md`}
                >
                  <div className="absolute right-[-6px] bottom-[18px] font-barlow-condensed font-extrabold text-[150px] leading-none text-white/10">
                    {bonus.number}
                  </div>
                  <div className="absolute inset-[7px] border border-cta rounded-sm" />
                  <div className="absolute inset-[7px] p-3 box-border flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="font-barlow-condensed font-extrabold text-[15px] tracking-[2px] text-white">
                        TRFC
                      </span>
                      <span className="text-[8px] font-bold tracking-wide text-cta">
                        BONUS {bonus.number} OF {totalBonuses}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="text-[8px] font-bold tracking-wide text-cta uppercase">
                        {shorts?.shortTag}
                      </div>
                      <div className="font-barlow-condensed font-extrabold text-[27px] leading-[0.95] uppercase text-white">
                        {shorts?.shortTitle}
                      </div>
                      <div className="w-[30px] h-0.5 bg-cta" />
                      <div className="text-[10px] leading-snug text-white/70">{shorts?.shortBody}</div>
                    </div>
                    <div
                      className={`text-[9px] font-bold px-1.5 py-1 rounded-md self-start ${
                        bonus.pillKind === 'open'
                          ? 'bg-cta/25 text-cta-ink light:text-cta-ink'
                          : 'bg-black text-cta'
                      }`}
                    >
                      {bonus.pillLabel}
                    </div>
                  </div>
                </div>
              )
            })}
          </HomeScrollRow>
          <div className="text-sm leading-relaxed text-white/60">{copy.darkFootnote}</div>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-[6%] pt-4 pb-16 md:pb-20">
        <HomeScrollRow className="md:flex-wrap">
          {openBonuses.map((bonus) => (
            <div
              key={`detail-${bonus.number}`}
              className="flex-none w-[85%] md:min-w-0 md:flex-1 md:basis-[340px] box-border border border-white/10 light:border-black/10 rounded-[14px] p-5 flex flex-col gap-2.5 bg-ash light:bg-white"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-[30px] h-[30px] rounded-full bg-cta text-cta-ink font-bold text-sm inline-flex items-center justify-center">
                  {bonus.number}
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-xl whitespace-nowrap ${
                    bonus.pillKind === 'open'
                      ? 'bg-cta/25 text-cta-ink'
                      : 'bg-night text-cta'
                  }`}
                >
                  {bonus.pillLabel}
                </span>
              </div>
              <div className="text-[19px] font-bold leading-snug text-chalk light:text-chalk-light">
                {bonus.title}
              </div>
              <div className="text-[15px] leading-relaxed text-fog light:text-fog-light">{bonus.body}</div>
              <div className="text-xs text-fog light:text-fog-light">{bonus.arrives}</div>
            </div>
          ))}
        </HomeScrollRow>
      </div>
    </section>
  )
}
