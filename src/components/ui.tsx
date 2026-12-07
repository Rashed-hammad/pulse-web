import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';

/** `to` turns the title into a link to that page. */
export function Card({ title, children, right, to }: { title: string; children: ReactNode; right?: ReactNode; to?: string }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-widest text-accent">
          {to ? (
            <Link to={to} className="-m-1 inline-flex items-center gap-0.5 rounded p-1 hover:opacity-80">
              {title} <ChevronRight size={14} />
            </Link>
          ) : title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        {subtitle && <p className="text-muted">{subtitle}</p>}
        <h1 className="text-3xl md:text-4xl font-bold">{title}</h1>
      </div>
      {children}
    </header>
  );
}

export function Stat({ label, value, hint, delta }: { label: string; value: ReactNode; hint?: ReactNode; delta?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-faint">{hint}</p>}
      {delta && <p className="mt-0.5 text-xs">{delta}</p>}
    </div>
  );
}

/**
 * Change vs the previous period: "↑ 12 g vs prev 7d". Hidden when there is nothing to compare.
 * `better` colors it: 'up' = increase is good, 'down' = decrease is good, null = neutral.
 */
export function Delta({ now, prev, days, unit = '', digits = 0, better = 'up', format, label }: {
  now: number | null | undefined; prev: number | null | undefined; days: number;
  unit?: string; digits?: number; better?: 'up' | 'down' | null; format?: (abs: number) => string; label?: string;
}) {
  if (now == null || prev == null) return null;
  const diff = now - prev;
  const shown = format ? format(Math.abs(diff)) : `${Math.abs(diff).toFixed(digits)}${unit}`;
  const zero = Number(Math.abs(diff).toFixed(digits)) === 0;
  const good = better === 'up' ? diff > 0 : better === 'down' ? diff < 0 : null;
  const color = zero || good === null ? 'text-faint' : good ? 'text-good' : 'text-warn';
  return (
    <span className={color}>
      {zero ? '= same' : `${diff > 0 ? '↑' : '↓'} ${shown}`} <span className="text-faint">{label ?? `vs prev ${days}d`}</span>
    </span>
  );
}

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

export function RangeTabs({ value, onChange }: { value: RangeDays; onChange: (v: RangeDays) => void }) {
  return (
    <div className="flex rounded-xl border border-line bg-surface p-1 text-sm">
      {RANGES.map((r) => (
        <button
          key={r}
          onClick={() => onChange(r)}
          className={`rounded-lg px-3 py-1.5 transition ${value === r ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg'}`}
        >
          {r}d
        </button>
      ))}
    </div>
  );
}

/** Small pill button for a Card's `right` slot. */
export function AddButton({ onClick, label = 'Add' }: { onClick: () => void; label?: string }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1 text-sm font-semibold text-fg hover:bg-accent/25"
    >
      <Plus size={15} /> {label}
    </button>
  );
}

/** Tappable list row (opens the edit sheet). */
export const rowButton = '-mx-2 w-[calc(100%+1rem)] rounded-lg px-2 text-left transition hover:bg-surface-2';

/** Shows the first `step` items; `more()` reveals `step` more. */
export function useShowMore<T>(items: T[], step = 10) {
  const [count, setCount] = useState(step);
  return { visible: items.slice(0, count), remaining: Math.max(0, items.length - count), more: () => setCount((c) => c + step) };
}

export function ShowMore({ remaining, onClick, unit = '' }: { remaining: number; onClick: () => void; unit?: string }) {
  if (remaining <= 0) return null;
  return (
    <button onClick={onClick} className="mt-3 w-full rounded-xl border border-line py-2.5 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg">
      Show more <span className="text-faint">({remaining}{unit} left)</span>
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-faint">{children}</p>;
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-surface-2 ${className}`} />;
}

/** Placeholder shaped like a typical page: optional header, stat row, two cards. */
export function PageSkeleton({ header = false }: { header?: boolean }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      {header && (
        <div className="space-y-2">
          <Skeleton className="h-4 w-24 rounded-lg" />
          <Skeleton className="h-9 w-40 rounded-lg" />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Skeleton className="h-21" />
        <Skeleton className="h-21" />
        <Skeleton className="hidden h-21 md:block" />
      </div>
      <Skeleton className="h-72" />
      <Skeleton className="h-48" />
    </div>
  );
}

export function Status({ loading, error }: { loading: boolean; error: unknown }) {
  if (loading) return <PageSkeleton />;
  if (error) return <p className="text-bad">Could not load data: {String((error as Error)?.message ?? error)}</p>;
  return null;
}

/** Shared Recharts styling, following the active theme. `c` holds the palette colors for series. */
export function useChartStyle() {
  const { colors: c } = useTheme();
  return {
    c,
    grid: { stroke: c.line, vertical: false },
    axis: { stroke: c.faint, fontSize: 12, tickLine: false, axisLine: false },
    tooltip: {
      contentStyle: { background: c.surface, border: `1px solid ${c.line}`, borderRadius: 12, color: c.fg },
      labelStyle: { color: c.muted },
      itemStyle: { color: c.fg },
      cursor: { fill: c.line, fillOpacity: 0.5 },
    },
  };
}
