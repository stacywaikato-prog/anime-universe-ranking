import type { Metadata } from 'next';
import Link from 'next/link';
import { BoardTabs } from '@/components/board-tabs';
import { Tip } from '@/components/tooltip';
import { Avatar } from '@/components/ui';
import { getRoster } from '@/lib/repo';
import { getMyHandle } from '@/lib/social-server';

export const metadata: Metadata = {
  title: 'Fan Vote leaderboard',
  description: 'Anime characters ranked purely by fan votes on head-to-head fights. Updated every hour.',
};

const MIN = 5;
const FAN_TIP = 'Strength from fan votes only, with no canon evidence. The small numbers are the likely range.';
const PI_TIP = 'Where the main Top 100 (evidence plus votes) ranks this fighter, and how fans differ.';

type V = { entry: { rank?: number | null; fan_rank?: number | null } };
/** Main Top 100 rank, and how far fans move the fighter from it. */
function Diff({ v, rankedByFans, inline = false }: { v: V; rankedByFans: boolean; inline?: boolean }) {
  const rank = v.entry.rank;
  const diff = rankedByFans && rank != null ? rank - v.entry.fan_rank! : null;
  const note = diff ? (diff > 0 ? `fans rate ${diff} higher` : `fans rate ${-diff} lower`) : null;
  if (inline) return <>Top 100: #{rank ?? '–'}{note ? `, ${note}` : ''}</>;
  return <>#{rank ?? '–'}{note && <span className="block text-xs text-muted">{note}</span>}</>;
}

export default async function FanBoard() {
  const [roster, me] = await Promise.all([getRoster(), getMyHandle().catch(() => null)]);
  const all = roster.characters
    .filter((c) => c.is_combatant)
    .map((c) => ({ c, v: c.versions.find((v) => v.is_default)! }))
    .filter(({ v }) => v);
  const ranked = all.filter(({ v }) => v.entry.fan_rank != null).sort((a, b) => a.v.entry.fan_rank! - b.v.entry.fan_rank!);
  const waiting = all.filter(({ v }) => v.entry.fan_rank == null).sort((a, b) => (b.v.entry.fan_n ?? 0) - (a.v.entry.fan_n ?? 0));
  const totalVotes = Math.round(all.reduce((n, { v }) => n + (v.entry.fan_n ?? 0), 0) / 2);
  const rows = [...ranked.map((x) => ({ ...x, rankedByFans: true })), ...waiting.map((x) => ({ ...x, rankedByFans: false }))];

  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <h1 className="text-5xl sm:text-6xl">Fan Vote</h1>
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

      <p className="text-sm text-muted" role="status">
        {all.length} fighters · {ranked.length} ranked by fans so far · {totalVotes} votes counted
      </p>

      {/* Table on wide screens: fan-ranked fighters first, then those still collecting votes */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">Fan Vote leaderboard</caption>
          <thead className="bg-ink text-bg font-display text-base tracking-wide">
            <tr>
              <th scope="col" className="px-4 py-3 text-right">#</th>
              <th scope="col" className="px-2 py-3 text-left">Character</th>
              <th scope="col" className="px-2 py-3 text-right"><Tip id="tip-fan" label="Fan score" tip={FAN_TIP} /></th>
              <th scope="col" className="px-2 py-3 text-right">Votes</th>
              <th scope="col" className="px-4 py-3 text-right"><Tip id="tip-pi" label="Power Index" tip={PI_TIP} align="right" /></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map(({ c, v, rankedByFans }, i) => (
              <tr key={c.id} className="hover:bg-raised">
                <td className={`font-display px-4 py-2 text-right text-2xl tabular ${rankedByFans && i < 3 ? 'text-accent' : ''}`}>
                  {rankedByFans ? v.entry.fan_rank : <span className="text-base text-muted">–</span>}
                </td>
                <td className="px-2 py-2">
                  <Link href={`/c/${c.slug}`} className="flex items-center gap-3 hover:underline">
                    <Avatar name={c.name} src={c.image_url} size={36} eager={i < 6} />
                    <span className="min-w-0"><span className="block truncate font-bold">{c.name}</span><span className="block truncate text-xs text-muted">{c.universe.name}</span></span>
                  </Link>
                </td>
                <td className="px-2 py-2 text-right tabular">
                  {rankedByFans ? (
                    <>
                      <span className="font-display text-xl">{Math.round(v.entry.fan_mu!)}</span>
                      <span className="block text-xs text-muted">{Math.round(v.entry.fan_low!)}–{Math.round(v.entry.fan_high!)}</span>
                    </>
                  ) : <span className="text-xs text-muted">Needs {MIN - (v.entry.fan_n ?? 0)} more</span>}
                </td>
                <td className="px-2 py-2 text-right tabular">{v.entry.fan_n ?? 0}</td>
                <td className="px-4 py-2 text-right tabular"><Diff v={v} rankedByFans={rankedByFans} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cards on phones */}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted md:hidden">
        <Tip id="tip-fan-m" label="Fan score" tip={FAN_TIP} align="left" />
        <Tip id="tip-pi-m" label="Power Index" tip={PI_TIP} />
      </p>
      <ol className="space-y-2 md:hidden">
        {rows.map(({ c, v, rankedByFans }) => (
          <li key={c.id}>
            <Link href={`/c/${c.slug}`} className="card flex items-center gap-3 p-3">
              <span className="w-6 text-right text-sm font-semibold tabular text-muted">{rankedByFans ? v.entry.fan_rank : '–'}</span>
              <Avatar name={c.name} src={c.image_url} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block truncate text-xs text-faint">{c.universe.name}</span>
                <span className="mt-1 block text-xs text-muted"><Diff v={v} rankedByFans={rankedByFans} inline /></span>
              </span>
              <span className="text-right">
                {rankedByFans ? (
                  <>
                    <span className="block text-lg font-semibold tabular">{Math.round(v.entry.fan_mu!)}</span>
                    <span className="block text-xs text-faint tabular">{v.entry.fan_n} votes</span>
                  </>
                ) : (
                  <span className="block text-xs text-muted tabular">{v.entry.fan_n ?? 0}/{MIN} votes</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ol>

      {waiting.length > 0 && (
        <p className="text-sm text-muted">
          Fighters marked – need {MIN} fan votes before they get a fan rank. <Link className="link" href="/vote">Vote on fights</Link> to fill the board.
        </p>
      )}
    </div>
  );
}
