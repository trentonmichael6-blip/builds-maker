import { Stats } from './client';

/** The Monday a week starts on. Weeks are counted the way the server does, in UTC. */
export const weekStart = (week: number) =>
  new Date((week * 7 - 3) * 86_400_000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

export interface Week {
  week: number;
  visits: number;
  views: number;
  clicks: number;
  subscribe: number;
  signups: number;
  posted: number;
}
/** Newest week first. Leaves out the empty weeks before anything was counted. */
export function byWeek(s: Stats): Week[] {
  const count = (week: number, fits: (c: Stats['counts'][number]) => boolean) =>
    s.counts.reduce((n, c) => n + (c.week === week && fits(c) ? c.n : 0), 0);
  const of = (rows: { week: number; n: number }[], week: number) =>
    rows.find((r) => r.week === week)?.n ?? 0;
  const rows = Array.from({ length: s.weeks }, (_, i) => {
    const week = s.week - i;
    return {
      week,
      visits: count(week, (c) => c.kind === 'open'),
      views: count(week, (c) => c.kind === 'build'),
      clicks: count(week, (c) => c.kind === 'youtube' && c.key !== 'subscribe'),
      subscribe: count(week, (c) => c.kind === 'youtube' && c.key === 'subscribe'),
      signups: of(s.signups, week),
      posted: of(s.posted, week),
    };
  });
  const last = rows.findLastIndex(({ week: _, ...n }) => Object.values(n).some((v) => v > 0));
  return rows.slice(0, Math.max(last + 1, 1));
}

/** Totals for one kind, biggest first. Every week when no week is given. */
export function top(s: Stats, kind: string, week?: number): { key: string; n: number }[] {
  const totals = new Map<string, number>();
  for (const c of s.counts) {
    if (c.kind === kind && (week === undefined || c.week === week)) {
      totals.set(c.key, (totals.get(c.key) ?? 0) + c.n);
    }
  }
  return [...totals].map(([key, n]) => ({ key, n })).toSorted((a, b) => b.n - a.n);
}
