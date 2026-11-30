import type { Metadata } from 'next';
import Link from 'next/link';
import { Avatar } from '@/components/ui';
import { getRoster } from '@/lib/repo';

export const metadata: Metadata = { title: 'Icons', description: 'Iconic anime characters who are not fighters, kept out of the power rankings.' };

export default async function Icons() {
  const { characters } = await getRoster();
  const icons = characters.filter((c) => !c.is_combatant);
  const gems = characters.filter((c) => c.is_combatant && c.tags.includes('hidden-gem'));
  const list = (cs: typeof icons) => (
    <ul className="grid gap-3 sm:grid-cols-2">
      {cs.map((c) => (
        <li key={c.id}><Link href={`/c/${c.slug}`} className="card flex gap-3 p-4 hover:border-accent">
          <Avatar name={c.name} src={c.image_url} size={48} />
          <span><span className="block font-semibold">{c.name}</span><span className="block text-xs text-faint">{c.universe.name}</span>
            <span className="mt-1 block text-sm text-muted">{c.description}</span></span>
        </Link></li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-3xl font-bold tracking-tight">Icons</h1>
        <p className="mb-4 mt-2 max-w-3xl text-muted">Great characters who are not fighters. Ranking a shogi player against Goku tells you nothing, so they sit here instead of the leaderboard.</p>
        {list(icons)}
      </section>
      {gems.length > 0 && (
        <section>
          <h2 className="text-xl font-semibold">Hidden gems</h2>
          <p className="mb-4 mt-1 text-muted">Editor&apos;s picks from less-watched series. This is a recommendation list, not a power tier.</p>
          {list(gems)}
        </section>
      )}
    </div>
  );
}
