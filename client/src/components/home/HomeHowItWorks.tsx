import { HOME_COPY } from '../../content/home'

export default function HomeHowItWorks() {
  const copy = HOME_COPY.howItWorks

  return (
    <section className="bg-ink light:bg-ink-light py-16 md:py-20 px-[6%]">
      <div className="max-w-[1200px] mx-auto flex flex-col gap-7">
        <h2 className="m-0 font-barlow-condensed font-extrabold text-[clamp(36px,5vw,52px)] leading-none uppercase text-chalk light:text-chalk-light">
          {copy.heading}
        </h2>
        <div className="flex flex-wrap gap-5">
          {copy.steps.map((step, i) => (
            <div key={step.title} className="flex-1 basis-[280px] min-w-0 flex flex-col gap-2">
              <span className="font-barlow-condensed font-extrabold text-[56px] text-cta leading-none">
                {i + 1}
              </span>
              <div className="text-xl font-bold text-chalk light:text-chalk-light">{step.title}</div>
              <div className="text-[15px] leading-relaxed text-fog light:text-fog-light">{step.body}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
