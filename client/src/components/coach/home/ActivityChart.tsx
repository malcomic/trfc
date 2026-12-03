import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ActivitySeries } from '../../../api/coaches'
import { chartRows } from './homeLabels'

/** Workouts finished and days members used the app, per week. Sign-ins join once the log is long enough. */
export default function ActivityChart({ activity }: { activity: ActivitySeries }) {
  const rows = chartRows(activity)
  const empty = rows.every((r) => r.workouts === 0 && r.activeDays === 0)

  return (
    <section className="space-y-3">
      <div>
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Weekly activity</h2>
        <p className="m-0 mt-1 font-barlow text-sm text-fog light:text-fog-light">
          Workouts your members finished and the days they used the app, over the last 8 weeks.
          {!activity.showSignIns && ' The sign-ins line appears once we have two weeks of sign-ins.'}
        </p>
      </div>
      {empty ? (
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
          Nothing to show yet. This fills in as your members train.
        </p>
      ) : (
        <div className="h-64 border border-white/10 light:border-black/10 p-2" role="img" aria-label="Weekly activity chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#525252" strokeOpacity={0.4} />
              <XAxis dataKey="label" stroke="#a3a3a3" tick={{ fontSize: 12 }} />
              <YAxis stroke="#a3a3a3" tick={{ fontSize: 12 }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#141414', border: '1px solid #262626', color: '#ffffff' }}
                labelStyle={{ color: '#ffffff' }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="workouts" name="Workouts finished" fill="#FFC83D" radius={[2, 2, 0, 0]} />
              <Line
                type="monotone"
                dataKey="activeDays"
                name="Active days"
                stroke="#22C55E"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              {activity.showSignIns && (
                <Line
                  type="monotone"
                  dataKey="signIns"
                  name="Members signed in"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}
