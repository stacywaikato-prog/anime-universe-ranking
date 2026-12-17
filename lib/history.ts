import type { HistoryPoint } from './types';

/** One point per day for the chart (scores refit hourly). Rows come newest first; returns oldest first. */
export function dailyHistory(rows: { computed_at: string; mu: number; rank: number | null }[]): HistoryPoint[] {
  const days = new Map<string, HistoryPoint>();
  for (const r of rows) {
    const day = r.computed_at.slice(0, 10);
    if (!days.has(day)) days.set(day, { at: r.computed_at, mu: r.mu, rank: r.rank });
  }
  return [...days.values()].reverse();
}
