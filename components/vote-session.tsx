'use client';
import { useEffect, useState } from 'react';
import { localKnownUniverses, setKnownUniverses } from '@/lib/client';
import { DIMENSION_LABELS, type Dimension, type Universe, type VersionRef } from '@/lib/types';
import { VoteCard } from './vote-card';

const VOTABLE: Dimension[] = ['overall', 'speed', 'attack', 'durability', 'battle_iq'];

export function VoteSession({ pool, universes }: { pool: VersionRef[]; universes: Universe[] }) {
  const [dimension, setDimension] = useState<Dimension>('overall');
  const [known, setKnown] = useState<number[]>([]);
  const [picking, setPicking] = useState(false);
  const [key, setKey] = useState(0);
  useEffect(() => setKnown(localKnownUniverses(universes.map((u) => u.id))), [universes]);
  const filtered = known.length ? pool.filter((p) => known.includes(p.universe_id)) : pool;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1"><span className="label">Question</span>
          <select className="input" value={dimension} onChange={(e) => setDimension(e.target.value as Dimension)}>
            {VOTABLE.map((d) => <option key={d} value={d}>{DIMENSION_LABELS[d]}</option>)}
          </select></label>
        <button type="button" className="btn-ghost" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>
          Series I know {known.length ? `(${known.length})` : '(all)'}
        </button>
      </div>
      {picking && (
        <fieldset className="card p-4">
          <legend className="sr-only">Series you know</legend>
          <p className="mb-3 text-sm text-muted">You&apos;ll only get matchups from these series. Leave all unticked for everything.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {universes.map((u) => (
              <label key={u.id} className="flex min-h-[44px] items-center gap-2 text-sm">
                <input type="checkbox" checked={known.includes(u.id)}
                  onChange={(e) => setKnown((k) => (e.target.checked ? [...k, u.id] : k.filter((x) => x !== u.id)))} />
                {u.name}
              </label>
            ))}
          </div>
          <button type="button" className="btn-primary mt-3" onClick={async () => {
            await setKnownUniverses(known, universes.map((u) => u.id)).catch(() => undefined);
            setPicking(false); setKey((k) => k + 1);
          }}>Save</button>
        </fieldset>
      )}
      {filtered.length < 2
        ? <p className="text-sm text-bad">Pick at least two series with characters.</p>
        : <VoteCard key={`${dimension}-${key}`} pool={filtered} dimension={dimension} />}
    </div>
  );
}
