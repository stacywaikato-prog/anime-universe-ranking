import type { Dimension } from './types';

/** Daily Gauntlet rules. Pure functions: same date + same roster = same puzzle for everyone. */
export const ROUNDS = 5;
export const HAND = 7;
/** Scores closer than this are too close to call fairly, so they never meet. */
export const MIN_GAP = 5;

const PHYSICAL = ['attack', 'speed', 'durability'] as const;
const MENTAL = ['battle_iq', 'intelligence', 'hax', 'immortality'] as const;
export type GauntletStat = Extract<Dimension, (typeof PHYSICAL)[number] | (typeof MENTAL)[number]>;
export const GAUNTLET_STATS: readonly GauntletStat[] = [...PHYSICAL, ...MENTAL];

export type Fighter = { slug: string; name: string; series: string; image: string | null; stats: Record<GauntletStat, number> };
export type Puzzle = { day: string; stats: GauntletStat[]; opponents: Fighter[]; hand: Fighter[] };

/** The player's own calendar date, as YYYY-MM-DD. */
export function localDay(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Move a YYYY-MM-DD date by whole days. */
export function shiftDay(day: string, by: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
}

function random(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function draw<T>(items: readonly T[], n: number, rnd: () => number): T[] {
  const a = [...items];
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rnd() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

export const beats = (p: Puzzle, round: number, hand: number) =>
  p.hand[hand].stats[p.stats[round]] > p.opponents[round].stats[p.stats[round]];

/** How many of the 2,520 ways to play the hand win all five rounds. */
export function perfectRuns(p: Puzzle) {
  let ways = new Map([[0, 1]]);
  for (let r = 0; r < ROUNDS; r++) {
    const next = new Map<number, number>();
    for (const [used, n] of ways) {
      for (let h = 0; h < HAND; h++) {
        if (!(used & (1 << h)) && beats(p, r, h)) next.set(used | (1 << h), (next.get(used | (1 << h)) ?? 0) + n);
      }
    }
    ways = next;
  }
  return [...ways.values()].reduce((a, b) => a + b, 0);
}

/** Score from always sending in the highest remaining stat: the obvious way to play. */
export function obviousScore(p: Puzzle) {
  const left = new Set(p.hand.keys());
  let wins = 0;
  for (let r = 0; r < ROUNDS; r++) {
    const best = [...left].reduce((a, b) => (p.hand[b].stats[p.stats[r]] > p.hand[a].stats[p.stats[r]] ? b : a));
    left.delete(best);
    if (beats(p, r, best)) wins++;
  }
  return wins;
}

function isGood(p: Puzzle) {
  for (let r = 0; r < ROUNDS; r++) {
    const target = p.opponents[r].stats[p.stats[r]];
    let winners = 0;
    for (const f of p.hand) {
      const gap = f.stats[p.stats[r]] - target;
      if (Math.abs(gap) < MIN_GAP) return false;
      if (gap > 0) winners++;
    }
    if (winners < 1 || winners > 4) return false;
  }
  const runs = perfectRuns(p);
  return runs >= 4 && runs <= 150 && obviousScore(p) < ROUNDS;
}

export function makePuzzle(day: string, roster: Fighter[]): Puzzle | null {
  const pool = [...roster].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  if (pool.length < HAND + ROUNDS) return null;
  const rnd = random(`gauntlet:${day}`);
  for (let i = 0; i < 200_000; i++) {
    const stats = draw<GauntletStat>([PHYSICAL[Math.floor(rnd() * PHYSICAL.length)], ...MENTAL], ROUNDS, rnd);
    const cards = draw(pool, HAND + ROUNDS, rnd);
    const p: Puzzle = { day, stats, hand: cards.slice(0, HAND), opponents: cards.slice(HAND) };
    if (isGood(p)) return p;
  }
  return null;
}

export type Streak = { last: string; count: number; best: number };
export function nextStreak(prev: Streak | null, day: string): Streak {
  if (prev?.last === day) return prev;
  const count = prev?.last === shiftDay(day, -1) ? prev.count + 1 : 1;
  return { last: day, count, best: Math.max(count, prev?.best ?? 0) };
}

export function shareText(p: Puzzle, picks: number[], url: string) {
  const won = picks.map((h, r) => beats(p, r, h));
  const date = new Date(`${p.day}T00:00:00Z`).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `Daily Gauntlet, ${date}: ${won.filter(Boolean).length}/${ROUNDS}\n${won.map((w) => (w ? '🟥' : '⬛')).join('')}\n${url}`;
}
