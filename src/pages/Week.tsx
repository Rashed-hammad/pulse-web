import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { addDays, datesBetween, formatMinutes, mondayOf, shortDate, todayBeirut } from '../lib/dates';
import { Card, Delta, Empty, PageHeader, Stat, Status } from '../components/ui';
import { useProfile, type Profile } from '../hooks/useProfile';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type WeekData = {
  water: { date: string; ml: number }[];
  meals: { date: string; calories: number; protein_g: number | null }[];
  workouts: { date: string; type: string; duration_min: number; distance_km: number | null; calories: number | null }[];
  energy: { date: string; active_kcal: number | null; resting_kcal: number | null }[];
  sleep: { date: string; sleep_minutes: number }[];
  weight: { date: string; kg: number }[]; // newest first, up to the week's end (includes weigh-ins before it)
};

async function fetchWeek(start: string, end: string): Promise<WeekData> {
  const [water, meals, workouts, energy, sleep, weight] = await Promise.all([
    supabase.from('water').select('date, ml').gte('date', start).lte('date', end),
    supabase.from('meals').select('date, calories, protein_g').gte('date', start).lte('date', end),
    supabase.from('workouts').select('date, type, duration_min, distance_km, calories').gte('date', start).lte('date', end),
    supabase.from('daily_energy').select('date, active_kcal, resting_kcal').gte('date', start).lte('date', end),
    supabase.from('sleep').select('date, sleep_minutes').gte('date', start).lte('date', end),
    supabase.from('weight').select('date, weight_kg').lte('date', end).order('date', { ascending: false }).limit(20),
  ]);
  const err = [water, meals, workouts, energy, sleep, weight].find((r) => r.error)?.error;
  if (err) throw err;
  return {
    water: water.data ?? [],
    meals: meals.data ?? [],
    workouts: workouts.data ?? [],
    energy: energy.data ?? [],
    sleep: sleep.data ?? [],
    weight: (weight.data ?? []).map((r) => ({ date: r.date as string, kg: Number(r.weight_kg) })),
  };
}

/** Totals for one day. */
function dayRow(d: WeekData, date: string) {
  const meals = d.meals.filter((m) => m.date === date);
  const e = d.energy.find((x) => x.date === date);
  const ws = d.workouts.filter((w) => w.date === date);
  return {
    date,
    water: d.water.filter((w) => w.date === date).reduce((s, w) => s + w.ml, 0),
    mealCount: meals.length,
    kcal: meals.reduce((s, m) => s + m.calories, 0),
    protein: Math.round(meals.reduce((s, m) => s + Number(m.protein_g ?? 0), 0)),
    burned: e ? (e.active_kcal ?? 0) + (e.resting_kcal ?? 0) : null,
    trainMin: Math.round(ws.reduce((s, w) => s + Number(w.duration_min), 0)),
    sleep: d.sleep.find((s) => s.date === date)?.sleep_minutes ?? null,
  };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null);

/** Week stats over `dates` (the elapsed days for the current week, all 7 otherwise). */
function summarize(d: WeekData, dates: string[], p: Profile) {
  const days = dates.map((date) => dayRow(d, date));
  const first = dates[0];
  const last = dates.at(-1)!;
  const ws = d.workouts.filter((w) => w.date >= first && w.date <= last);
  const ate = days.filter((x) => x.mealCount > 0);
  const watered = days.filter((x) => x.water > 0);
  const slept = days.filter((x) => x.sleep != null);
  const withDeficit = days.filter((x) => x.burned != null && x.mealCount > 0);
  const latest = d.weight.find((w) => w.date >= first && w.date <= last);
  const before = d.weight.find((w) => w.date < first);

  const byType = new Map<string, { count: number; minutes: number; km: number }>();
  for (const w of ws) {
    const t = byType.get(w.type) ?? { count: 0, minutes: 0, km: 0 };
    t.count += 1;
    t.minutes += Number(w.duration_min);
    t.km += Number(w.distance_km ?? 0);
    byType.set(w.type, t);
  }

  const kcal = avg(ate.map((x) => x.kcal));
  const protein = avg(ate.map((x) => x.protein));
  const waterL = avg(watered.map((x) => x.water / 1000));
  const sleep = avg(slept.map((x) => x.sleep!));
  const deficit = avg(withDeficit.map((x) => x.burned! - x.kcal));
  return {
    n: dates.length,
    sessions: ws.length,
    minutes: ws.reduce((s, w) => s + Number(w.duration_min), 0),
    km: ws.reduce((s, w) => s + Number(w.distance_km ?? 0), 0),
    byType: [...byType.entries()].sort((a, b) => b[1].count - a[1].count),
    kcal: kcal == null ? null : Math.round(kcal),
    protein: protein == null ? null : Math.round(protein),
    proteinHit: days.filter((x) => x.protein >= p.protein_goal_g).length,
    waterL,
    waterHit: days.filter((x) => x.water >= p.water_goal_ml).length,
    sleep: sleep == null ? null : Math.round(sleep),
    nights: slept.length,
    sleepHit: slept.filter((x) => x.sleep! >= p.sleep_goal_min).length,
    deficit: deficit == null ? null : Math.round(deficit),
    weight: latest ?? null,
    weightChange: latest && before ? latest.kg - before.kg : null,
  };
}

const minFmt = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`);
const compactSleep = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;

export default function Week() {
  const today = todayBeirut();
  const thisMonday = mondayOf(today);
  const [params, setParams] = useSearchParams();
  const requested = params.get('w');
  const start = requested && DATE_RE.test(requested) && requested < thisMonday ? mondayOf(requested) : thisMonday;
  const end = addDays(start, 6);
  const isCurrent = start === thisMonday;
  const dates = datesBetween(start, isCurrent ? today : end);
  // Previous week, cut to the same number of days so a week in progress compares fairly.
  const prevStart = addDays(start, -7);
  const prevDates = datesBetween(prevStart, addDays(prevStart, dates.length - 1));
  const goTo = (monday: string) => setParams(monday >= thisMonday ? {} : { w: monday }, { replace: true });

  const cur = useQuery({ queryKey: ['week', start], queryFn: () => fetchWeek(start, end) });
  const prev = useQuery({ queryKey: ['week', prevStart], queryFn: () => fetchWeek(prevStart, addDays(prevStart, 6)) });
  const profile = useProfile();

  const s = cur.data && profile.data ? summarize(cur.data, dates, profile.data) : null;
  const b = prev.data && profile.data ? summarize(prev.data, prevDates, profile.data) : null;
  const label = isCurrent && dates.length < 7 ? 'vs same days last wk' : 'vs last week';
  const navBtn = 'grid h-9 w-9 place-items-center rounded-xl border border-line bg-surface text-muted hover:text-fg disabled:opacity-30';

  return (
    <div className="space-y-6">
      <PageHeader title={isCurrent ? 'This week' : 'Week'} subtitle={`${shortDate(start)} – ${shortDate(end)}`}>
        <div className="flex items-center gap-2">
          {!isCurrent && (
            <button onClick={() => goTo(thisMonday)} className="rounded-xl border border-line bg-surface px-3 py-1.5 text-sm text-muted hover:text-fg">
              This week
            </button>
          )}
          <button onClick={() => goTo(addDays(start, -7))} aria-label="Previous week" className={navBtn}>
            <ChevronLeft size={18} />
          </button>
          <button onClick={() => goTo(addDays(start, 7))} disabled={isCurrent} aria-label="Next week" className={navBtn}>
            <ChevronRight size={18} />
          </button>
        </div>
      </PageHeader>
      <Status loading={cur.isLoading || profile.isLoading} error={cur.error ?? profile.error} />

      {s && cur.data && profile.data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Workouts" value={s.sessions} hint={`${minFmt(s.minutes)} · ${s.km.toFixed(1)} km`}
              delta={<Delta now={s.sessions} prev={b?.sessions} days={7} label={label} />} />
            <Stat label="Avg eaten" value={s.kcal == null ? '–' : `${s.kcal.toLocaleString()} kcal`}
              hint={s.deficit != null ? `avg deficit ${s.deficit} (goal ${profile.data.deficit_goal})` : 'per logged day'}
              delta={<Delta now={s.kcal} prev={b?.kcal} days={7} unit=" kcal" better="down" label={label} />} />
            <Stat label="Avg protein" value={s.protein == null ? '–' : `${s.protein} g`} hint={`goal hit ${s.proteinHit}/${s.n} days`}
              delta={<Delta now={s.protein} prev={b?.protein} days={7} unit=" g" label={label} />} />
            <Stat label="Avg water" value={s.waterL == null ? '–' : `${s.waterL.toFixed(1)} L`} hint={`goal hit ${s.waterHit}/${s.n} days`}
              delta={<Delta now={s.waterL} prev={b?.waterL} days={7} unit=" L" digits={1} label={label} />} />
            <Stat label="Avg sleep" value={formatMinutes(s.sleep) ?? '–'} hint={`${s.sleepHit}/${s.nights} nights ≥ goal`}
              delta={<Delta now={s.sleep} prev={b?.sleep} days={7} format={minFmt} label={label} />} />
            <Stat label="Weight" value={s.weight ? `${s.weight.kg} kg` : '–'}
              hint={s.weight ? (s.weightChange == null ? shortDate(s.weight.date) : `${s.weightChange > 0 ? '+' : ''}${s.weightChange.toFixed(1)} kg vs last weigh-in`) : 'no weigh-in this week'} />
          </div>

          <Card title="DAY BY DAY">
            <div className="grid grid-cols-[3.75rem_repeat(5,minmax(0,1fr))] gap-x-2 text-sm tabular-nums">
              {['', 'Water', 'Kcal', 'Protein', 'Train', 'Sleep'].map((h) => (
                <span key={h} className="pb-2 text-right text-xs text-faint first:text-left">{h}</span>
              ))}
              {datesBetween(start, end).map((date) => {
                const future = date > today;
                const r = dayRow(cur.data!, date);
                const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
                const cell = 'border-t border-line py-2 text-right';
                const dash = <span className="text-faint">–</span>;
                return future ? (
                  <div key={date} className="contents text-faint">
                    <span className="border-t border-line py-2">{weekday} {Number(date.slice(8))}</span>
                    {[0, 1, 2, 3, 4].map((i) => <span key={i} className={cell}>·</span>)}
                  </div>
                ) : (
                  <Link key={date} to={date === today ? '/' : `/?d=${date}`} className="contents hover:[&>span]:bg-surface-2">
                    <span className="border-t border-line py-2 font-medium">{weekday} {Number(date.slice(8))}</span>
                    <span className={`${cell} ${r.water >= profile.data!.water_goal_ml ? 'text-good' : ''}`}>{r.water ? (r.water / 1000).toFixed(1) : dash}</span>
                    <span className={cell}>{r.mealCount ? r.kcal.toLocaleString() : dash}</span>
                    <span className={`${cell} ${r.protein >= profile.data!.protein_goal_g ? 'text-good' : ''}`}>{r.mealCount ? `${r.protein}g` : dash}</span>
                    <span className={cell}>{r.trainMin ? `${r.trainMin}′` : dash}</span>
                    <span className={`${cell} ${r.sleep != null && r.sleep >= profile.data!.sleep_goal_min ? 'text-good' : ''}`}>{r.sleep != null ? compactSleep(r.sleep) : dash}</span>
                  </Link>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-faint">Green = goal reached. Tap a day to open it.</p>
          </Card>

          <Card title="WORKOUTS BY TYPE" to="/workouts">
            {s.byType.length === 0 ? <Empty>No workouts this week.</Empty> : (
              <ul className="divide-y divide-line">
                {s.byType.map(([type, t]) => (
                  <li key={type} className="flex justify-between gap-3 py-2 text-sm">
                    <span className="capitalize">{type} <span className="text-faint">× {t.count}</span></span>
                    <span className="text-muted">{minFmt(t.minutes)}{t.km ? ` · ${t.km.toFixed(1)} km` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
