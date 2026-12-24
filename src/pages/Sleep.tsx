import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../lib/supabase';
import { dayLabel, formatMinutes, shortDate, shortTime } from '../lib/dates';
import { useRangeQuery } from '../hooks/useRangeQuery';
import { useProfile } from '../hooks/useProfile';
import { AddButton, Card, Delta, Empty, PageHeader, RangeTabs, ShowMore, Stat, Status, rowButton, useChartStyle, useShowMore } from '../components/ui';
import { SleepForm, type Night } from '../components/forms';

/** Average clock time; bedtimes after midnight count as late (e.g. 01:00 → 25:00). */
function avgClock(times: (string | null)[], wrapsMidnight: boolean): string | null {
  const mins = times.filter(Boolean).map((t) => {
    const [h, m] = t!.split(':').map(Number);
    const v = h * 60 + m;
    return wrapsMidnight && h < 12 ? v + 1440 : v;
  });
  if (!mins.length) return null;
  const avg = Math.round(mins.reduce((s, v) => s + v, 0) / mins.length) % 1440;
  return `${String(Math.floor(avg / 60)).padStart(2, '0')}:${String(avg % 60).padStart(2, '0')}`;
}

const minFmt = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`);
const avgMinutes = (nights: Night[]) => (nights.length ? Math.round(nights.reduce((s, n) => s + n.sleep_minutes, 0) / nights.length) : null);

async function fetchSleep(start: string, end: string) {
  const { data, error } = await supabase.from('sleep').select('date, bed_time, wake_time, sleep_minutes')
    .gte('date', start).lte('date', end).order('date', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Night[];
}

export default function Sleep() {
  const chart = useChartStyle();
  const { days, setDays, data, prev, isLoading, error } = useRangeQuery('sleep', fetchSleep, 7, { previous: true });
  const [editing, setEditing] = useState<Night | 'new' | null>(null);
  const nights = data ?? [];
  const list = useShowMore(nights);
  const goalMin = useProfile().data?.sleep_goal_min ?? 420;
  const avg = avgMinutes(nights);
  const prevAvg = prev ? avgMinutes(prev) : null;
  const chartData = [...nights].reverse().map((n) => ({ date: shortDate(n.date), hours: +(n.sleep_minutes / 60).toFixed(2), minutes: n.sleep_minutes }));

  return (
    <div className="space-y-6">
      <PageHeader title="Sleep" subtitle={`Last ${days} days`}>
        <RangeTabs value={days} onChange={setDays} />
      </PageHeader>
      <Status loading={isLoading} error={error} />

      {data && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Average" value={formatMinutes(avg) ?? '–'} hint={`${nights.length} nights · goal ${formatMinutes(goalMin)}`}
              delta={<Delta now={avg} prev={prevAvg} days={days} format={minFmt} />} />
            <Stat label="Avg bedtime" value={avgClock(nights.map((n) => n.bed_time), true) ?? '–'} />
            <Stat label="Avg wake-up" value={avgClock(nights.map((n) => n.wake_time), false) ?? '–'} />
          </div>

          <Card title="HOURS PER NIGHT">
            {chartData.length === 0 ? <Empty>No sleep in this period.</Empty> : (
              <div className="h-60">
                <ResponsiveContainer>
                  <BarChart data={chartData}>
                    <CartesianGrid {...chart.grid} />
                    <XAxis dataKey="date" {...chart.axis} minTickGap={16} />
                    <YAxis {...chart.axis} width={28} domain={[0, 10]} />
                    <Tooltip {...chart.tooltip} formatter={(_v, _n, p) => [formatMinutes(p.payload.minutes), 'Slept']} />
                    <ReferenceLine y={goalMin / 60} stroke={chart.c.faint} strokeDasharray="4 4" />
                    <Bar dataKey="hours" radius={[6, 6, 0, 0]}>
                      {chartData.map((d) => <Cell key={d.date} fill={chart.c.sleep} fillOpacity={d.minutes >= goalMin ? 1 : 0.45} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            {chartData.length > 0 && <p className="mt-2 text-xs text-faint">Bright bars = goal reached. Dashed line = your goal.</p>}
          </Card>

          <Card title="NIGHTS" right={<AddButton onClick={() => setEditing('new')} />}>
            {nights.length === 0 ? <Empty>Nothing yet.</Empty> : (
              <>
              <ul className="divide-y divide-line">
                {list.visible.map((n) => (
                  <li key={n.date}>
                    <button onClick={() => setEditing(n)} className={`${rowButton} flex justify-between py-2 text-sm`}>
                      <span>{dayLabel(n.date)}</span>
                      <span className="text-muted">
                        {n.bed_time || n.wake_time ? `${shortTime(n.bed_time) || '–'} → ${shortTime(n.wake_time) || '–'} · ` : ''}
                        <span className="text-fg">{formatMinutes(n.sleep_minutes)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <ShowMore remaining={list.remaining} onClick={list.more} />
              </>
            )}
          </Card>
        </>
      )}
      {editing && <SleepForm entry={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
