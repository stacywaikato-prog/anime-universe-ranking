import type { Metadata } from 'next';
import { VoteSession } from '@/components/vote-session';
import { allRefs, getRoster } from '@/lib/repo';

export const metadata: Metadata = { title: 'Vote', description: 'Who wins? Judge one matchup at a time and shape the global ranking.' };
export const revalidate = 600;

export default async function VotePage() {
  const [pool, roster] = await Promise.all([allRefs({ combatantsOnly: true }), getRoster()]);
  const used = new Set(pool.map((p) => p.universe_id));
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-4xl sm:text-5xl">Vote</h1>
        <p className="mt-2 font-serif text-muted">
          You get the fights the ranking is least sure about. Don&apos;t know one of them? Skip it: a guess adds noise.
        </p>
      </header>
      <VoteSession pool={pool} universes={roster.universes.filter((u) => used.has(u.id))} />
    </div>
  );
}
