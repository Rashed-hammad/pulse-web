import { useState, type FormEvent } from 'react';
import { Check, LogOut } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { errorText, run, useWrite } from '../hooks/useWrite';
import { useProfile, type Profile } from '../hooks/useProfile';
import { Field } from '../components/Sheet';
import { useTheme } from '../theme/ThemeProvider';
import { palettes, type ThemeName } from '../theme/palettes';
import { Card, PageHeader, Skeleton } from '../components/ui';

const THEMES: { id: ThemeName; name: string; hint: string }[] = [
  { id: 'dark', name: 'Midnight lime', hint: 'Dark' },
  { id: 'light', name: 'Arctic light', hint: 'Light' },
];

type GoalKey = Exclude<keyof Profile, 'id'>;
type GoalField = {
  key: GoalKey; label: string; hint: string; min: number; max: number; step: number;
  decimals: number;   // 0 = whole numbers only
  scale?: number;     // stored value = typed value × scale (hours → minutes)
  optional?: boolean; // empty = null
};

const DAILY: GoalField[] = [
  { key: 'water_goal_ml', label: 'Water (ml)', hint: 'per day', min: 500, max: 10000, step: 1, decimals: 0 },
  { key: 'protein_goal_g', label: 'Protein (g)', hint: 'per day', min: 10, max: 500, step: 1, decimals: 0 },
  { key: 'deficit_goal', label: 'Deficit (kcal)', hint: 'above 750 shows a warning', min: 0, max: 2000, step: 1, decimals: 0 },
  { key: 'bmr_kcal', label: 'BMR (kcal)', hint: 'used for the burned estimate', min: 800, max: 4000, step: 1, decimals: 0 },
];
const BODY: GoalField[] = [
  { key: 'target_weight_kg', label: 'Target weight (kg)', hint: 'empty = no target', min: 30, max: 300, step: 0.1, decimals: 1, optional: true },
  { key: 'height_cm', label: 'Height (cm)', hint: 'for BMI', min: 100, max: 250, step: 1, decimals: 0 },
  { key: 'sleep_goal_min', label: 'Sleep goal (h)', hint: 'per night, e.g. 7.5', min: 4, max: 12, step: 0.25, decimals: 2, scale: 60 },
];
const FIELDS = [...DAILY, ...BODY];

const toInput = (g: GoalField, v: number | null) => (v == null ? '' : String(+(v / (g.scale ?? 1)).toFixed(g.decimals)));

function GoalsForm({ profile }: { profile: Profile }) {
  const initial = Object.fromEntries(FIELDS.map((g) => [g.key, toInput(g, profile[g.key])])) as Record<GoalKey, string>;
  const [f, setF] = useState(initial);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = useWrite<Partial<Profile>>('users', (v) => run(supabase.from('users').update(v).eq('id', profile.id)));
  const dirty = FIELDS.some((g) => f[g.key] !== initial[g.key]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const bad = FIELDS.find((g) => {
      const raw = f[g.key].trim();
      if (!raw) return !g.optional;
      const n = Number(raw);
      return !Number.isFinite(n) || n < g.min || n > g.max || (g.decimals === 0 && !Number.isInteger(n));
    });
    setInvalid(bad ? `${bad.label}: ${bad.decimals === 0 ? 'whole number' : 'number'} between ${bad.min} and ${bad.max}.` : null);
    if (bad) return;
    const v = Object.fromEntries(FIELDS.map((g) => {
      const raw = f[g.key].trim();
      if (!raw) return [g.key, null];
      const n = Number(raw) * (g.scale ?? 1);
      return [g.key, g.scale ? Math.round(n) : +n.toFixed(g.decimals)];
    })) as Partial<Profile>;
    save.mutate(v, { onSuccess: () => setSaved(true) });
  }

  const err = errorText(save.error);
  const fields = (list: GoalField[]) => (
    <div className="grid grid-cols-2 gap-3">
      {list.map((g) => (
        <Field
          key={g.key} label={g.label} hint={g.hint} type="number" inputMode={g.decimals ? 'decimal' : 'numeric'}
          min={g.min} max={g.max} step={g.step} required={!g.optional}
          value={f[g.key]}
          onChange={(e) => { setF((p) => ({ ...p, [g.key]: e.target.value })); setSaved(false); }}
        />
      ))}
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      {fields(DAILY)}
      <p className="pt-2 text-xs font-semibold tracking-widest text-muted">BODY & SLEEP</p>
      {fields(BODY)}
      {(invalid || err) && (
        <p className="text-sm text-bad">
          {invalid ?? (/column|schema cache/i.test(err!) ? 'Run supabase/sql/2026-12-07_profile_body_goals.sql in Supabase first.' : err)}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          disabled={save.isPending || !dirty}
          className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-on-accent hover:opacity-90 disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : 'Save goals'}
        </button>
        {saved && !dirty && <span className="flex items-center gap-1 text-sm text-good"><Check size={16} /> Saved</span>}
      </div>
    </form>
  );
}

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const profile = useProfile();

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" />

      <Card title="APPEARANCE">
        <div className="grid gap-3 sm:grid-cols-2">
          {THEMES.map((t) => {
            const p = palettes[t.id];
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTheme(t.id)}
                className={`rounded-xl border-2 p-3 text-left transition ${active ? 'border-accent' : 'border-line hover:border-faint'}`}
              >
                {/* Mini preview drawn in that theme's own colors */}
                <div className="rounded-lg p-3" style={{ background: p.bg }}>
                  <div className="rounded-md p-2.5" style={{ background: p.surface, border: `1px solid ${p.line}` }}>
                    <div className="h-1.5 w-10 rounded-full" style={{ background: p.accent }} />
                    <div className="mt-2 h-1.5 rounded-full" style={{ background: p.line }}>
                      <div className="h-full w-3/5 rounded-full" style={{ background: p.water }} />
                    </div>
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    {[p.water, p.food, p.protein, p.sleep].map((c) => (
                      <span key={c} className="h-3 w-3 rounded" style={{ background: c }} />
                    ))}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-xs text-muted">{t.hint}</p>
                  </div>
                  {active && <Check size={18} className="text-accent" />}
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title="GOALS">
        {profile.isLoading && <Skeleton className="h-44" />}
        {profile.error && <p className="text-sm text-bad">Could not load goals: {errorText(profile.error)}</p>}
        {profile.data && <GoalsForm profile={profile.data} />}
      </Card>

      <button
        onClick={() => supabase.auth.signOut()}
        className="flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-muted hover:text-fg md:hidden"
      >
        <LogOut size={16} /> Sign out
      </button>
    </div>
  );
}
