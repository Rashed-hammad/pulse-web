import { useState, type ChangeEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { nowTimeBeirut, shortTime, todayBeirut } from '../lib/dates';
import { errorText, invalidateTable, run, useWrite, type Table } from '../hooks/useWrite';
import { Field, FormSheet, inputClass } from './Sheet';
import { useToast } from './Toast';

export type WaterEntry = { id: number; date: string; time: string | null; ml: number };
export type Meal = { id: number; date: string; time: string | null; food: string; calories: number; protein_g: number | null };
export type Workout = {
  id: number; date: string; type: string; duration_min: number; distance_km: number | null;
  calories: number | null; pace_sec_per_km?: number | null; notes: string | null;
};
export type WeighIn = { date: string; kg: number };
export type Night = { date: string; bed_time: string | null; wake_time: string | null; sleep_minutes: number };

type FormProps<T> = { entry?: T; defaultDate?: string; onClose: () => void };

/** Form state as strings, with a change-handler factory. */
function useFields<K extends string>(initial: Record<K, string>) {
  const [f, setF] = useState(initial);
  const set = (k: K, v: string) => setF((p) => ({ ...p, [k]: v }));
  const bind = (k: K) => ({
    value: f[k],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value),
  });
  return { f, bind, set };
}

/** "" → null, otherwise Number (NaN for junk). */
const num = (s: string) => (s.trim() === '' ? null : Number(s));
const str = (n: number | null | undefined) => (n == null ? '' : String(Number(n)));
const isPos = (n: number | null): n is number => n != null && Number.isFinite(n) && n > 0;
const isOptNonNeg = (n: number | null) => n == null || (Number.isFinite(n) && n >= 0);

/** Runs client-side checks, then the mutation; closes and shows a toast on success. */
function useSubmit<V>(mutate: (v: V, o: { onSuccess: () => void }) => void, onClose: () => void, savedMessage: string) {
  const toast = useToast();
  const [invalid, setInvalid] = useState<string | null>(null);
  const submit = (problem: string | null, build: () => V) => {
    setInvalid(problem);
    if (!problem) mutate(build(), { onSuccess: () => { onClose(); toast(savedMessage); } });
  };
  return { invalid, submit };
}

/**
 * Delete now, then offer Undo for 5 s. Undo re-inserts the original row (as a new row for tables with ids).
 * The Undo closure only uses the QueryClient, so it still works after the sheet has closed.
 */
function useDeleteWithUndo(table: Table, label: string, remove: () => Promise<void>, restore: () => Promise<void>, onClose: () => void) {
  const qc = useQueryClient();
  const toast = useToast();
  const m = useWrite<void>(table, remove);
  const trigger = () =>
    m.mutate(undefined, {
      onSuccess: () => {
        onClose();
        toast(`${label} deleted`, {
          label: 'Undo',
          run: async () => {
            await restore();
            await invalidateTable(qc, table);
            toast(`${label} restored`);
          },
        });
      },
    });
  return { run: trigger, isPending: m.isPending, error: m.error };
}

// ── Water ────────────────────────────────────────────────────────────────

export function WaterForm({ entry, defaultDate, onClose }: FormProps<WaterEntry>) {
  const { f, bind, set } = useFields({
    date: entry?.date ?? defaultDate ?? todayBeirut(),
    time: entry ? shortTime(entry.time) : nowTimeBeirut(),
    ml: entry ? String(entry.ml) : '',
  });
  type V = { date: string; time: string | null; ml: number };
  const save = useWrite<V>('water', (v) => run(entry ? supabase.from('water').update(v).eq('id', entry.id) : supabase.from('water').insert(v)));
  const del = useDeleteWithUndo('water', 'Water',
    () => run(supabase.from('water').delete().eq('id', entry!.id)),
    () => run(supabase.from('water').insert({ date: entry!.date, time: entry!.time, ml: entry!.ml })),
    onClose);
  const { invalid, submit } = useSubmit(save.mutate, onClose, entry ? 'Water updated' : `+${f.ml} ml added`);

  const ml = num(f.ml);
  return (
    <FormSheet
      title={entry ? 'Edit water' : 'Add water'}
      onClose={onClose}
      saving={save.isPending}
      error={invalid ?? errorText(save.error ?? del.error)}
      onSubmit={() => submit(
        !f.date ? 'Pick a date.' : !isPos(ml) || !Number.isInteger(ml) ? 'Amount must be a whole number above 0.' : null,
        () => ({ date: f.date, time: f.time || null, ml: ml! }),
      )}
      onDelete={entry && del.run}
      deleting={del.isPending}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" required {...bind('date')} />
        <Field label="Time" type="time" {...bind('time')} />
      </div>
      <Field label="Amount (ml)" type="number" inputMode="numeric" min={1} step={1} required autoFocus={!entry} {...bind('ml')} />
      <div className="flex gap-2">
        {[250, 330, 500, 1000].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => set('ml', String(v))}
            className="flex-1 rounded-lg border border-water/40 bg-water/10 py-1.5 text-sm hover:bg-water/20"
          >
            {v >= 1000 ? '1L' : v}
          </button>
        ))}
      </div>
    </FormSheet>
  );
}

// ── Meals ────────────────────────────────────────────────────────────────

export function MealForm({ entry, defaultDate, onClose }: FormProps<Meal>) {
  const { f, bind } = useFields({
    date: entry?.date ?? defaultDate ?? todayBeirut(),
    time: entry ? shortTime(entry.time) : nowTimeBeirut(),
    food: entry?.food ?? '',
    calories: entry ? String(entry.calories) : '',
    protein: str(entry?.protein_g),
  });
  type V = { date: string; time: string | null; food: string; calories: number; protein_g: number | null };
  const save = useWrite<V>('meals', (v) => run(entry ? supabase.from('meals').update(v).eq('id', entry.id) : supabase.from('meals').insert(v)));
  const del = useDeleteWithUndo('meals', 'Meal',
    () => run(supabase.from('meals').delete().eq('id', entry!.id)),
    () => run(supabase.from('meals').insert({ date: entry!.date, time: entry!.time, food: entry!.food, calories: entry!.calories, protein_g: entry!.protein_g })),
    onClose);
  const { invalid, submit } = useSubmit(save.mutate, onClose, entry ? 'Meal updated' : 'Meal added');

  const kcal = num(f.calories);
  const protein = num(f.protein);
  return (
    <FormSheet
      title={entry ? 'Edit meal' : 'Add meal'}
      onClose={onClose}
      saving={save.isPending}
      error={invalid ?? errorText(save.error ?? del.error)}
      onSubmit={() => submit(
        !f.date ? 'Pick a date.'
          : !f.food.trim() ? 'Describe the food.'
          : kcal == null || !Number.isInteger(kcal) || kcal < 0 ? 'Calories must be a whole number.'
          : !isOptNonNeg(protein) ? 'Protein must be 0 or more.'
          : null,
        () => ({ date: f.date, time: f.time || null, food: f.food.trim(), calories: kcal!, protein_g: protein == null ? null : Math.round(protein * 10) / 10 }),
      )}
      onDelete={entry && del.run}
      deleting={del.isPending}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" required {...bind('date')} />
        <Field label="Time" type="time" {...bind('time')} />
      </div>
      <Field label="Food" required autoFocus={!entry} placeholder="Chicken shawarma, 1 wrap" {...bind('food')} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calories" type="number" inputMode="numeric" min={0} step={1} required {...bind('calories')} />
        <Field label="Protein (g)" type="number" inputMode="decimal" min={0} step={0.1} {...bind('protein')} />
      </div>
    </FormSheet>
  );
}

// ── Workouts ─────────────────────────────────────────────────────────────

const WORKOUT_TYPES = ['run', 'walk', 'gym', 'cycling', 'swim', 'hiit', 'football', 'yoga'];

export function WorkoutForm({ entry, defaultDate, onClose }: FormProps<Workout>) {
  const { f, bind } = useFields({
    date: entry?.date ?? defaultDate ?? todayBeirut(),
    type: entry?.type ?? '',
    duration: str(entry?.duration_min),
    distance: str(entry?.distance_km),
    calories: str(entry?.calories),
    notes: entry?.notes ?? '',
  });
  // pace_sec_per_km is generated by the database: never send it.
  type V = { date: string; type: string; duration_min: number; distance_km: number | null; calories: number | null; notes: string | null };
  const save = useWrite<V>('workouts', (v) => run(entry ? supabase.from('workouts').update(v).eq('id', entry.id) : supabase.from('workouts').insert(v)));
  const del = useDeleteWithUndo('workouts', 'Workout',
    () => run(supabase.from('workouts').delete().eq('id', entry!.id)),
    () => run(supabase.from('workouts').insert({
      date: entry!.date, type: entry!.type, duration_min: entry!.duration_min, distance_km: entry!.distance_km,
      calories: entry!.calories, notes: entry!.notes,
    })),
    onClose);
  const { invalid, submit } = useSubmit(save.mutate, onClose, entry ? 'Workout updated' : 'Workout added');

  const duration = num(f.duration);
  const distance = num(f.distance);
  const kcal = num(f.calories);
  return (
    <FormSheet
      title={entry ? 'Edit workout' : 'Add workout'}
      onClose={onClose}
      saving={save.isPending}
      error={invalid ?? errorText(save.error ?? del.error)}
      onSubmit={() => submit(
        !f.date ? 'Pick a date.'
          : !f.type.trim() ? 'Enter a type.'
          : !isPos(duration) ? 'Duration must be above 0.'
          : distance != null && !isPos(distance) ? 'Distance must be above 0 (or leave it empty).'
          : !isOptNonNeg(kcal) || (kcal != null && !Number.isInteger(kcal)) ? 'Calories must be a whole number.'
          : null,
        () => ({
          date: f.date,
          type: f.type.trim().toLowerCase(),
          duration_min: Math.round(duration! * 10) / 10,
          distance_km: distance == null ? null : Math.round(distance * 100) / 100,
          calories: kcal,
          notes: f.notes.trim() || null,
        }),
      )}
      onDelete={entry && del.run}
      deleting={del.isPending}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" required {...bind('date')} />
        <Field label="Type" required list="workout-types" autoCapitalize="none" autoFocus={!entry} {...bind('type')} />
        <datalist id="workout-types">
          {WORKOUT_TYPES.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Minutes" type="number" inputMode="decimal" min={0.1} step={0.1} required {...bind('duration')} />
        <Field label="Km" type="number" inputMode="decimal" min={0} step={0.01} {...bind('distance')} />
        <Field label="Kcal" type="number" inputMode="numeric" min={0} step={1} {...bind('calories')} />
      </div>
      <label className="block">
        <span className="mb-1 block text-xs text-muted">Notes</span>
        <textarea rows={2} className={`${inputClass} resize-none`} {...bind('notes')} />
      </label>
      <p className="text-xs text-faint">Pace is calculated from minutes and km.</p>
    </FormSheet>
  );
}

// ── Weight ───────────────────────────────────────────────────────────────

export function WeightForm({ entry, defaultDate, onClose }: FormProps<WeighIn>) {
  const { f, bind } = useFields({
    date: entry?.date ?? defaultDate ?? todayBeirut(),
    kg: entry ? String(entry.kg) : '',
  });
  type V = { date: string; weight_kg: number };
  // One row per day: upsert on (user_id, date). If the date was changed, remove the old day's row.
  const save = useWrite<V>('weight', async (v) => {
    await run(supabase.from('weight').upsert(v, { onConflict: 'user_id,date' }));
    if (entry && entry.date !== v.date) await run(supabase.from('weight').delete().eq('date', entry.date));
  });
  const del = useDeleteWithUndo('weight', 'Weigh-in',
    () => run(supabase.from('weight').delete().eq('date', entry!.date)),
    () => run(supabase.from('weight').upsert({ date: entry!.date, weight_kg: entry!.kg }, { onConflict: 'user_id,date' })),
    onClose);
  const { invalid, submit } = useSubmit(save.mutate, onClose, entry ? 'Weigh-in updated' : 'Weigh-in saved');

  const kg = num(f.kg);
  return (
    <FormSheet
      title={entry ? 'Edit weigh-in' : 'Add weigh-in'}
      onClose={onClose}
      saving={save.isPending}
      error={invalid ?? errorText(save.error ?? del.error)}
      onSubmit={() => submit(
        !f.date ? 'Pick a date.' : !isPos(kg) || kg > 400 ? 'Enter a weight in kg.' : null,
        () => ({ date: f.date, weight_kg: Math.round(kg! * 100) / 100 }),
      )}
      onDelete={entry && del.run}
      deleting={del.isPending}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" required {...bind('date')} />
        <Field label="Weight (kg)" type="number" inputMode="decimal" min={1} step={0.01} required autoFocus={!entry} {...bind('kg')} />
      </div>
      <p className="text-xs text-faint">One weigh-in per day: saving replaces any existing one on that date.</p>
    </FormSheet>
  );
}

// ── Sleep ────────────────────────────────────────────────────────────────

/** Minutes from bed to wake, crossing midnight when wake is earlier than bed. */
function minutesBetween(bed: string, wake: string): number | null {
  if (!bed || !wake) return null;
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  const d = wh * 60 + wm - (bh * 60 + bm);
  return d <= 0 ? d + 1440 : d;
}

export function SleepForm({ entry, defaultDate, onClose }: FormProps<Night>) {
  const { f, bind, set } = useFields({
    date: entry?.date ?? defaultDate ?? todayBeirut(),
    bed: shortTime(entry?.bed_time),
    wake: shortTime(entry?.wake_time),
    hours: entry ? String(Math.floor(entry.sleep_minutes / 60)) : '',
    mins: entry ? String(entry.sleep_minutes % 60) : '',
  });
  // Changing bed/wake time recalculates the duration; the duration can still be adjusted by hand afterwards.
  const setTime = (k: 'bed' | 'wake') => (e: ChangeEvent<HTMLInputElement>) => {
    set(k, e.target.value);
    const m = minutesBetween(k === 'bed' ? e.target.value : f.bed, k === 'wake' ? e.target.value : f.wake);
    if (m != null) { set('hours', String(Math.floor(m / 60))); set('mins', String(m % 60)); }
  };

  type V = { date: string; bed_time: string | null; wake_time: string | null; sleep_minutes: number };
  // One row per night: upsert on (user_id, date). If the date was changed, remove the old row.
  const save = useWrite<V>('sleep', async (v) => {
    await run(supabase.from('sleep').upsert(v, { onConflict: 'user_id,date' }));
    if (entry && entry.date !== v.date) await run(supabase.from('sleep').delete().eq('date', entry.date));
  });
  const del = useDeleteWithUndo('sleep', 'Sleep',
    () => run(supabase.from('sleep').delete().eq('date', entry!.date)),
    () => run(supabase.from('sleep').upsert(
      { date: entry!.date, bed_time: entry!.bed_time, wake_time: entry!.wake_time, sleep_minutes: entry!.sleep_minutes },
      { onConflict: 'user_id,date' },
    )),
    onClose);
  const { invalid, submit } = useSubmit(save.mutate, onClose, entry ? 'Sleep updated' : 'Sleep saved');

  const h = num(f.hours) ?? 0;
  const m = num(f.mins) ?? 0;
  const total = Math.round(h * 60 + m);
  const timeInput = (k: 'bed' | 'wake') => ({ value: f[k], onChange: setTime(k) });
  return (
    <FormSheet
      title={entry ? 'Edit sleep' : 'Add sleep'}
      onClose={onClose}
      saving={save.isPending}
      error={invalid ?? errorText(save.error ?? del.error)}
      onSubmit={() => submit(
        !f.date ? 'Pick a date.'
          : !Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0 || m >= 60 ? 'Enter hours and minutes (0–59).'
          : total <= 0 || total > 1440 ? 'Duration must be between 1 min and 24 h.'
          : null,
        () => ({ date: f.date, bed_time: f.bed || null, wake_time: f.wake || null, sleep_minutes: total }),
      )}
      onDelete={entry && del.run}
      deleting={del.isPending}
    >
      <Field label="Woke up on" type="date" required {...bind('date')} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bedtime" type="time" {...timeInput('bed')} />
        <Field label="Wake-up" type="time" {...timeInput('wake')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Hours slept" type="number" inputMode="numeric" min={0} max={24} step={1} required {...bind('hours')} />
        <Field label="Minutes" type="number" inputMode="numeric" min={0} max={59} step={1} {...bind('mins')} />
      </div>
      <p className="text-xs text-faint">Duration fills in from the times; adjust it if you were awake in between. One entry per night.</p>
    </FormSheet>
  );
}
