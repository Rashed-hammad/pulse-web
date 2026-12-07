import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { daysAgo, todayBeirut } from '../lib/dates';
import type { RangeDays } from '../components/ui';

/**
 * Holds the selected range (7/30/90 days) and runs a query for start..today.
 * With `previous: true` it also fetches the same-length period just before it (for "vs prev" deltas).
 */
export function useRangeQuery<T>(
  key: string,
  fetcher: (start: string, end: string) => Promise<T>,
  initial: RangeDays = 30,
  { previous = false }: { previous?: boolean } = {},
) {
  const [days, setDays] = useState<RangeDays>(initial);
  const start = daysAgo(days - 1);
  const end = todayBeirut();
  const prevStart = daysAgo(2 * days - 1);
  const prevEnd = daysAgo(days);
  const query = useQuery({ queryKey: [key, start, end], queryFn: () => fetcher(start, end) });
  const prev = useQuery({ queryKey: [key, prevStart, prevEnd], queryFn: () => fetcher(prevStart, prevEnd), enabled: previous });
  return { days, setDays, start, end, prevStart, prevEnd, prev: prev.data, ...query };
}
