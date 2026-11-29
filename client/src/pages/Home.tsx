import { useEffect, useState } from 'react'
import { getEvents } from '../api/events'
import { getHeroSlides, type HeroSlide } from '../api/gallery'
import { getTestimonials, type Testimonial } from '../api/testimonials'
import { pageRoot } from '../utils/themeClasses'
import { usePrograms } from '../context/ProgramsContext'
import HeroCarousel from '../components/HeroCarousel'
import HomeHero from '../components/home/HomeHero'
import HomeMemberResults from '../components/home/HomeMemberResults'
import HomeDecemberOffer from '../components/home/HomeDecemberOffer'
import HomePrograms from '../components/home/HomePrograms'
import HomeHowItWorks from '../components/home/HomeHowItWorks'
import HomeVoices from '../components/home/HomeVoices'
import HomeBeforeAfter from '../components/home/HomeBeforeAfter'
import HomeClientMessages from '../components/home/HomeClientMessages'
import HomeEvents from '../components/home/HomeEvents'
import HomeFaq from '../components/home/HomeFaq'
import HomeFinalCta from '../components/home/HomeFinalCta'

export default function Home() {
  const [events, setEvents] = useState<any[]>([])
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>([])
  const [testimonials, setTestimonials] = useState<Testimonial[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const { programs } = usePrograms()

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        setLoading(true)
        setError('')
        const [eventsData, heroData, testimonialsData] = await Promise.all([
          getEvents(),
          getHeroSlides(),
          getTestimonials(),
        ])
        if (cancelled) return
        setEvents(eventsData.slice(0, 3))
        setHeroSlides(Array.isArray(heroData) ? heroData : [])
        setTestimonials(Array.isArray(testimonialsData) ? testimonialsData.slice(0, 3) : [])
      } catch (err) {
        if (!cancelled) {
          setError('Failed to load homepage content. Please try again.')
          console.error('Failed to fetch data:', err)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className={pageRoot}>
      <section className="relative min-h-[min(100vh,900px)] w-full flex items-center overflow-hidden bg-night">
        <div className="absolute inset-0 z-0 w-full h-full bg-ink light:bg-ink-light">
          {heroSlides.length > 0 && <HeroCarousel slides={heroSlides} />}
        </div>
        <div className="absolute inset-0 hidden md:block bg-gradient-to-r from-night from-0% via-night/85 via-40% to-transparent to-75% pointer-events-none" />
        <div className="absolute inset-0 md:hidden bg-night/75 pointer-events-none" />
        <div className="max-w-[1200px] mx-auto px-[6%] py-16 md:py-20 relative z-10 w-full">
          <HomeHero />
        </div>
      </section>

      <HomeMemberResults />
      <HomeDecemberOffer />
      <HomePrograms programs={programs} />
      <HomeHowItWorks />

      <section className="bg-ash light:bg-ash-light py-16 md:py-20 px-[6%]">
        <div className="max-w-[1200px] mx-auto flex flex-col gap-7">
          <HomeVoices testimonials={testimonials} />
          <HomeBeforeAfter />
          <HomeClientMessages />
        </div>
      </section>

      <HomeEvents events={events} loading={loading} error={error} />
      <HomeFaq />
      <HomeFinalCta />
    </div>
  )
}
