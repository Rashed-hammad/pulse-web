import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../lib/supabase';
import { datesBetween, dayLabel, shortDate, shortTime } from '../lib/dates';
import { useRangeQuery } from '../hooks/useRangeQuery';
import { AddButton, Card, Delta, Empty, PageHeader, RangeTabs, ShowMore, Stat, Status, rowButton, useChartStyle, useShowMore } from '../components/ui';
import { MealForm, type Meal } from '../components/forms';

/** Averages per logged day (a day with at least one meal). */
function foodSummary(meals: Meal[]) {
  const byDate = new Map<string, { kcal: number; protein: number }>();
  for (const m of meals) {
    const d = byDate.get(m.date) ?? { kcal: 0, protein: 0 };
    d.kcal += m.calories;
    d.protein += Number(m.protein_g ?? 0);
    byDate.set(m.date, d);
  }
  const n = byDate.size;
  const sum = (k: 'kcal' | 'protein') => [...byDate.values()].reduce((s, d) => s + d[k], 0);
  return { days: n, kcal: n ? Math.round(sum('kcal') / n) : null, protein: n ? Math.round(sum('protein') / n) : null };
}

async function fetchFood(start: string, end: string) {
  const [meals, profile, energy] = await Promise.all([
    supabase.from('meals').select('id, date, time, food, calories, protein_g')
      .gte('date', start).lte('date', end).order('date', { ascending: false }).order('time', { ascending: false }),
    supabase.from('users').select('protein_goal_g').single(),
    supabase.from('daily_energy').select('date, active_kcal, resting_kcal').gte('date', start).lte('date', end),
  ]);
  const err = meals.error ?? profile.error ?? energy.error;
  if (err) throw err;
  return { meals: (meals.data ?? []) as Meal[], proteinGoal: profile.data!.protein_goal_g as number, energy: energy.data ?? [] };
}

export default function Food() {
  const chart = useChartStyle();
  const { days, setDays, start, end, data, prev, isLoading, error } = useRangeQuery('food', fetchFood, 7, { previous: true });
  const [editing, setEditing] = useState<Meal | 'new' | null>(null);

  const meals = data?.meals ?? [];
  const perDay = datesBetween(start, end).map((d) => {
    const dayMeals = meals.filter((m) => m.date === d);
    const e = data?.energy.find((x) => x.date === d);
    return {
      date: shortDate(d),
      eaten: dayMeals.reduce((s, m) => s + m.calories, 0),
      burned: e ? (e.active_kcal ?? 0) + (e.resting_kcal ?? 0) : null,
      protein: Math.round(dayMeals.reduce((s, m) => s + Number(m.protein_g ?? 0), 0)),
    };
  });
  const cur = foodSummary(meals);
  const before = prev ? foodSummary(prev.meals) : null;

  // Group meals by day for the list.
  const byDay = Object.entries(
    meals.reduce<Record<string, Meal[]>>((acc, m) => ((acc[m.date] ??= []).push(m), acc), {}),
  );
  const shownDays = useShowMore(byDay, 5);

  return (
    <div className="space-y-6">
      <PageHeader title="Food" subtitle={`Last ${days} days`}>
        <RangeTabs value={days} onChange={setDays} />
      </PageHeader>
      <Status loading={isLoading} error={error} />

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Avg calories" value={(cur.kcal ?? 0).toLocaleString()} hint="per logged day"
              delta={<Delta now={cur.kcal} prev={before?.kcal} days={days} unit=" kcal" better="down" />} />
            <Stat label="Avg protein" value={`${cur.protein ?? 0} g`} hint={`goal ${data.proteinGoal} g`}
              delta={<Delta now={cur.protein} prev={before?.protein} days={days} unit=" g" />} />
            <Stat label="Days logged" value={`${cur.days}/${days}`}
              delta={<Delta now={cur.days} prev={before?.days} days={days} better={null} />} />
          </div>

          <Card title="CALORIES EATEN VS BURNED">
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={perDay}>
                  <CartesianGrid {...chart.grid} />
                  <XAxis dataKey="date" {...chart.axis} minTickGap={16} />
                  <YAxis {...chart.axis} width={44} />
                  <Tooltip {...chart.tooltip} />
                  <Bar dataKey="eaten" name="Eaten" fill={chart.c.food} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="burned" name="Burned" fill={chart.c.good} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-faint">Burned comes from the Apple Watch sync (active + resting).</p>
          </Card>

          <Card title="PROTEIN PER DAY">
            <div className="h-48">
              <ResponsiveContainer>
                <BarChart data={perDay}>
                  <CartesianGrid {...chart.grid} />
                  <XAxis dataKey="date" {...chart.axis} minTickGap={16} />
                  <YAxis {...chart.axis} width={36} />
                  <Tooltip {...chart.tooltip} formatter={(v) => [`${v} g`, 'Protein']} />
                  <ReferenceLine y={data.proteinGoal} stroke={chart.c.faint} strokeDasharray="4 4" />
                  <Bar dataKey="protein" fill={chart.c.protein} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="MEALS" right={<AddButton onClick={() => setEditing('new')} />}>
            {byDay.length === 0 ? <Empty>No meals logged in this period.</Empty> : (
              <>
              <div className="space-y-5">
                {shownDays.visible.map(([date, list]) => (
                  <div key={date}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-semibold">{dayLabel(date)}</span>
                      <span className="text-muted">{list.reduce((s, m) => s + m.calories, 0)} kcal</span>
                    </div>
                    <ul className="divide-y divide-line">
                      {list.map((m) => (
                        <li key={m.id}>
                          <button onClick={() => setEditing(m)} className={`${rowButton} flex justify-between gap-3 py-2 text-sm`}>
                          <span><span className="text-faint mr-2">{shortTime(m.time)}</span>{m.food}</span>
                          <span className="whitespace-nowrap text-muted">
                            {m.calories} kcal{m.protein_g ? ` · ${Number(m.protein_g)}g` : ''}
                          </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <ShowMore remaining={shownDays.remaining} onClick={shownDays.more} unit=" days" />
              </>
            )}
          </Card>
        </>
      )}
      {editing && <MealForm entry={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
