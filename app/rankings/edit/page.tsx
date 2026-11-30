import type { Metadata } from 'next';
import { RankingEditor } from '@/components/ranking-editor';
import { allRefs } from '@/lib/repo';

export const metadata: Metadata = { title: 'Edit ranking', robots: { index: false } };

export default async function Edit({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const pool = await allRefs({ combatantsOnly: true, allVersions: true });
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{id ? 'Edit ranking' : 'New ranking'}</h1>
      <RankingEditor key={id ?? 'new'} pool={pool} id={id ?? null} />
    </div>
  );
}
