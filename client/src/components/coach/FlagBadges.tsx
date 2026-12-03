import { FLAG_LABELS, type MemberFlagSummary } from '../../api/coaches'

/** Red and orange flag counts. The reasons are in the hover text and, with `showReasons`, written out. */
export default function FlagBadges({ flags, showReasons = false }: { flags: MemberFlagSummary; showReasons?: boolean }) {
  if (flags.red === 0 && flags.orange === 0) {
    return <span className="font-barlow text-xs text-fog light:text-fog-light">None</span>
  }
  const title = flags.reasons.map((r) => FLAG_LABELS[r.code]).join('\n')
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5" title={title}>
        {flags.red > 0 && (
          <span
            aria-label={`${flags.red} red flag${flags.red === 1 ? '' : 's'}`}
            className="px-2 py-0.5 text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-red-500/25 text-red-300 light:text-red-700"
          >
            {flags.red} red
          </span>
        )}
        {flags.orange > 0 && (
          <span
            aria-label={`${flags.orange} orange flag${flags.orange === 1 ? '' : 's'}`}
            className="px-2 py-0.5 text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-orange-500/25 text-orange-300 light:text-orange-700"
          >
            {flags.orange} orange
          </span>
        )}
      </div>
      {showReasons && (
        <ul className="m-0 p-0 list-none space-y-0.5">
          {flags.reasons.map((r) => (
            <li
              key={r.code}
              className={`font-barlow text-xs ${
                r.level === 'red' ? 'text-red-300 light:text-red-700' : 'text-orange-300 light:text-orange-700'
              }`}
            >
              {FLAG_LABELS[r.code]}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
