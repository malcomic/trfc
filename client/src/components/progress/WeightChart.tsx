import { formatKg, weightChangeLabel, type WeightPoint } from '../../api/memberProgress'

const WIDTH = 480
const HEIGHT = 160
const PAD_X = 28
const PAD_Y = 20

/** A plain line of weigh-ins in kg. Needs two or more points to draw a line. */
export default function WeightChart({ series }: { series: WeightPoint[] }) {
  if (series.length === 0) {
    return <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">No weigh-ins yet.</p>
  }

  const min = Math.min(...series.map((p) => p.kg))
  const max = Math.max(...series.map((p) => p.kg))
  const span = Math.max(max - min, 1)
  const x = (i: number) => (series.length === 1 ? WIDTH / 2 : PAD_X + (i * (WIDTH - PAD_X * 2)) / (series.length - 1))
  const y = (kg: number) => PAD_Y + ((max - kg) / span) * (HEIGHT - PAD_Y * 2)
  const path = series.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')
  const change = weightChangeLabel(series)

  return (
    <figure className="m-0 space-y-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Weight over time, from ${formatKg(series[0].kg)} to ${formatKg(series[series.length - 1].kg)}`}
        className="w-full h-auto text-accent light:text-accent-light"
      >
        {series.length > 1 && <path d={path} fill="none" stroke="currentColor" strokeWidth="2" />}
        {series.map((p, i) => (
          <g key={`${p.takenOn}-${i}`}>
            <circle cx={x(i)} cy={y(p.kg)} r="4" fill="currentColor" />
            <text
              x={x(i)}
              y={y(p.kg) - 9}
              textAnchor="middle"
              fontSize="11"
              className="fill-current text-chalk light:text-chalk-light"
            >
              {Math.round(p.kg * 10) / 10}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="font-barlow text-xs text-fog light:text-fog-light">
        {formatKg(series[0].kg)} on {series[0].takenOn}
        {series.length > 1 && <> to {formatKg(series[series.length - 1].kg)} on {series[series.length - 1].takenOn}</>}
        {change && <> · {change}</>}
      </figcaption>
    </figure>
  )
}
