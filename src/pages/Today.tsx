import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { addDays, dayLabel, formatMinutes, formatPace, longDate, nowTimeBeirut, shortTime, todayBeirut } from '../lib/dates';
import { AddButton, Card, Skeleton, rowButton } from '../components/ui';
import { useToast } from '../components/Toast';
import { invalidateTable, run, useWrite } from '../hooks/useWrite';
import { MealForm, SleepForm, WaterForm, WeightForm, WorkoutForm, type Meal, type Night, type WeighIn, type Workout } from '../components/forms';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function fetchDay(day: string) {
  // RLS already limits every query to your own rows, so no user_id filter is needed.
  const [profile, water, meals, workouts, energy, sleep, weight] = await Promise.all([
    supabase.from('users').select('*').single(),
    supabase.from('water').select('ml').eq('date', day),
    supabase.from('meals').select('id, date, time, food, calories, protein_g').eq('date', day).order('time'),
    supabase.from('workouts').select('id, date, type, duration_min, distance_km, calories, pace_sec_per_km, notes').eq('date', day),
    supabase.from('daily_energy').select('active_kcal, resting_kcal').eq('date', day).maybeSingle(),
    supabase.from('sleep').select('date, bed_time, wake_time, sleep_minutes').eq('date', day).maybeSingle(),
    // Latest two weigh-ins up to this day: the current one and the one before it (for the change).
    supabase.from('weight').select('date, weight_kg').lte('date', day).order('date', { ascending: false }).limit(2),
  ]);
  const firstError = [profile, water, meals, workouts, energy, sleep, weight].find((r) => r.error)?.error;
  if (firstError) throw firstError;

  return {
    goals: profile.data as { water_goal_ml: number; protein_goal_g: number; deficit_goal: number; bmr_kcal: number; target_weight_kg?: number | null },
    water: (water.data ?? []).reduce((s, r) => s + r.ml, 0),
    meals: (meals.data ?? []) as Meal[],
    workouts: (workouts.data ?? []) as Workout[],
    energy: energy.data,
    sleep: sleep.data as Night | null,
    weighIns: (weight.data ?? []).map((r) => ({ date: r.date as string, kg: Number(r.weight_kg) })) as WeighIn[],
  };
}

function TodaySkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Loading">
      {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-40" />)}
      <Skeleton className="h-32 md:col-span-2" />
      <Skeleton className="h-40 md:col-span-2" />
    </div>
  );
}

function Bar({ value, goal, color }: { value: number; goal: number; color: string }) {
  const pct = Math.min(100, Math.round((value / goal) * 100));
  return (
    <div className="h-2.5 rounded-full bg-surface-2 overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

type SheetState =
  | { kind: 'water' }
  | { kind: 'meal'; entry?: Meal }
  | { kind: 'workout'; entry?: Workout }
  | { kind: 'weight'; entry?: WeighIn }
  | { kind: 'sleep'; entry?: Night }
  | null;

export default function Today() {
  const qc = useQueryClient();
  const toast = useToast();
  const today = todayBeirut();
  const [params, setParams] = useSearchParams();
  const requested = params.get('d');
  // Only past days or today; anything else falls back to today.
  const day = requested && DATE_RE.test(requested) && requested < today ? requested : today;
  const isToday = day === today;
  const goTo = (d: string) => setParams(d >= today ? {} : { d }, { replace: true });

  const { data, isLoading, error } = useQuery({ queryKey: ['today', day], queryFn: () => fetchDay(day) });
  const [sheet, setSheet] = useState<SheetState>(null);
  const close = () => setSheet(null);

  const addWater = useWrite('water', async (ml: number) => {
    const { data, error } = await supabase.from('water').insert({ date: day, time: nowTimeBeirut(), ml }).select('id').single();
    if (error) throw error;
    return data.id as number;
  });
  const quickAdd = (ml: number) =>
    addWater.mutate(ml, {
      onSuccess: (id) =>
        toast(`+${ml} ml water${isToday ? '' : ` on ${dayLabel(day)}`}`, {
          label: 'Undo',
          run: async () => {
            await run(supabase.from('water').delete().eq('id', id));
            await invalidateTable(qc, 'water');
          },
        }),
    });

  const title = isToday ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : dayLabel(day);
  const navBtn = 'grid h-9 w-9 place-items-center rounded-xl border border-line bg-surface text-muted hover:text-fg disabled:opacity-30';

  const header = (
    <header className="flex items-end justify-between gap-3">
      <div>
        <p className="text-muted">{longDate(day)}</p>
        <h1 className="text-3xl md:text-4xl font-bold">{title}</h1>
      </div>
      <div className="flex items-center gap-2">
        {!isToday && (
          <button onClick={() => goTo(today)} className="rounded-xl border border-line bg-surface px-3 py-1.5 text-sm text-muted hover:text-fg">
            Today
          </button>
        )}
        <button onClick={() => goTo(addDays(day, -1))} aria-label="Previous day" className={navBtn}>
          <ChevronLeft size={18} />
        </button>
        <button onClick={() => goTo(addDays(day, 1))} disabled={isToday} aria-label="Next day" className={navBtn}>
          <ChevronRight size={18} />
        </button>
      </div>
    </header>
  );

  if (isLoading) return <div className="space-y-6">{header}<TodaySkeleton /></div>;
  if (error || !data) return <div className="space-y-6">{header}<p className="text-bad">Could not load data: {String((error as Error)?.message)}</p></div>;

  const { goals, water, meals, workouts, energy, sleep, weighIns } = data;
  const eaten = meals.reduce((s, m) => s + m.calories, 0);
  const protein = Math.round(meals.reduce((s, m) => s + Number(m.protein_g ?? 0), 0));
  const workoutKcal = workouts.reduce((s, w) => s + (w.calories ?? 0), 0);
  const synced = !!energy;
  const burned = synced ? (energy!.active_kcal ?? 0) + (energy!.resting_kcal ?? goals.bmr_kcal) : goals.bmr_kcal + workoutKcal;
  const deficit = burned - eaten;

  const [latest, previous] = weighIns;
  const weighedThisDay = latest?.date === day;
  const weightChange = latest && previous ? latest.kg - previous.kg : null;
  const target = goals.target_weight_kg == null ? null : Number(goals.target_weight_kg);
  const toGo = latest && target != null ? Math.abs(latest.kg - target) : null;

  return (
    <div className="space-y-6">
      {header}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="WATER" to="/water">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-3xl font-bold">{water} <span className="text-base text-muted">/ {goals.water_goal_ml} ml</span></span>
            <span>{water >= goals.water_goal_ml ? '✅' : ''}</span>
          </div>
          <Bar value={water} goal={goals.water_goal_ml} color="bg-water" />
          <div className="flex gap-2 mt-4">
            {[250, 500, 1000].map((ml) => (
              <button
                key={ml}
                onClick={() => quickAdd(ml)}
                disabled={addWater.isPending}
                className="flex-1 rounded-xl border border-water/40 bg-water/10 py-2 font-semibold hover:bg-water/20 disabled:opacity-50"
              >
                +{ml >= 1000 ? '1L' : `${ml}`}
              </button>
            ))}
            <button
              onClick={() => setSheet({ kind: 'water' })}
              aria-label="Custom amount"
              className="rounded-xl border border-water/40 bg-water/10 px-3 hover:bg-water/20"
            >
              <Plus size={18} />
            </button>
          </div>
          {addWater.error && <p className="mt-2 text-sm text-bad">{(addWater.error as Error).message}</p>}
        </Card>

        <Card title="CALORIES" to="/food">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div><div className="text-2xl font-bold">{eaten}</div><div className="text-xs text-muted">eaten</div></div>
            <div><div className="text-2xl font-bold">{burned}</div><div className="text-xs text-muted">burned{synced ? '' : ' (est.)'}</div></div>
            <div>
              <div className={`text-2xl font-bold ${deficit > 750 ? 'text-warn' : deficit >= goals.deficit_goal ? 'text-good' : 'text-fg'}`}>{deficit}</div>
              <div className="text-xs text-muted">deficit (goal {goals.deficit_goal})</div>
            </div>
          </div>
          {!synced && (
            <p className="text-xs text-faint mt-3">
              {isToday ? 'Burned is an estimate until the Apple Watch sync at 23:45.' : 'No Apple Watch data for this day: burned is an estimate.'}
            </p>
          )}
        </Card>

        <Card title="PROTEIN" to="/food">
          <div className="text-3xl font-bold mb-3">{protein} <span className="text-base text-muted">/ {goals.protein_goal_g} g</span></div>
          <Bar value={protein} goal={goals.protein_goal_g} color="bg-protein" />
        </Card>

        <Card
          title={isToday ? "LAST NIGHT'S SLEEP" : 'SLEEP'}
          to="/sleep"
          right={<AddButton label={sleep ? 'Edit' : 'Log'} onClick={() => setSheet({ kind: 'sleep', entry: sleep ?? undefined })} />}
        >
          {sleep ? (
            <>
              <div className="text-3xl font-bold">{formatMinutes(sleep.sleep_minutes)}</div>
              {(sleep.bed_time || sleep.wake_time) && <p className="text-muted mt-1">{shortTime(sleep.bed_time) || '–'} → {shortTime(sleep.wake_time) || '–'}</p>}
            </>
          ) : (
            <p className="text-muted">{isToday ? 'Not synced yet' : 'No sleep data'}</p>
          )}
        </Card>

        <Card
          title="WEIGHT"
          to="/weight"
          right={
            <AddButton
              label={weighedThisDay ? 'Edit' : 'Log'}
              onClick={() => setSheet({ kind: 'weight', entry: weighedThisDay ? latest : undefined })}
            />
          }
        >
          {latest ? (
            <>
              <div className="text-3xl font-bold">
                {latest.kg} <span className="text-base text-muted">kg</span>
                {weightChange != null && (
                  <span className={`ml-2 text-sm font-semibold ${weightChange <= 0 ? 'text-good' : 'text-warn'}`}>
                    {weightChange > 0 ? '+' : ''}{weightChange.toFixed(1)}
                  </span>
                )}
              </div>
              {toGo != null && (
                <p className="mt-1 text-sm font-medium">{toGo < 0.05 ? 'Target reached' : `${toGo.toFixed(1)} kg to go`} <span className="text-faint">· target {target}</span></p>
              )}
              <p className="text-muted mt-1">{weighedThisDay ? (isToday ? 'Weighed in today' : 'Weighed in this day') : `Last weigh-in ${dayLabel(latest.date)}`}</p>
            </>
          ) : (
            <p className="text-muted">No weigh-ins yet</p>
          )}
        </Card>
      </div>

      <Card title="WORKOUTS" to="/workouts" right={<AddButton onClick={() => setSheet({ kind: 'workout' })} />}>
        {workouts.length === 0 ? (
          <p className="text-muted">No workouts {isToday ? 'yet today' : 'this day'}</p>
        ) : (
          <ul className="divide-y divide-line">
            {workouts.map((w) => (
              <li key={w.id}>
                <button onClick={() => setSheet({ kind: 'workout', entry: w })} className={`${rowButton} py-2 flex justify-between gap-4`}>
                <span className="capitalize">{w.type}</span>
                <span className="text-muted text-right">
                  {[`${Number(w.duration_min)} min`, w.distance_km && `${Number(w.distance_km)} km`, formatPace(w.pace_sec_per_km) && `${formatPace(w.pace_sec_per_km)} /km`, w.calories && `${w.calories} kcal`]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="MEALS" to="/food" right={<AddButton onClick={() => setSheet({ kind: 'meal' })} />}>
        {meals.length === 0 ? (
          <p className="text-muted">No meals logged {isToday ? 'yet' : 'this day'}</p>
        ) : (
          <ul className="divide-y divide-line">
            {meals.map((m) => (
              <li key={m.id}>
                <button onClick={() => setSheet({ kind: 'meal', entry: m })} className={`${rowButton} py-2 flex justify-between gap-4`}>
                <span><span className="text-faint mr-3">{shortTime(m.time)}</span>{m.food}</span>
                <span className="text-muted whitespace-nowrap">{m.calories} kcal · {Number(m.protein_g ?? 0)} g</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {sheet?.kind === 'water' && <WaterForm defaultDate={day} onClose={close} />}
      {sheet?.kind === 'meal' && <MealForm entry={sheet.entry} defaultDate={day} onClose={close} />}
      {sheet?.kind === 'workout' && <WorkoutForm entry={sheet.entry} defaultDate={day} onClose={close} />}
      {sheet?.kind === 'weight' && <WeightForm entry={sheet.entry} defaultDate={day} onClose={close} />}
      {sheet?.kind === 'sleep' && <SleepForm entry={sheet.entry} defaultDate={day} onClose={close} />}
    </div>
  );
}
