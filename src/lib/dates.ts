const TZ = 'Asia/Beirut';

/** Today's date in Beirut as YYYY-MM-DD (matches the database `date` columns). */
export function todayBeirut(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ });
}

/** Current time in Beirut as HH:MM. */
export function nowTimeBeirut(): string {
  return new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

/** 336 → "5:36" */
export function formatPace(secPerKm: number | null | undefined): string | null {
  if (!secPerKm) return null;
  return `${Math.floor(secPerKm / 60)}:${String(secPerKm % 60).padStart(2, '0')}`;
}

/** 459 → "7h 39m" */
export function formatMinutes(min: number | null | undefined): string | null {
  if (min == null) return null;
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
}

/** "01:36:00" → "01:36" */
export function shortTime(t: string | null | undefined): string {
  return t ? t.slice(0, 5) : '';
}

/** The date N days before today (Beirut) as YYYY-MM-DD. */
export function daysAgo(n: number): string {
  const d = new Date(`${todayBeirut()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Every date from start to end (inclusive), as YYYY-MM-DD. */
export function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** "2026-12-06" → "6 Dec" */
export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "2026-12-06" → "Sun 6 Dec" */
export function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "2026-12-06" + 1 → "2026-12-07" */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-06" → "Sunday 6 December" */
export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}
