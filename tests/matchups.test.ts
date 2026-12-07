import { beforeEach, describe, expect, it, vi } from 'vitest';

// Demo mode (no Supabase env), with an in-memory localStorage.
vi.mock('../lib/supabase/browser', () => ({ supabaseBrowser: () => { throw new Error('not used in demo mode'); } }));
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0,
} as Storage;

const { nextMatchup, castVote } = await import('../lib/client');
const ref = (id: number, overall: number) => ({
  id, slug: `c${id}`, name: `C${id}`, label: 'main', universe: 'U', universe_id: 1,
  image_url: null, overall, sigma: 5, is_default: true,
});
const pool = [ref(1, 90), ref(2, 50), ref(3, 70), ref(4, 20), ref(5, 85)];  // 10 possible pairs
const key = (m: { a: { id: number }; b: { id: number } }) => [m.a.id, m.b.id].sort((x, y) => x - y).join('-');

describe('matchups', () => {
  beforeEach(() => store.clear());

  it('shows every pair once, including far-apart ones, before any repeat, then restarts oldest first', async () => {
    const seen: string[] = [];
    for (let i = 0; i < 10; i++) seen.push(key((await nextMatchup(pool))!));
    expect(new Set(seen).size).toBe(10);
    expect(seen).toContain('1-4');  // 90 vs 20 used to be impossible
    expect(key((await nextMatchup(pool))!)).toBe(seen[0]);
  });

  it('never repeats a pair you voted on, and says so when none are left', async () => {
    for (let i = 0; i < 10; i++) {
      const m = (await nextMatchup(pool))!;
      await castVote(m.a.id, m.b.id, m.a.id, { dimension: 'overall', decidedMs: 1000 });
    }
    expect(await nextMatchup(pool)).toBeNull();
    expect(await nextMatchup(pool, 'speed')).not.toBeNull();  // other questions still open
  });
});

describe('series picked before new ones were added', () => {
  beforeEach(() => store.clear());
  it('counts series added after the pick as picked', async () => {
    const { setKnownUniverses, localKnownUniverses } = await import('../lib/client');
    await setKnownUniverses([1, 2], [1, 2, 3]);
    expect(localKnownUniverses([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 4, 5]);
  });
  it('leaves an empty pick meaning everything', async () => {
    const { localKnownUniverses } = await import('../lib/client');
    expect(localKnownUniverses([1, 2, 3])).toEqual([]);
  });
});
