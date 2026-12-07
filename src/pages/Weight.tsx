import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../lib/supabase';
import { dayLabel, shortDate } from '../lib/dates';
import { useRangeQuery } from '../hooks/useRangeQuery';
import { AddButton, Card, Empty, PageHeader, RangeTabs, ShowMore, Stat, Status, rowButton, useChartStyle, useShowMore } from '../components/ui';
import { WeightForm, type WeighIn } from '../components/forms';
import { useProfile } from '../hooks/useProfile';

async function fetchWeight(start: string, end: string) {
  const { data, error } = await supabase.from('weight').select('date, weight_kg')
    .gte('date', start).lte('date', end).order('date');
  if (error) throw error;
  return (data ?? []).map((r) => ({ date: r.date as string, kg: Number(r.weight_kg) }));
}

export default function Weight() {
  const chart = useChartStyle();
  const { days, setDays, data, isLoading, error } = useRangeQuery('weight', fetchWeight, 90);
  const rows = data ?? [];
  const [editing, setEditing] = useState<WeighIn | 'new' | null>(null);
  // Newest first; each row's diff compares with the next (older) one, even across the cut-off.
  const newestFirst = [...rows].reverse();
  const list = useShowMore(newestFirst);
  const latest = rows.at(-1);
  const first = rows[0];
  const change = latest && first && rows.length > 1 ? latest.kg - first.kg : null;
  const { data: profile } = useProfile();
  const heightM = (profile?.height_cm ?? 170) / 100;
  const target = profile?.target_weight_kg ?? null;
  const bmi = latest ? latest.kg / (heightM * heightM) : null;
  const toGo = latest && target != null ? Math.abs(latest.kg - target) : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Weight" subtitle="Weigh-in every Sunday">
        <RangeTabs value={days} onChange={setDays} />
      </PageHeader>
      <Status loading={isLoading} error={error} />

      {data && (
        <>
          <div className={`grid grid-cols-2 gap-3 ${target != null ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
            <Stat label="Latest" value={latest ? `${latest.kg} kg` : '–'} hint={latest && dayLabel(latest.date)} />
            <Stat label={`Change (${days}d)`}
              value={change == null ? '–' : `${change > 0 ? '+' : ''}${change.toFixed(1)} kg`} />
            {target != null && (
              <Stat label="To go" value={toGo == null ? '–' : toGo < 0.05 ? 'Reached' : `${toGo.toFixed(1)} kg`} hint={`target ${target} kg`} />
            )}
            <Stat label="BMI" value={bmi ? bmi.toFixed(1) : '–'} hint={`at ${Math.round(heightM * 100)} cm`} />
          </div>

          <Card title="TREND">
            {rows.length < 2 ? <Empty>Two or more weigh-ins are needed for a trend.</Empty> : (
              <div className="h-64">
                <ResponsiveContainer>
                  <LineChart data={rows.map((r) => ({ ...r, label: shortDate(r.date) }))}>
                    <CartesianGrid {...chart.grid} />
                    <XAxis dataKey="label" {...chart.axis} minTickGap={16} />
                    <YAxis {...chart.axis} width={40} tickFormatter={(v) => Number(v).toFixed(0)}
                      domain={[(min: number) => Math.floor(Math.min(min, target ?? min) - 1), (max: number) => Math.ceil(Math.max(max, target ?? max) + 1)]} />
                    <Tooltip {...chart.tooltip} formatter={(v) => [`${v} kg`, 'Weight']} />
                    {target != null && (
                      <ReferenceLine y={target} stroke={chart.c.good} strokeDasharray="4 4"
                        label={{ value: `Target ${target}`, position: 'insideTopRight', fill: chart.c.good, fontSize: 11 }} />
                    )}
                    <Line dataKey="kg" stroke={chart.c.weight} strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card title="WEIGH-INS" right={<AddButton onClick={() => setEditing('new')} />}>
            {rows.length === 0 ? <Empty>No weigh-ins in this period.</Empty> : (
              <>
              <ul className="divide-y divide-line">
                {list.visible.map((r, i) => {
                  const prev = newestFirst[i + 1];
                  const diff = prev ? r.kg - prev.kg : null;
                  return (
                    <li key={r.date}>
                      <button onClick={() => setEditing(r)} className={`${rowButton} flex justify-between py-2 text-sm`}>
                      <span>{dayLabel(r.date)}</span>
                      <span>
                        {r.kg} kg
                        {diff != null && (
                          <span className={`ml-2 text-xs ${diff <= 0 ? 'text-good' : 'text-warn'}`}>
                            {diff > 0 ? '+' : ''}{diff.toFixed(1)}
                          </span>
                        )}
                      </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <ShowMore remaining={list.remaining} onClick={list.more} />
              </>
            )}
          </Card>
        </>
      )}
      {editing && <WeightForm entry={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
