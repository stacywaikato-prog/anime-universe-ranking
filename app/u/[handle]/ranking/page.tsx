import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { UserAvatar } from '@/components/nav';
import { IS_LIVE } from '@/lib/config';
import { getMyHandle, getVoteRanking } from '@/lib/social-server';

type Params = Promise<{ handle: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { handle } = await params;
  return { title: `@${handle}'s ranking`, description: `The anime power ranking @${handle} built from their own votes.` };
}

export default async function PersonalRanking({ params }: { params: Params }) {
  const { handle } = await params;
  if (!IS_LIVE) return <p className="text-muted">Personal rankings need the live site.</p>;
  const [r, me] = await Promise.all([getVoteRanking(handle), getMyHandle().catch(() => null)]);
  if (!r) notFound();
  const name = r.display_name || r.handle;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="shadow-[5px_5px_0_var(--color-shadow)]"><UserAvatar src={r.avatar_url} name={name} size={96} /></div>
        <div className="space-y-2">
          <h1 className="text-5xl break-words sm:text-6xl">{r.is_owner ? 'Your ranking' : `${name}'s ranking`}</h1>
          <p className="text-muted">Built only from {r.is_owner ? 'your' : 'their'} {r.votes} {r.votes === 1 ? 'vote' : 'votes'}. Every vote moves it straight away.</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link className="btn-ghost" href={`/u/${r.handle}`}>Profile</Link>
            {me && !r.is_owner && <Link className="btn-primary" href={`/versus?a=${me}&b=${r.handle}`}>Compare with me</Link>}
            {r.is_owner && <Link className="btn-primary" href="/vote">Vote on more fights</Link>}
            {r.is_owner && <Link className="btn-ghost" href="/versus">Compare with a friend</Link>}
          </div>
          {r.is_owner && r.private && <p className="caption-box text-sm">Your ranking is hidden from others. Change this on <Link className="link" href="/account">Edit profile</Link>.</p>}
        </div>
      </header>

      {r.rows.length ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <caption className="sr-only">{name}&apos;s ranking from their votes</caption>
            <thead className="bg-ink text-bg font-display text-base tracking-wide">
              <tr>
                <th scope="col" className="px-4 py-2 text-right">Rank</th>
                <th scope="col" className="px-4 py-2 text-left">Character</th>
                <th scope="col" className="px-4 py-2 text-right">Rating</th>
                <th scope="col" className="px-4 py-2 text-right">Won / lost / tied</th>
                <th scope="col" className="px-4 py-2 text-right">Fan Vote rank</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {r.rows.map((x) => (
                <tr key={x.slug} className="hover:bg-raised">
                  <td className={`font-display px-4 py-2 text-right text-2xl tabular ${x.rank <= 3 ? 'text-accent' : ''}`}>{x.rank}</td>
                  <td className="px-4 py-2">
                    <Link href={`/c/${x.slug}`} className="flex items-center gap-3 hover:underline">
                      <span className="block h-11 w-9 shrink-0 overflow-hidden border-2 border-ink bg-raised">
                        {x.image_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={x.image_url} alt="" className="h-full w-full object-cover object-top" />
                        )}
                      </span>
                      <span><span className="block font-bold">{x.name}</span><span className="block text-xs text-muted">{x.universe}</span></span>
                    </Link>
                  </td>
                  <td className="font-display px-4 py-2 text-right text-xl tabular">{Math.round(x.rating)}</td>
                  <td className="px-4 py-2 text-right tabular">{x.wins} / {x.losses} / {x.ties}</td>
                  <td className="px-4 py-2 text-right tabular">{x.fan_rank ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card space-y-3 p-6">
          <p className="font-display text-3xl tracking-wide">No votes yet</p>
          <p className="text-muted">{r.is_owner ? 'Vote on a few fights and your ranking builds itself.' : `${name} hasn't voted yet.`}</p>
          {r.is_owner && <Link className="btn-primary" href="/vote">Start voting</Link>}
        </div>
      )}
      <p className="text-xs text-faint">Ratings start at 1000 and move with each fight, like chess ratings. Only fights {r.is_owner ? 'you' : 'they'} voted on count.</p>
    </div>
  );
}
