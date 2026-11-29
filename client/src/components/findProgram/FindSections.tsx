import { CheckCircle2 } from 'lucide-react'
import { FIND_COPY } from '../../content/quiz'
import { cardSurface } from '../../utils/themeClasses'
import type { PageVideo } from '../../api/pageVideos'
import type { SiteImageSlot } from '../../api/siteImages'
import { useSiteImages } from '../../hooks/useSiteImages'
import SectionHeading from '../programs/SectionHeading'
import VideoBlock from '../media/VideoBlock'

const COVER_SLOTS: SiteImageSlot[] = ['find_results_cover']

export function WhatYouGet() {
  const copy = FIND_COPY.whatYouGet
  const example = copy.example
  return (
    <section className="px-4 md:px-6 py-12 md:py-20 bg-ash light:bg-ash-light">
      <div className="max-w-[1100px] mx-auto flex flex-wrap gap-10 items-center">
        <div className="flex-1 basis-[420px] min-w-0 flex flex-col gap-2">
          <div className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</div>
          <SectionHeading className="mb-4">{copy.heading}</SectionHeading>
          {copy.items.map((item) => (
            <div
              key={item}
              className="flex items-start gap-3 py-2.5 text-chalk light:text-chalk-light text-[17px] leading-snug"
            >
              <CheckCircle2 size={22} className="flex-shrink-0 mt-0.5 text-cta" aria-hidden="true" />
              <div>{item}</div>
            </div>
          ))}
        </div>
        <div className="flex-1 basis-[360px] min-w-0 box-border border-[1.5px] border-cta rounded-[14px] bg-cta/10 light:bg-[#fffaf0] p-6 flex flex-col gap-3">
          <span className="text-[11px] tracking-[1.5px] font-bold uppercase text-cta-ink/80 light:text-[#7a5a10]">
            {example.eyebrow}
          </span>
          <div className="font-barlow-condensed font-extrabold text-[34px] leading-tight uppercase text-chalk light:text-chalk-light">
            {example.headlineBefore}
            <span className="bg-cta/40 light:bg-[#f7e3a1] px-1.5 rounded">{example.highlightStart}</span>
            {example.headlineMid}
            <span className="bg-cta/40 light:bg-[#f7e3a1] px-1.5 rounded">{example.highlightEnd}</span>
          </div>
          <div className="flex justify-between text-[13px] text-fog light:text-fog-light">
            <span>
              {example.todayLabel}
              <br />
              <strong className="text-chalk light:text-chalk-light">{example.todayValue}</strong>
            </span>
            <span className="text-center">
              {example.halfwayLabel}
              <br />
              <strong className="text-chalk light:text-chalk-light">{example.halfwayValue}</strong>
            </span>
            <span className="text-right">
              {example.goalLabel}
              <br />
              <strong className="text-chalk light:text-chalk-light">{example.goalValue}</strong>
            </span>
          </div>
          <div className="h-1 rounded-sm bg-white/15 light:bg-[#e4e4e4] relative overflow-hidden">
            <div className="absolute inset-y-0 left-0 w-full rounded-sm bg-cta" />
          </div>
          <div className="text-[13px] leading-relaxed text-fog light:text-fog-light">{example.note}</div>
        </div>
      </div>
    </section>
  )
}

export function PatternCards() {
  const copy = FIND_COPY.patterns
  return (
    <section className="px-4 md:px-6 py-12 md:py-20">
      <div className="max-w-[1120px] mx-auto flex flex-col gap-8">
        <SectionHeading className="text-center">{copy.heading}</SectionHeading>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {copy.items.map((item, index) => (
            <div key={item.title} className={`${cardSurface} rounded-xl p-7 flex flex-col gap-2.5`}>
              <div className="font-barlow-condensed font-bold text-[56px] leading-none text-chalk light:text-chalk-light">
                {index + 1}
              </div>
              <h3 className="m-0 font-barlow-condensed font-bold text-[28px] text-chalk light:text-chalk-light">{item.title}</h3>
              <p className="m-0 text-fog light:text-fog-light">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export function MyStory() {
  const copy = FIND_COPY.story
  return (
    <section className="px-4 md:px-6 py-12 md:py-20">
      <div className="max-w-[760px] mx-auto flex flex-col gap-5">
        <SectionHeading>{copy.heading}</SectionHeading>
        {copy.paragraphs.map((paragraph) => (
          <p key={paragraph} className="m-0 text-xl text-chalk/85 light:text-chalk-light/85">
            {paragraph}
          </p>
        ))}
        <p className="m-0 font-semibold text-xl text-chalk light:text-chalk-light">{copy.signoff}</p>
      </div>
    </section>
  )
}

export function RealResults({ video, loading }: { video?: PageVideo; loading?: boolean }) {
  const copy = FIND_COPY.results
  const { images, loading: coverLoading } = useSiteImages(COVER_SLOTS)
  const cover = images.find_results_cover
  return (
    <section className="px-4 md:px-6 py-12 md:py-20 bg-night light:bg-night-light">
      <div className="max-w-[860px] mx-auto flex flex-col items-center gap-4">
        <VideoBlock
          video={video}
          loading={loading || coverLoading}
          placeholder={copy.video}
          hearLabel={FIND_COPY.hero.hear}
          poster={cover?.image_url || copy.cover}
          posterAlt={cover?.alt_text || copy.coverAlt}
          playLabel={copy.play}
        />
        <div className="text-xl font-semibold text-chalk light:text-chalk-light text-center">{copy.caption}</div>
      </div>
    </section>
  )
}

const CLIENT_STORY_SLOTS: SiteImageSlot[] = ['find_client_1', 'find_client_2', 'find_client_3']

export function FindTestimonials() {
  const copy = FIND_COPY.testimonials
  const { images, loading } = useSiteImages(CLIENT_STORY_SLOTS)
  const cards = CLIENT_STORY_SLOTS.map((slot) => images[slot]).filter(
    (item): item is NonNullable<typeof item> =>
      Boolean(item?.image_url && item.category && item.quote && item.client_name && item.result)
  )

  if (!loading && cards.length === 0) return null

  return (
    <section className="px-4 md:px-6 py-12 md:py-20 bg-ash light:bg-ash-light">
      <div className="max-w-[1120px] mx-auto flex flex-col gap-8">
        <SectionHeading className="text-center">{copy.heading}</SectionHeading>
        {loading ? (
          <div className="text-center text-fog light:text-fog-light">Loading…</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {cards.map((item) => (
              <div key={item.slot} className={`${cardSurface} rounded-xl p-6 flex flex-col gap-4`}>
                <img
                  src={item.image_url}
                  alt={item.alt_text || `${item.client_name}, ${item.result}`}
                  className="w-full min-h-[220px] object-cover rounded-[10px]"
                  loading="lazy"
                />
                <div className="self-start text-sm font-semibold bg-cta/25 light:bg-[#FFF1C2] text-chalk light:text-cta-ink px-3 py-1 rounded-full">
                  {item.category}
                </div>
                <p className="m-0 text-[19px] text-chalk light:text-chalk-light">{item.quote}</p>
                <div className="font-semibold text-chalk light:text-chalk-light">
                  {item.client_name}, {item.result}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
