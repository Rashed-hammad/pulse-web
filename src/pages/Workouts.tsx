import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../lib/supabase';
import { datesBetween, dayLabel, formatPace, shortDate } from '../lib/dates';
import { useRangeQuery } from '../hooks/useRangeQuery';
import { AddButton, Card, Delta, Empty, PageHeader, RangeTabs, ShowMore, Stat, Status, rowButton, useChartStyle, useShowMore } from '../components/ui';
import { WorkoutForm, type Workout } from '../components/forms';

const minFmt = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`);
function workoutSummary(ws: Workout[]) {
  return {
    sessions: ws.length,
    minutes: ws.reduce((s, w) => s + Number(w.duration_min), 0),
    km: ws.reduce((s, w) => s + Number(w.distance_km ?? 0), 0),
    kcal: ws.reduce((s, w) => s + (w.calories ?? 0), 0),
  };
}

async function fetchWorkouts(start: string, end: string) {
  const { data, error } = await supabase
    .from('workouts')
    .select('id, date, type, duration_min, distance_km, calories, pace_sec_per_km, notes')
    .gte('date', start).lte('date', end)
    .order('date', { ascending: false }).order('id', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Workout[];
}

export default function Workouts() {
  const chart = useChartStyle();
  const { days, setDays, start, end, data, prev, isLoading, error } = useRangeQuery('workouts', fetchWorkouts, 30, { previous: true });
  const workouts = data ?? [];
  const [editing, setEditing] = useState<Workout | 'new' | null>(null);
  const history = useShowMore(workouts);

  const cur = workoutSummary(workouts);
  const before = prev ? workoutSummary(prev) : null;
  const { minutes: totalMin, km: totalKm, kcal: totalKcal } = cur;

  // Minutes per day, every day in the range (0 on rest days).
  const perDay = datesBetween(start, end).map((d) => ({
    date: shortDate(d),
    minutes: Math.round(workouts.filter((w) => w.date === d).reduce((s, w) => s + Number(w.duration_min), 0)),
  }));

  // Pace trend for workouts with a distance (runs, walks, rides), oldest first.
  const paced = workouts.filter((w) => w.pace_sec_per_km).reverse()
    .map((w) => ({ date: shortDate(w.date), pace: w.pace_sec_per_km!, type: w.type, km: Number(w.distance_km) }));

  return (
    <div className="space-y-6">
      <PageHeader title="Workouts" subtitle={`Last ${days} days`}>
        <RangeTabs value={days} onChange={setDays} />
      </PageHeader>
      <Status loading={isLoading} error={error} />

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Sessions" value={workouts.length}
              delta={<Delta now={cur.sessions} prev={before?.sessions} days={days} />} />
            <Stat label="Active time" value={`${Math.floor(totalMin / 60)}h ${Math.round(totalMin % 60)}m`}
              delta={<Delta now={cur.minutes} prev={before?.minutes} days={days} format={minFmt} />} />
            <Stat label="Distance" value={`${totalKm.toFixed(1)} km`}
              delta={<Delta now={cur.km} prev={before?.km} days={days} unit=" km" digits={1} />} />
            <Stat label="Calories" value={totalKcal.toLocaleString()} hint="from workouts"
              delta={<Delta now={cur.kcal} prev={before?.kcal} days={days} unit=" kcal" />} />
          </div>

          <Card title="MINUTES PER DAY">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={perDay}>
                  <CartesianGrid {...chart.grid} />
                  <XAxis dataKey="date" {...chart.axis} minTickGap={16} />
                  <YAxis {...chart.axis} width={32} />
                  <Tooltip {...chart.tooltip} formatter={(v) => [`${v} min`, 'Workout']} />
                  <Bar dataKey="minutes" fill={chart.c.accent} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="PACE TREND" right={<span className="text-xs text-faint">lower is faster</span>}>
            {paced.length < 2 ? (
              <Empty>Log at least two workouts with a distance to see your pace trend.</Empty>
            ) : (
              <div className="h-56">
                <ResponsiveContainer>
                  <LineChart data={paced}>
                    <CartesianGrid {...chart.grid} />
                    <XAxis dataKey="date" {...chart.axis} minTickGap={16} />
                    <YAxis {...chart.axis} width={44} reversed domain={['dataMin - 15', 'dataMax + 15']}
                      tickFormatter={(v) => formatPace(Math.round(v)) ?? ''} />
                    <Tooltip {...chart.tooltip}
                      formatter={(v, _n, p) => [`${formatPace(Number(v))} /km · ${p.payload.km} km`, p.payload.type]} />
                    <Line dataKey="pace" stroke={chart.c.water} strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card title="HISTORY" right={<AddButton onClick={() => setEditing('new')} />}>
            {workouts.length === 0 ? <Empty>No workouts in this period.</Empty> : (
              <>
              <ul className="divide-y divide-line">
                {history.visible.map((w) => (
                  <li key={w.id}>
                    <button onClick={() => setEditing(w)} className={`${rowButton} flex items-center justify-between gap-3 py-3`}>
                    <div>
                      <p className="font-medium capitalize">{w.type}</p>
                      <p className="text-xs text-faint">{dayLabel(w.date)}{w.notes ? ` · ${w.notes}` : ''}</p>
                    </div>
                    <div className="text-right text-sm text-fg">
                      <p>{Math.round(Number(w.duration_min))} min{w.distance_km ? ` · ${Number(w.distance_km)} km` : ''}</p>
                      <p className="text-xs text-faint">
                        {[w.pace_sec_per_km && `${formatPace(w.pace_sec_per_km)} /km`, w.calories && `${w.calories} kcal`].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    </button>
                  </li>
                ))}
              </ul>
              <ShowMore remaining={history.remaining} onClick={history.more} />
              </>
            )}
          </Card>
        </>
      )}
      {editing && <WorkoutForm entry={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
