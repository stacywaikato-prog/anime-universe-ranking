'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/ui';
import { beats, localDay, makePuzzle, nextStreak, ROUNDS, shareText, shiftDay, type Fighter, type GauntletStat, type Puzzle, type Streak } from '@/lib/gauntlet';

const STAT: Record<GauntletStat, { label: string; short?: string; ask: string }> = {
  attack: { label: 'Attack', ask: 'Who hits harder?' },
  speed: { label: 'Speed', ask: 'Who is faster?' },
  durability: { label: 'Durability', ask: 'Who takes more punishment?' },
  battle_iq: { label: 'Battle IQ', ask: 'Who fights smarter?' },
  intelligence: { label: 'Intelligence', short: 'Intellect', ask: 'Who is the bigger brain?' },
  hax: { label: 'Hax', ask: 'Who has the more unfair powers?' },
  immortality: { label: 'Immortality', short: 'Immortal', ask: 'Who is harder to kill for good?' },
};

type Saved = { puzzle: Puzzle; picks: number[] };
const GAME = 'gauntlet:game', STREAK = 'gauntlet:streak';
function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: play on without saving */ }
}

export function Gauntlet({ roster, siteUrl, canSkipDays }: { roster: Fighter[]; siteUrl: string; canSkipDays: boolean }) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [failed, setFailed] = useState(false);
  const [picks, setPicks] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  /** The round whose result is on screen, or null while choosing. */
  const [shown, setShown] = useState<number | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [copied, setCopied] = useState('');
  const arena = useRef<HTMLDivElement>(null);

  const start = (day: string) => {
    const saved = read<Saved>(GAME);
    const resume = saved?.puzzle?.day === day && Array.isArray(saved.picks) ? saved : null;
    const p = resume?.puzzle ?? makePuzzle(day, roster);
    setFailed(!p); setPuzzle(p); setPicks(resume?.picks ?? []); setChosen(null); setShown(null); setCopied('');
    setStreak(read<Streak>(STREAK));
  };
  // The date is the player's own, so the puzzle is worked out in the browser, not on the server.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => start(localDay()), []);

  if (failed) return <p className="caption-box" role="alert">Today&apos;s gauntlet couldn&apos;t load. Try again in a few minutes.</p>;
  if (!puzzle) return <div className="tone-light h-[34rem] border-[3px] border-ink opacity-40" aria-busy="true" aria-label="Loading today's gauntlet" />;

  const results = picks.map((h, r) => beats(puzzle, r, h));
  const finished = picks.length === ROUNDS && shown === null;
  const round = shown ?? picks.length;

  const fight = () => {
    if (chosen === null || shown !== null) return;
    const next = [...picks, chosen];
    setPicks(next); setShown(picks.length); setChosen(null);
    write(GAME, { puzzle, picks: next } satisfies Saved);
    if (next.length === ROUNDS) {
      const s = nextStreak(read<Streak>(STREAK), puzzle.day);
      write(STREAK, s); setStreak(s);
    }
    arena.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const next = () => {
    setShown(null);
    if (picks.length === ROUNDS) window.scrollTo({ top: 0 });
  };

  const share = async () => {
    const text = shareText(puzzle, picks, `${siteUrl}/play`);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      setCopied('Copied. Paste it anywhere.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setCopied('Sharing didn’t work on this browser. Take a screenshot instead.');
    }
  };

  const track = (
    <ol className="grid grid-cols-5 gap-1.5 sm:gap-3" aria-label="The five rounds">
      {puzzle.stats.map((s, r) => {
        const done = r < picks.length;
        const now = !finished && r === round;
        return (
          <li key={s} aria-current={now ? 'step' : undefined}
            className={`flex min-w-0 flex-col items-center gap-1 border-2 px-0.5 py-1.5 text-center sm:px-1.5 ${now ? 'border-accent bg-raised shadow-[0_0_0_2px_var(--color-accent)]' : 'border-ink bg-surface'}`}>
            <span className="w-full text-[11px] font-bold leading-tight sm:text-sm">
              <span className="sm:hidden" aria-hidden>{STAT[s].short ?? STAT[s].label}</span>
              <span className="sr-only sm:not-sr-only">{STAT[s].label}</span>
            </span>
            <Avatar name={puzzle.opponents[r].name} src={puzzle.opponents[r].image} size={36} eager />
            <span className="line-clamp-2 min-h-[2.4em] w-full text-[10px] leading-tight text-muted sm:text-xs">{puzzle.opponents[r].name}</span>
            <span className={`mt-auto w-full border border-ink text-xs font-bold ${done ? (results[r] ? 'bg-accent text-accent-ink' : 'bg-ink text-bg') : ''}`}>
              {done ? (results[r] ? 'Won' : 'Lost') : `R${r + 1}`}
            </span>
          </li>
        );
      })}
    </ol>
  );

  if (finished) {
    const won = results.filter(Boolean).length;
    const line = ['Wiped out. Tomorrow is a new gauntlet.', 'One win. They’ll remember that one.', 'Two down. Getting the hang of it.', 'Three wins. A solid run.', 'Four wins. So close to perfect.', 'Perfect run. All five beaten.'][won];
    return (
      <div className="space-y-6">
        <section className="card space-y-4 p-5 text-center" aria-label="Your result">
          <p className="font-display text-8xl leading-none text-accent [-webkit-text-stroke:3px_var(--color-ink)] [paint-order:stroke_fill]">{won}/{ROUNDS}</p>
          <p className="text-lg font-bold">{line}</p>
          <p aria-hidden className="text-3xl tracking-widest">{results.map((w) => (w ? '🟥' : '⬛')).join('')}</p>
          {streak && <p className="text-sm text-muted">Streak: <b className="text-ink">{streak.count} {streak.count === 1 ? 'day' : 'days'}</b>. Best: {streak.best}.</p>}
          <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => void share()}>Share your result</button>
          <p role="status" className="text-sm text-muted">{copied || 'A new gauntlet arrives at midnight.'}</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-3xl">Think we got one wrong?</h2>
          <p className="text-muted">Vote on who wins the whole fight. Your votes move the rankings.</p>
          <ul className="card divide-y divide-rule">
            {picks.map((h, r) => {
              const me = puzzle.hand[h], them = puzzle.opponents[r], s = puzzle.stats[r];
              return (
                <li key={s} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-bold leading-snug">{me.name} <span className={results[r] ? 'text-accent' : 'text-muted'}>{results[r] ? 'beat' : 'lost to'}</span> {them.name}</p>
                    <p className="text-sm text-muted">{STAT[s].label}: {Math.round(me.stats[s])} to {Math.round(them.stats[s])}</p>
                  </div>
                  <Link className="btn-ghost shrink-0" href={`/compare?a=${me.slug}&b=${them.slug}`} aria-label={`Vote on ${me.name} vs ${them.name}`}>Vote</Link>
                </li>
              );
            })}
          </ul>
        </section>
        {canSkipDays && <SkipDay onClick={() => start(shiftDay(puzzle.day, 1))} />}
      </div>
    );
  }

  const stat = puzzle.stats[round];
  const them = puzzle.opponents[round];
  const meIndex = shown !== null ? picks[shown] : chosen;
  const me = meIndex === null ? null : puzzle.hand[meIndex];
  const won = shown !== null ? results[shown] : null;

  return (
    <div className="space-y-5">
      {track}

      <section ref={arena} aria-label={`Round ${round + 1}`} className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-3xl sm:text-4xl">Round {round + 1}: {STAT[stat].label}</h2>
          <p className="font-bold text-muted">{STAT[stat].ask}</p>
        </div>
        <div key={`${round}-${shown !== null}`}
          className={`relative flex h-52 overflow-hidden border-[3px] border-ink bg-ink shadow-[6px_6px_0_var(--color-shadow)] sm:h-80 ${shown !== null ? 'gauntlet-shake' : ''}`}>
          <Side f={me} stat={stat} show={shown !== null} lost={won === false} player />
          <Side f={them} stat={stat} show={shown !== null} lost={won === true} />
          <span aria-hidden className="pointer-events-none absolute -bottom-10 -top-10 left-1/2 w-3 -translate-x-1/2 rotate-[7deg] border-x-[3px] border-ink bg-bg" />
          {shown === null
            ? <span aria-hidden className="font-display pointer-events-none absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 text-6xl text-accent [-webkit-text-stroke:4px_var(--color-ink)] [paint-order:stroke_fill]">VS</span>
            : <Burst word={won ? 'KO!' : 'Beaten!'} won={!!won} />}
        </div>
        <p role="status" className="min-h-6 font-bold">
          {shown !== null && me
            ? `${me.name} ${won ? 'beats' : 'loses to'} ${them.name}, ${Math.round(me.stats[stat])} to ${Math.round(them.stats[stat])}.`
            : me ? `${me.name} is ready. Once used, they’re gone for the day.` : 'Pick a fighter from your hand.'}
        </p>
      </section>

      <section aria-label="Your hand" className="space-y-2">
        <h2 className="text-2xl">Your hand</h2>
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {puzzle.hand.map((f, h) => {
            const used = picks.includes(h);
            return (
              <li key={f.slug}>
                <button type="button" disabled={used || shown !== null} aria-pressed={chosen === h} onClick={() => setChosen(h)}
                  aria-label={`${f.name}, ${f.series}${used ? ', used' : ''}`}
                  className={`relative flex h-full w-full cursor-pointer flex-col overflow-hidden border-2 border-ink bg-surface text-left disabled:cursor-default
                    ${chosen === h ? 'shadow-[0_0_0_3px_var(--color-accent)]' : 'enabled:hover:shadow-[0_0_0_2px_var(--color-accent)]'}`}>
                  <span className="relative block aspect-[4/5] w-full bg-raised">
                    {f.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.image} alt="" className={`h-full w-full object-cover object-top ${used ? 'opacity-30 grayscale' : ''}`} />
                    ) : <Initials name={f.name} />}
                    {used && <span aria-hidden className="font-display absolute inset-0 grid place-items-center text-2xl">Used</span>}
                  </span>
                  <span className="block min-h-[2.6em] px-1.5 py-1 text-[11px] font-bold leading-tight [overflow-wrap:anywhere] sm:text-xs">{f.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Stays at the thumb on phones, so choosing and sending never needs a scroll. */}
      <div className="sticky bottom-3 z-30">
        {shown !== null
          ? <button type="button" className="btn-primary w-full text-base" autoFocus onClick={next}>{picks.length === ROUNDS ? 'See your result' : 'Next round'}</button>
          : <button type="button" className="btn-primary w-full text-base disabled:bg-raised disabled:text-muted disabled:opacity-100" disabled={!me} onClick={fight}>{me ? `Send in ${me.name}` : 'Choose a fighter'}</button>}
      </div>
      {canSkipDays && <SkipDay onClick={() => start(shiftDay(puzzle.day, 1))} />}
    </div>
  );
}

const Initials = ({ name }: { name: string }) => (
  <span aria-hidden className="font-display grid h-full w-full place-items-center text-4xl text-faint">{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>
);

function Side({ f, stat, show, lost, player = false }: { f: Fighter | null; stat: GauntletStat; show: boolean; lost: boolean; player?: boolean }) {
  return (
    <div className={`relative min-w-0 flex-1 overflow-hidden bg-raised ${show ? (player ? 'gauntlet-in-left' : 'gauntlet-in-right') : ''}`}>
      <span aria-hidden className="speedlines absolute inset-0 opacity-[0.12]" />
      {f ? (f.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={f.image} alt="" className={`absolute inset-0 h-full w-full object-cover object-top ${show && lost ? 'gauntlet-lost' : ''}`} />
      ) : <span className="absolute inset-0"><Initials name={f.name} /></span>) : (
        <span aria-hidden className="font-display absolute inset-0 grid place-items-center text-8xl text-faint">?</span>
      )}
      {show && lost && <span aria-hidden className="tone absolute inset-0 opacity-60" />}
      <div className={`absolute bottom-2 max-w-[88%] border-2 border-ink px-2 py-1 ${player ? 'left-2 bg-accent text-accent-ink' : 'right-2 bg-ink text-right text-bg'}`}>
        <span className="font-display block text-xl leading-none sm:text-2xl">{f ? f.name : 'Your pick'}</span>
        {show && f && <span className="font-display block text-4xl leading-none tabular">{Math.round(f.stats[stat])}</span>}
      </div>
    </div>
  );
}

/** Ink burst with the round's outcome, stamped over the panel. */
function Burst({ word, won }: { word: string; won: boolean }) {
  const points = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2, r = i % 2 ? 34 : i % 4 ? 50 : 44;
    return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return (
    <span aria-hidden className="gauntlet-stamp pointer-events-none absolute left-1/2 top-[34%] grid h-40 w-40 place-items-center sm:h-52 sm:w-52">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible">
        <polygon points={points} fill={won ? 'var(--color-caption)' : 'var(--color-bg)'} stroke="var(--color-ink)" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <span className={`font-display relative leading-none ${won ? 'text-5xl text-caption-ink sm:text-6xl' : 'text-3xl text-ink sm:text-4xl'}`}>{word}</span>
    </span>
  );
}

const SkipDay = ({ onClick }: { onClick: () => void }) => (
  <p className="caption-box text-sm">Preview only: <button type="button" className="min-h-11 cursor-pointer font-bold underline" onClick={onClick}>try the next day&apos;s gauntlet</button></p>
);
