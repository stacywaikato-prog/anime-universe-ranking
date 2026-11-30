import type { Metadata } from 'next';
import { VoteSession } from '@/components/vote-session';
import { allRefs, getRoster } from '@/lib/repo';

export const metadata: Metadata = { title: 'Vote', description: 'Who wins? Judge one matchup at a time and shape the global ranking.' };
export const revalidate = 600;

export default async function VotePage() {
  const [pool, roster] = await Promise.all([allRefs({ combatantsOnly: true }), getRoster()]);
  const used = new Set(pool.map((p) => p.universe_id));
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Vote</h1>
        <p className="mt-2 text-muted">
          You get close matchups where the ranking is least certain. Skip any pair where you don&apos;t know one of the characters:
          a skip costs nothing, a guess adds noise.
        </p>
      </header>
      <VoteSession pool={pool} universes={roster.universes.filter((u) => used.has(u.id))} />
    </div>
  );
}
