'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { castVote, goToSignIn, localKnownUniverses, nextMatchup, NeedsSignIn, type VoteResult } from '@/lib/client';
import { IS_LIVE } from '@/lib/config';
import { DIMENSION_LABELS, type Dimension, type VersionRef } from '@/lib/types';

const QUESTION: Partial<Record<Dimension, string>> = {
  overall: 'Who wins?', speed: 'Who is faster?', attack: 'Who hits harder?', durability: 'Who is tougher?',
  intelligence: 'Who is smarter?', battle_iq: 'Who outthinks the other in a fight?',
};

type Pair = { a: VersionRef; b: VersionRef; servedBy: 'sampler' | 'gold' };

export function VoteCard({ pool, dimension = 'overall', compact = false }: {
  pool: VersionRef[]; dimension?: Dimension; compact?: boolean;
}) {
  const [pair, setPair] = useState<Pair | null>(null);
  const [done, setDone] = useState(false);
  const [result, setResult] = useState<{ picked: number | null; stats: VoteResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [streak, setStreak] = useState(0);
  const [busy, setBusy] = useState(false);
  const shownAt = useRef(0);

  const load = useCallback(async () => {
    setResult(null); setError(null); setDone(false);
    try {
      const p = await nextMatchup(pool, dimension, localKnownUniverses(pool.map((p) => p.universe_id)));
      if (!p) { setPair(null); setDone(true); return; }
      setPair(p);
      shownAt.current = performance.now();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the next fight. Try again.');
    }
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
      if (e instanceof NeedsSignIn) { setNeedsSignIn(true); goToSignIn('vote'); }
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
        <p className="font-semibold">Taking you to sign in…</p>
        <p className="mt-1 text-sm text-muted">Signed-in votes count toward the global ranking. <Link href="/signin?next=/vote&reason=vote" className="link">Go now</Link></p>
      </div>
    );
  }
  if (done) return (
    <div className="card space-y-3 p-6" role="status">
      <p className="font-display text-4xl tracking-wide">You&apos;ve voted on every fight</p>
      <p className="text-muted">There are no matchups left for this question{localKnownUniverses().length ? ' in the series you picked' : ''}. Try another question or add more series.</p>
      <div className="flex flex-wrap gap-3">
        <Link className="btn-primary" href="/leaderboard">See the leaderboard</Link>
        <Link className="btn-ghost" href="/vote">Change question</Link>
      </div>
    </div>
  );
  if (!pair && error) return (
    <div className="card space-y-3 p-6" role="alert">
      <p className="font-bold">{error}</p>
      <button type="button" className="btn-primary" onClick={() => void load()}>Try again</button>
    </div>
  );
  if (!pair) return <div className={`tone-light border-[3px] border-ink opacity-40 ${compact ? 'h-80' : 'h-[28rem]'}`} aria-busy="true" aria-label="Loading matchup" />;

  const total = result ? result.stats.a_wins + result.stats.b_wins + result.stats.ties : 0;
  const pct = (n: number) => (total ? Math.round((100 * n) / total) : 0);
  const side = (v: VersionRef, player: 1 | 2, key: string) => {
    const picked = result?.picked === v.id;
    const lost = !!result && !picked;
    const box = player === 1 ? 'bg-accent text-accent-ink' : 'bg-ink text-bg';
    return (
      <button type="button" onClick={() => void choose(v.id)} disabled={busy || !!result} aria-keyshortcuts={key}
        aria-label={`${v.name} wins`}
        className={`group relative flex min-w-0 flex-1 cursor-pointer flex-col justify-end overflow-hidden bg-raised disabled:cursor-default
          ${player === 1 ? 'items-start text-left' : 'items-end text-right'}`}>
        <span aria-hidden className="speedlines absolute inset-0 opacity-[0.12]" />
        {v.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={v.image_url} alt="" className="absolute inset-0 h-full w-full object-cover object-top" />
        ) : (
          <span aria-hidden className="font-display absolute inset-0 grid place-items-center text-6xl text-tone">
            {v.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('')}
          </span>
        )}
        {lost && <span aria-hidden className="tone absolute inset-0 opacity-60" />}
        <span aria-hidden className={`absolute inset-0 transition-shadow duration-150
          ${picked ? (player === 1 ? 'shadow-[inset_0_0_0_6px_var(--color-accent)]' : 'shadow-[inset_0_0_0_6px_var(--color-ink)]') : 'group-enabled:group-hover:shadow-[inset_0_0_0_6px_var(--color-accent)]'}`} />
        <span className={`relative m-3 max-w-[85%] border-2 border-ink px-3 py-2 sm:m-4 ${box}`}>
          <span className={`font-display block leading-none tracking-wide ${compact ? 'text-2xl' : 'text-3xl sm:text-4xl'}`}>{v.name}</span>
          <span className="block truncate text-xs sm:text-sm">{v.universe}{!compact && `, ${v.label}`}</span>
        </span>
      </button>
    );
  };
  const aPct = result && IS_LIVE ? pct(result.stats.a_wins) : 50;
  const bPct = result && IS_LIVE ? pct(result.stats.b_wins) : 50;

  return (
    <section aria-label="Vote on a matchup" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className={compact ? 'text-xl' : 'text-2xl sm:text-3xl'}>{QUESTION[dimension] ?? DIMENSION_LABELS[dimension]}</h2>
        {streak > 0 && <span className="text-xs text-muted">{streak} vote{streak > 1 ? 's' : ''} this session</span>}
      </div>
      <p className="caption-box text-sm font-bold">Strongest canon versions, bloodlusted, no prep, random location.</p>
      <div className={`relative flex overflow-hidden border-[3px] border-ink shadow-[6px_6px_0_var(--color-shadow)] ${compact ? 'h-80' : 'h-[24rem] sm:h-[28rem]'}`}>
        {side(pair.a, 1, 'ArrowLeft')}
        {side(pair.b, 2, 'ArrowRight')}
        <span aria-hidden className="pointer-events-none absolute -bottom-10 -top-10 left-1/2 w-4 -translate-x-1/2 rotate-[7deg] border-x-[3px] border-ink bg-bg" />
        <span aria-hidden className={`font-display pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 text-accent
          [-webkit-text-stroke:4px_var(--color-ink)] [paint-order:stroke_fill] ${compact ? 'text-6xl' : 'text-7xl sm:text-8xl'}`}>VS</span>
      </div>
      {result && (
        <div className="space-y-1.5" role="status">
          {IS_LIVE ? (
            <>
              <div className="flex h-4 border-2 border-ink bg-surface" aria-hidden>
                <span className="bg-accent transition-[width] duration-700 ease-out" style={{ width: `${aPct}%` }} />
                <span className="tone transition-[width] duration-700 ease-out" style={{ width: `${pct(result.stats.ties)}%` }} />
                <span className="bg-ink transition-[width] duration-700 ease-out" style={{ width: `${bPct}%` }} />
              </div>
              <div className="flex justify-between text-sm tabular">
                <span><b className="font-display text-lg text-accent">{aPct}%</b> {pair.a.name}</span>
                <span>{pair.b.name} <b className="font-display text-lg">{bPct}%</b></span>
              </div>
            </>
          ) : null}
        </div>
      )}
      {result ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {IS_LIVE ? `${total} vote${total === 1 ? '' : 's'} so far${result.stats.ties ? `, ${pct(result.stats.ties)}% too close` : ''}.`
              : 'Saved in this browser (demo mode).'}
            {' '}<Link className="link" href={`/compare?a=${pair.a.slug}&b=${pair.b.slug}`}>See the full comparison</Link>
          </p>
          <button type="button" className="btn-primary" onClick={() => void load()} autoFocus>Next fight</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost flex-1" onClick={() => void choose(null)} disabled={busy} aria-keyshortcuts="ArrowDown">Too close to call</button>
          <button type="button" className="btn-ghost flex-1" onClick={() => void choose('skip')} disabled={busy} aria-keyshortcuts="S">I don&apos;t know one of them</button>
        </div>
      )}
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      {!compact && <p className="text-xs text-faint">Keyboard shortcuts: left arrow or right arrow picks a side, down arrow for too close, S to skip, Enter for the next fight.</p>}
    </section>
  );
}
