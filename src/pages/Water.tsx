import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../lib/supabase';
import { datesBetween, shortDate, shortTime, todayBeirut } from '../lib/dates';
import { useRangeQuery } from '../hooks/useRangeQuery';
import { AddButton, Card, Delta, Empty, PageHeader, RangeTabs, Stat, Status, rowButton, useChartStyle } from '../components/ui';
import { WaterForm, type WaterEntry } from '../components/forms';
import { inputClass } from '../components/Sheet';

/** Average litres per logged day, and number of days the goal was reached. */
function waterSummary(rows: WaterEntry[], goal: number) {
  const byDate = new Map<string, number>();
  for (const r of rows) byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.ml);
  const totals = [...byDate.values()];
  return {
    avgL: totals.length ? totals.reduce((s, v) => s + v, 0) / totals.length / 1000 : null,
    hit: totals.filter((v) => v >= goal).length,
  };
}

async function fetchWater(start: string, end: string) {
  const [water, profile] = await Promise.all([
    supabase.from('water').select('id, date, time, ml').gte('date', start).lte('date', end).order('time', { ascending: false }),
    supabase.from('users').select('water_goal_ml').single(),
  ]);
  const err = water.error ?? profile.error;
  if (err) throw err;
  return { rows: (water.data ?? []) as WaterEntry[], goal: profile.data!.water_goal_ml as number };
}

export default function Water() {
  const chart = useChartStyle();
  const { days, setDays, start, end, data, prev, isLoading, error } = useRangeQuery('water', fetchWater, 30, { previous: true });
  const goal = data?.goal ?? 3000;
  const rows = data?.rows ?? [];

  const perDay = datesBetween(start, end).map((d) => ({
    date: shortDate(d),
    litres: rows.filter((r) => r.date === d).reduce((s, r) => s + r.ml, 0) / 1000,
  }));
  const cur = waterSummary(rows, goal);
  const before = prev ? waterSummary(prev.rows, goal) : null;
  const today = todayBeirut();
  const todayRows = rows.filter((r) => r.date === today);
  const [logDate, setLogDate] = useState(today);
  const logRows = rows.filter((r) => r.date === logDate);
  const [editing, setEditing] = useState<WaterEntry | 'new' | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader title="Water" subtitle={`Last ${days} days`}>
        <RangeTabs value={days} onChange={setDays} />
      </PageHeader>
      <Status loading={isLoading} error={error} />

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Daily average" value={`${(cur.avgL ?? 0).toFixed(1)} L`} hint="on logged days"
              delta={<Delta now={cur.avgL} prev={before?.avgL} days={days} unit=" L" digits={1} />} />
            <Stat label="Goal reached" value={`${cur.hit}/${days}`} hint={`goal ${goal / 1000} L`}
              delta={<Delta now={cur.hit} prev={before?.hit} days={days} unit=" days" />} />
            <Stat label="Today" value={`${(todayRows.reduce((s, r) => s + r.ml, 0) / 1000).toFixed(2)} L`} />
          </div>

          <Card title="LITRES PER DAY">
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={perDay}>
                  <CartesianGrid {...chart.grid} />
                  <XAxis dataKey="date" {...chart.axis} minTickGap={16} />
                  <YAxis {...chart.axis} width={32} />
                  <Tooltip {...chart.tooltip} formatter={(v) => [`${Number(v).toFixed(2)} L`, 'Water']} />
                  <ReferenceLine y={goal / 1000} stroke={chart.c.faint} strokeDasharray="4 4" />
                  <Bar dataKey="litres" radius={[6, 6, 0, 0]}>
                    {perDay.map((d) => <Cell key={d.date} fill={chart.c.water} fillOpacity={d.litres * 1000 >= goal ? 1 : 0.4} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-faint">Bright bars = goal reached. Dashed line = your goal.</p>
          </Card>

          <Card title="LOG" right={<AddButton onClick={() => setEditing('new')} />}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <input
                type="date" value={logDate} min={start} max={end} aria-label="Day"
                onChange={(e) => setLogDate(e.target.value || today)}
                className={`${inputClass} w-auto py-1.5`}
              />
              <span className="text-sm text-muted">{logRows.reduce((s, r) => s + r.ml, 0)} ml</span>
            </div>
            {logRows.length === 0 ? <Empty>No water logged {logDate === today ? 'yet today' : 'this day'}.</Empty> : (
              <ul className="divide-y divide-line">
                {logRows.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => setEditing(r)} className={`${rowButton} flex justify-between py-2 text-sm`}>
                      <span className="text-muted">{shortTime(r.time)}</span>
                      <span>{r.ml} ml</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      {editing && (
        <WaterForm entry={editing === 'new' ? undefined : editing} defaultDate={logDate} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
