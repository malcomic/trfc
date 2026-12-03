import { useEffect, useState } from 'react'
import { Loader } from 'lucide-react'
import { getCoachMemberProgress, type CoachMemberProgress } from '../../../api/coaches'
import { CHECKPOINT_LABELS, weightSeries } from '../../../api/memberProgress'
import PhotoComparison from '../../progress/PhotoComparison'
import WeightChart from '../../progress/WeightChart'

const STATE_TEXT = { not_open: 'Not open yet', due: 'Due', done: 'Added' } as const

/** The member's weigh-ins and photos, read only. Photos only show when the member agreed to share them. */
export default function ProgressTab({ slug, userId, name }: { slug: string; userId: string; name: string }) {
  const [data, setData] = useState<CoachMemberProgress | null>(null)
  const [error, setError] = useState('')
  const first = name.split(' ')[0] || 'This member'

  useEffect(() => {
    let cancelled = false
    setData(null)
    setError('')
    getCoachMemberProgress(slug, userId)
      .then((row) => !cancelled && setData(row))
      .catch((err) => !cancelled && setError(err.response?.data?.error || 'Could not load progress.'))
    return () => {
      cancelled = true
    }
  }, [slug, userId])

  if (error) return <p className="m-0 text-red-500 font-barlow">{error}</p>
  if (!data) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={16} /> Loading progress…
      </div>
    )
  }

  const series = weightSeries(data.entries)

  return (
    <div className="space-y-8">
      <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
        Read only. {first} chooses what to share. Each time you open photos it is logged.
      </p>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Checkpoints</h2>
        {data.checkpoints.length === 0 ? (
          <p className="m-0 font-barlow text-fog light:text-fog-light">This program has no weigh-in checkpoints.</p>
        ) : (
          <ul className="m-0 p-0 list-none grid gap-3 sm:grid-cols-3">
            {data.checkpoints.map((c) => (
              <li key={c.checkpoint} className="p-3 border border-white/10 light:border-black/10">
                <div className="font-barlow-condensed font-bold tracking-widest uppercase text-chalk light:text-chalk-light">
                  {CHECKPOINT_LABELS[c.checkpoint]}
                </div>
                <div className="font-barlow text-sm text-fog light:text-fog-light">
                  {STATE_TEXT[c.state]}
                  {c.state === 'not_open' && <> · opens in week {c.opensAtWeek}</>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Weight</h2>
        <WeightChart series={series} />
      </section>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Photos</h2>
        {!data.consent && data.entries.every((e) => e.photos.length === 0) && (
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">{first} has not agreed to share photos.</p>
        )}
        <PhotoComparison entries={data.entries} />
      </section>
    </div>
  )
}
