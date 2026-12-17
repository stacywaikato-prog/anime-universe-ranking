import { describe, expect, it } from 'vitest';
import scores from '../data/scores.json';
import seed from '../data/seed.json';
import { beats, GAUNTLET_STATS, HAND, makePuzzle, MIN_GAP, nextStreak, obviousScore, perfectRuns, ROUNDS, shareText, shiftDay, type Fighter } from '../lib/gauntlet';

const entries = (scores as unknown as { entries: Record<string, { dimensions: Record<string, { power: number }> }> }).entries;
const roster: Fighter[] = seed.characters.filter((c) => c.is_combatant).map((c) => {
  const dims = entries[`${c.slug}:${c.versions.find((v) => v.is_default)!.key}`].dimensions;
  return { slug: c.slug, name: c.name, series: c.universe, image: null,
    stats: Object.fromEntries(GAUNTLET_STATS.map((s) => [s, dims[s].power])) as Fighter['stats'] };
});
const days = Array.from({ length: 400 }, (_, i) => shiftDay('2026-12-17', i));
const puzzles = days.map((d) => makePuzzle(d, roster)!);

describe('daily puzzle, every day for 400 days', () => {
  it('always exists, deals 12 different fighters and 5 different stats', () => {
    for (const p of puzzles) {
      expect(p).toBeTruthy();
      expect(new Set([...p.hand, ...p.opponents].map((f) => f.slug)).size).toBe(HAND + ROUNDS);
      expect(new Set(p.stats).size).toBe(ROUNDS);
    }
  });
  it('can be won 5/5, but not by always playing the highest stat', () => {
    for (const p of puzzles) {
      expect(perfectRuns(p)).toBeGreaterThan(0);
      expect(obviousScore(p)).toBeLessThan(ROUNDS);
    }
  });
  it('never has a tie or a near miss', () => {
    for (const p of puzzles) p.stats.forEach((s, r) => p.hand.forEach((f) =>
      expect(Math.abs(f.stats[s] - p.opponents[r].stats[s])).toBeGreaterThanOrEqual(MIN_GAP)));
  });
  it('is the same for everyone and whatever order the roster arrives in', () => {
    expect(makePuzzle(days[0], [...roster].reverse())).toEqual(puzzles[0]);
  });
  it('does not repeat', () => {
    expect(new Set(puzzles.map((p) => p.hand.map((f) => f.slug).sort().join())).size).toBe(days.length);
  });
});

it('streak grows daily, resets after a gap, and ignores a second finish', () => {
  const a = nextStreak(null, '2026-12-31');
  const b = nextStreak(a, '2027-01-01');
  expect(b).toEqual({ last: '2027-01-01', count: 2, best: 2 });
  expect(nextStreak(b, '2027-01-01')).toBe(b);
  expect(nextStreak(b, '2027-01-03')).toEqual({ last: '2027-01-03', count: 1, best: 2 });
});

it('share text shows the score without naming anyone', () => {
  const p = puzzles[0], picks = [0, 1, 2, 3, 4], t = shareText(p, picks, 'https://x.test/play');
  expect(t).toContain(`${picks.filter((h, r) => beats(p, r, h)).length}/5`);
  for (const f of [...p.hand, ...p.opponents]) expect(t).not.toContain(f.name);
});
