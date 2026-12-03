import {
  ANGLE_LABELS,
  CHECKPOINT_LABELS,
  PHOTO_ANGLES,
  formatKg,
  photoColumns,
  type ProgressEntry,
} from '../../api/memberProgress'

/** One row per angle and one column per checkpoint, so the same angle can be compared over time. */
export default function PhotoComparison({ entries }: { entries: ProgressEntry[] }) {
  const columns = photoColumns(entries)
  if (columns.length === 0) {
    return <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">No photos shared yet.</p>
  }

  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-2 font-barlow text-sm">
        <thead>
          <tr>
            <th className="w-16" />
            {columns.map(({ entry }) => (
              <th key={entry.id} className="text-left font-normal text-fog light:text-fog-light">
                <div className="font-barlow-condensed font-bold tracking-widest uppercase text-chalk light:text-chalk-light">
                  {CHECKPOINT_LABELS[entry.checkpoint]}
                </div>
                <div className="text-xs">
                  {entry.takenOn}
                  {entry.weightKg != null && <> · {formatKg(entry.weightKg)}</>}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PHOTO_ANGLES.map((angle) => (
            <tr key={angle}>
              <th scope="row" className="text-left align-middle font-normal text-fog light:text-fog-light">
                {ANGLE_LABELS[angle]}
              </th>
              {columns.map(({ entry, byAngle }) => {
                const photo = byAngle[angle]
                return (
                  <td key={entry.id} className="align-top">
                    {photo?.url ? (
                      <img
                        src={photo.url}
                        alt={`${ANGLE_LABELS[angle]} photo, ${CHECKPOINT_LABELS[entry.checkpoint]}`}
                        loading="lazy"
                        className="w-36 sm:w-44 aspect-[3/4] object-cover bg-ash light:bg-smoke-light"
                      />
                    ) : (
                      <div className="w-36 sm:w-44 aspect-[3/4] flex items-center justify-center bg-white/5 light:bg-black/5 text-xs text-fog light:text-fog-light">
                        No photo
                      </div>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
