import { HOME_COPY } from '../../content/home'

export default function HomeFaq() {
  const faqs = HOME_COPY.faqs

  return (
    <section className="bg-ash light:bg-ash-light py-16 md:py-20 px-[6%]">
      <div className="max-w-[820px] mx-auto flex flex-col gap-1.5">
        <h2 className="m-0 mb-3.5 font-barlow-condensed font-extrabold text-[clamp(32px,4vw,44px)] leading-none uppercase text-chalk light:text-chalk-light">
          Questions
        </h2>
        {faqs.map((faq) => (
          <details
            key={faq.q}
            className="border-b border-white/10 light:border-black/10 py-4 group"
          >
            <summary className="text-[17px] font-bold text-chalk light:text-chalk-light cursor-pointer list-none flex items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              {faq.q}
              <span className="text-fog light:text-fog-light text-xl leading-none group-open:rotate-45 transition-transform" aria-hidden="true">
                +
              </span>
            </summary>
            <p className="mt-2.5 mb-0 text-[15px] leading-relaxed text-fog light:text-fog-light">
              {faq.a}
            </p>
          </details>
        ))}
      </div>
    </section>
  )
}
