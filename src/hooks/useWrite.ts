import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';

export type Table = 'water' | 'meals' | 'workouts' | 'weight' | 'sleep' | 'users';

/** Query keys (prefixes) whose data depends on each table. */
const AFFECTS: Record<Table, string[]> = {
  water: ['today', 'water', 'week'],
  meals: ['today', 'food', 'week'],
  workouts: ['today', 'workouts', 'week'],
  weight: ['today', 'weight', 'week'],
  sleep: ['today', 'sleep', 'week'],
  users: ['profile', 'today', 'water', 'food', 'week'],
};

/** Refresh every query that reads `table`. Safe to call after the calling component unmounted. */
export function invalidateTable(qc: QueryClient, table: Table) {
  return Promise.all(AFFECTS[table].map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

/** Mutation that writes to `table` and refreshes every query that reads it. */
export function useWrite<V, R = void>(table: Table, fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => invalidateTable(qc, table),
  });
}

/** Await a supabase-js call and throw its error, if any. */
export async function run(q: PromiseLike<{ error: unknown }>) {
  const { error } = await q;
  if (error) throw error;
}

export function errorText(e: unknown): string | null {
  if (!e) return null;
  return (e as Error)?.message ?? String(e);
}
