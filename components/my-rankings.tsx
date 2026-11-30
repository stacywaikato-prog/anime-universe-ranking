'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { listMyRankings } from '@/lib/client';
import type { Ranking } from '@/lib/types';

export function MyRankings() {
  const [list, setList] = useState<Ranking[] | null>(null);
  useEffect(() => { void listMyRankings().then(setList); }, []);
  if (!list) return <div className="card h-20 animate-pulse" aria-busy="true" />;
  if (!list.length) return <p className="text-sm text-faint">You haven&apos;t saved a ranking yet.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {list.map((r) => (
        <li key={r.id}><Link href={`/rankings/edit?id=${r.id}`} className="card block p-4 hover:border-accent">
          <span className="block font-semibold">{r.title}</span>
          <span className="block text-xs text-faint">
            {r.kind === 'tier' ? 'Tier list' : 'Ranking'} · {r.items.length} characters · {r.visibility} · updated {new Date(r.updated_at).toLocaleDateString()}
          </span>
        </Link></li>
      ))}
    </ul>
  );
}
