'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { castVote, localKnownUniverses, nextMatchup, NeedsSignIn, type VoteResult } from '@/lib/client';
import { IS_LIVE } from '@/lib/config';
import { DIMENSION_LABELS, type Dimension, type VersionRef } from '@/lib/types';
import { Avatar } from './ui';

const QUESTION: Partial<Record<Dimension, string>> = {
  overall: 'Who wins?', speed: 'Who is faster?', attack: 'Who hits harder?', durability: 'Who is tougher?',
  intelligence: 'Who is smarter?', battle_iq: 'Who outthinks the other in a fight?',
};

type Pair = { a: VersionRef; b: VersionRef; servedBy: 'sampler' | 'gold' };

export function VoteCard({ pool, dimension = 'overall', compact = false }: {
  pool: VersionRef[]; dimension?: Dimension; compact?: boolean;
}) {
  const [pair, setPair] = useState<Pair | null>(null);
  const [result, setResult] = useState<{ picked: number | null; stats: VoteResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [streak, setStreak] = useState(0);
  const [busy, setBusy] = useState(false);
  const shownAt = useRef(0);

  const load = useCallback(async () => {
    setResult(null); setError(null);
    const p = await nextMatchup(pool, dimension, localKnownUniverses());
    setPair(p);
    shownAt.current = performance.now();
  }, [pool, dimension]);

  useEffect(() => { void load(); }, [load]);

  const choose = useCallback(async (winner: number | null | 'skip') => {
    if (!pair || busy || result) return;
    if (winner === 'skip') { void load(); return; }
    setBusy(true);
    try {
      const stats = await castVote(pair.a.id, pair.b.id, winner, {
        dimension, decidedMs: Math.round(performance.now() - shownAt.current), servedBy: pair.servedBy,
      });
      setResult({ picked: winner, stats });
      setStreak((s) => s + 1);
    } catch (e) {
      if (e instanceof NeedsSignIn) setNeedsSignIn(true);
      else setError(e instanceof Error ? e.message : 'Vote failed');
    } finally {
      setBusy(false);
    }
  }, [pair, busy, result, dimension, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || !pair) return;
      if (result && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); void load(); return; }
      if (e.key === 'ArrowLeft') void choose(pair.a.id);
      else if (e.key === 'ArrowRight') void choose(pair.b.id);
      else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 't') void choose(null);
      else if (e.key.toLowerCase() === 's') void choose('skip');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pair, result, choose, load]);

  if (needsSignIn) {
    return (
      <div className="card p-6 text-center">
        <p className="font-semibold">Sign in to vote</p>
        <p className="mt-1 text-sm text-muted">Signed-in votes count toward the global ranking. It takes one click with Discord or Google.</p>
        <Link href="/signin?next=/vote" className="btn-primary mt-4">Sign in</Link>
      </div>
    );
  }
  if (!pair) return <div className="card h-64 animate-pulse" aria-busy="true" aria-label="Loading matchup" />;

  const total = result ? result.stats.a_wins + result.stats.b_wins + result.stats.ties : 0;
  const pct = (n: number) => (total ? Math.round((100 * n) / total) : 0);
  const side = (v: VersionRef, wins: number, key: string) => (
    <button type="button" onClick={() => void choose(v.id)} disabled={busy || !!result}
      aria-keyshortcuts={key}
      className={`card group flex min-w-0 flex-1 flex-col items-center gap-3 p-4 text-center transition-colors hover:border-accent disabled:cursor-default
        ${result?.picked === v.id ? 'border-accent' : ''}`}>
      <Avatar name={v.name} src={v.image_url} size={compact ? 64 : 96} />
      <span>
        <span className="block font-semibold">{v.name}</span>
        <span className="block text-xs text-muted">{v.universe}</span>
        <span className="block text-xs text-faint">{v.label}</span>
      </span>
      {result && IS_LIVE && <span className="text-lg font-semibold tabular">{pct(wins)}%</span>}
    </button>
  );

  return (
    <section aria-label="Vote on a matchup" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{QUESTION[dimension] ?? DIMENSION_LABELS[dimension]}</h2>
        {streak > 0 && <span className="text-xs text-muted">{streak} vote{streak > 1 ? 's' : ''} this session</span>}
      </div>
      <p className="text-xs text-faint">Strongest canon versions, bloodlusted, no prep, random location.</p>
      <div className="flex items-stretch gap-3">
        {side(pair.a, result?.stats.a_wins ?? 0, 'ArrowLeft')}
        <span aria-hidden className="self-center text-sm font-bold text-faint">VS</span>
        {side(pair.b, result?.stats.b_wins ?? 0, 'ArrowRight')}
      </div>
      {result ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted" role="status">
            {IS_LIVE ? `${total} vote${total === 1 ? '' : 's'} so far${result.stats.ties ? `, ${pct(result.stats.ties)}% too close` : ''}.`
              : 'Saved in this browser (demo mode).'}
            {' '}<Link className="link" href={`/compare?a=${pair.a.slug}&b=${pair.b.slug}`}>See the full comparison</Link>
          </p>
          <button type="button" className="btn-primary" onClick={() => void load()} autoFocus>Next matchup</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost flex-1" onClick={() => void choose(null)} disabled={busy} aria-keyshortcuts="ArrowDown">Too close to call</button>
          <button type="button" className="btn-ghost flex-1" onClick={() => void choose('skip')} disabled={busy} aria-keyshortcuts="S">I don&apos;t know one of them</button>
        </div>
      )}
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      {!compact && <p className="text-xs text-faint">Keyboard: ← left wins · → right wins · ↓ too close · S skip · Enter next</p>}
    </section>
  );
}
