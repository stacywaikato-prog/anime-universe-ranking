import { describe, expect, it } from 'vitest';
import { dailyHistory } from '../lib/history';

describe('dailyHistory', () => {
  it('keeps the newest reading of each day, oldest day first', () => {
    const newestFirst = [
      { computed_at: '2026-12-17T03:17:00Z', mu: 88, rank: 7 },
      { computed_at: '2026-12-17T02:17:00Z', mu: 87, rank: 8 },
      { computed_at: '2026-12-10T05:17:00Z', mu: 86, rank: 9 },
    ];
    expect(dailyHistory(newestFirst)).toEqual([
      { at: '2026-12-10T05:17:00Z', mu: 86, rank: 9 },
      { at: '2026-12-17T03:17:00Z', mu: 88, rank: 7 },
    ]);
  });
  it('handles no readings', () => expect(dailyHistory([])).toEqual([]));
});
