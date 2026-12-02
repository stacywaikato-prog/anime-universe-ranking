import type { Metadata } from 'next';
import Link from 'next/link';
import { BoardTabs } from '@/components/board-tabs';
import { Avatar } from '@/components/ui';
import { getRoster } from '@/lib/repo';
import { getMyHandle } from '@/lib/social-server';

export const metadata: Metadata = {
  title: 'Fan Vote leaderboard',
  description: 'Anime characters ranked purely by fan votes on head-to-head fights. Updated every hour.',
};

const MIN = 5;

export default async function FanBoard() {
  const [roster, me] = await Promise.all([getRoster(), getMyHandle().catch(() => null)]);
  const all = roster.characters
    .filter((c) => c.is_combatant)
    .map((c) => ({ c, v: c.versions.find((v) => v.is_default)! }))
    .filter(({ v }) => v);
  const ranked = all.filter(({ v }) => v.entry.fan_rank != null).sort((a, b) => a.v.entry.fan_rank! - b.v.entry.fan_rank!);
  const waiting = all.filter(({ v }) => v.entry.fan_rank == null).sort((a, b) => (b.v.entry.fan_n ?? 0) - (a.v.entry.fan_n ?? 0));
  const totalVotes = Math.round(all.reduce((n, { v }) => n + (v.entry.fan_n ?? 0), 0) / 2);

  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <h1 className="text-5xl sm:text-6xl">Leaderboard</h1>
        <BoardTabs current="fans" />
        <p className="max-w-3xl text-muted">
          Fan Vote ranks characters purely by what fans voted, with no canon evidence mixed in. Every vote counts toward it, weighted
          by how trusted the voter is. It updates every hour. A character needs {MIN} votes to get a rank.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/vote" className="btn-primary">Vote on fights</Link>
          <Link href={me ? `/u/${me}/ranking` : '/signin?next=/leaderboard/fans'} className="btn-ghost">{me ? 'See my ranking' : 'Sign in to get your own ranking'}</Link>
        </div>
      </header>

      {ranked.length ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <caption className="sr-only">Fan Vote leaderboard</caption>
            <thead className="bg-ink text-bg font-display text-base tracking-wide">
              <tr>
                <th scope="col" className="px-4 py-2 text-right">Rank</th>
                <th scope="col" className="px-4 py-2 text-left">Character</th>
                <th scope="col" className="px-4 py-2 text-right">Fan score</th>
                <th scope="col" className="px-4 py-2 text-right">Votes</th>
                <th scope="col" className="px-4 py-2 text-right">Power Index rank</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {ranked.map(({ c, v }, i) => {
                const diff = v.entry.rank != null ? v.entry.rank - v.entry.fan_rank! : null;
                return (
                  <tr key={c.id} className="hover:bg-raised">
                    <td className={`font-display px-4 py-2 text-right text-2xl tabular ${i < 3 ? 'text-accent' : ''}`}>{v.entry.fan_rank}</td>
                    <td className="px-4 py-2">
                      <Link href={`/c/${c.slug}`} className="flex items-center gap-3 hover:underline">
                        <Avatar name={c.name} src={c.image_url} size={36} eager={i < 10} />
                        <span><span className="block font-bold">{c.name}</span><span className="block text-xs text-muted">{c.universe.name}</span></span>
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular">
                      <span className="font-display text-xl">{Math.round(v.entry.fan_mu!)}</span>
                      <span className="block text-xs text-muted">{Math.round(v.entry.fan_low!)}–{Math.round(v.entry.fan_high!)}</span>
                    </td>
                    <td className="px-4 py-2 text-right tabular">{v.entry.fan_n}</td>
                    <td className="px-4 py-2 text-right tabular">
                      {v.entry.rank ?? '–'}
                      {diff != null && diff !== 0 && (
                        <span className="block text-xs text-muted">{diff > 0 ? `fans rate ${diff} higher` : `fans rate ${-diff} lower`}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card space-y-3 p-6">
          <p className="font-display text-3xl tracking-wide">Not enough votes yet</p>
          <p className="text-muted">Characters appear here once they have {MIN} votes. {totalVotes ? `${totalVotes} votes so far.` : ''}</p>
          <Link href="/vote" className="btn-primary">Vote on fights</Link>
        </div>
      )}

      {waiting.length > 0 && (
        <section aria-labelledby="waiting" className="space-y-3">
          <h2 id="waiting" className="text-3xl">Needs more votes</h2>
          <ul className="flex flex-wrap gap-2">
            {waiting.map(({ c, v }) => (
              <li key={c.id}>
                <Link href={`/c/${c.slug}`} className="chip gap-2 py-1 hover:bg-raised">
                  {c.name}<span className="text-muted">{v.entry.fan_n ?? 0}/{MIN}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
