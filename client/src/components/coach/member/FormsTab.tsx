import type { FinderLine } from '../../../api/coaches'

/** What the member told the program finder when they joined. Only goal, group, age band, level, days and where they train. */
export default function FormsTab({ finder, name }: { finder: FinderLine[]; name: string }) {
  const first = name.split(' ')[0] || 'The member'
  return (
    <section className="space-y-3">
      <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Program finder answers</h2>
      {finder.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">
          {first} did not use the program finder, or the answers have been removed.
        </p>
      ) : (
        <dl className="m-0">
          {finder.map((line) => (
            <div
              key={line.label}
              className="flex justify-between gap-4 py-2 border-b border-white/5 light:border-black/8 font-barlow text-sm"
            >
              <dt className="text-fog light:text-fog-light">{line.label}</dt>
              <dd className="m-0 text-chalk light:text-chalk-light text-right">{line.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="m-0 font-barlow text-xs text-fog light:text-fog-light">
        Body measurements and health answers are not shown here.
      </p>
    </section>
  )
}
