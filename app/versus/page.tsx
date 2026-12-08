import type { Metadata } from 'next';
import Link from 'next/link';
import { BoardTabs } from '@/components/board-tabs';
import { UserAvatar } from '@/components/nav';
import { IS_LIVE } from '@/lib/config';
import type { Agreement, Comparison, RankOwner } from '@/lib/social';
import { compareRankings, getMyHandle } from '@/lib/social-server';

export const metadata: Metadata = {
  title: 'Compare rankings',
  description: 'Put your anime power ranking next to a friend’s and see how much you agree.',
};

type SP = Promise<{ a?: string; b?: string }>;
const clean = (h?: string) => (h ?? '').trim().replace(/^@/, '').slice(0, 24);

function Player({ p, crowd, side }: { p: RankOwner; crowd: Agreement; side: 'a' | 'b' }) {
  const name = p.display_name || p.handle;
  return (
    <div className={`flex flex-col items-center gap-2 text-center ${side === 'a' ? 'sm:items-start sm:text-left' : 'sm:items-end sm:text-right'}`}>
      <Link href={`/u/${p.handle}/ranking`} className={`shadow-[5px_5px_0_var(--color-shadow)] ${side === 'a' ? 'ring-4 ring-accent' : 'ring-4 ring-ink'}`}>
        <UserAvatar src={p.avatar_url} name={name} size={96} />
      </Link>
      <Link href={`/u/${p.handle}/ranking`} className="font-display text-3xl tracking-wide hover:underline">{name}</Link>
      <p className="text-sm text-muted">{p.votes} {p.votes === 1 ? 'vote' : 'votes'}</p>
      <p className="text-sm">
        {crowd.agreement != null ? <><b>{crowd.agreement}%</b> in line with the crowd</> : <span className="text-muted">Not enough votes to compare with the crowd</span>}
      </p>
    </div>
  );
}

function Bar({ rank, total, side }: { rank: number | null; total: number; side: 'a' | 'b' }) {
  if (rank == null) return <span className="text-xs text-muted">Not voted</span>;
  const pct = total > 1 ? 100 - ((rank - 1) / (total - 1)) * 85 : 100;
  return (
    <span className={`flex items-center gap-2 ${side === 'a' ? 'flex-row-reverse' : ''}`}>
      <span className="font-display w-8 text-xl tabular">{rank}</span>
      <span className={`flex h-3 flex-1 border-2 border-ink ${side === 'a' ? 'justify-end' : ''}`} aria-hidden>
        <span className={side === 'a' ? 'bg-accent' : 'bg-ink'} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

export default async function Versus({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const me = await getMyHandle().catch(() => null);
  const a = clean(sp.a) || me || '';
  const b = clean(sp.b);
  const cmp: Comparison | null = IS_LIVE && a && b ? await compareRankings(a, b) : null;

  const form = (
    <form className="card grid gap-3 p-4 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-end" action="/versus">
      <label className="space-y-1"><span className="font-bold">Player 1</span>
        <input className="input" name="a" defaultValue={a} placeholder="your handle" required pattern="@?[A-Za-z0-9_]{3,24}" /></label>
      <span className="font-display hidden pb-2 text-3xl text-accent sm:block" aria-hidden>VS</span>
      <label className="space-y-1"><span className="font-bold">Player 2</span>
        <input className="input" name="b" defaultValue={b} placeholder="a friend's handle" required pattern="@?[A-Za-z0-9_]{3,24}" /></label>
      <button className="btn-primary">Compare</button>
    </form>
  );

  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <h1 className="text-5xl sm:text-6xl">Compare rankings</h1>
        <BoardTabs current="compare" />
        <p className="max-w-3xl text-muted">
          Everyone gets their own ranking from their votes. Put two side by side to see where you agree and where you&apos;d fight about it.
          Handles are on each profile, after the @.
        </p>
      </header>

      {form}

      {!IS_LIVE ? (
        <p className="caption-box">Comparisons need the live site.</p>
      ) : !a || !b ? (
        <p className="text-muted">{me ? 'Enter a friend’s handle to compare with them.' : <>Enter two handles, or <Link className="link" href="/signin?next=/versus">sign in</Link> to compare with yourself.</>}</p>
      ) : !cmp ? (
        <p className="caption-box" role="alert">We couldn&apos;t find one of those handles, or that person keeps their ranking private.</p>
      ) : (
        <>
          <section aria-label="Head to head" className="card grid items-center gap-6 p-6 sm:grid-cols-[1fr_auto_1fr]">
            <Player p={cmp.a} crowd={cmp.a_vs_crowd} side="a" />
            <div className="text-center">
              {cmp.together.agreement != null ? (
                <>
                  <p className="font-display text-7xl leading-none text-accent [-webkit-text-stroke:2px_var(--color-ink)] [paint-order:stroke_fill]">{cmp.together.agreement}%</p>
                  <p className="mt-1 font-bold">agreement</p>
                  <p className="text-xs text-muted">over {cmp.together.shared} characters you both ranked</p>
                </>
              ) : (
                <>
                  <p className="font-display text-5xl leading-none">VS</p>
                  <p className="mt-2 max-w-[14rem] text-sm text-muted">Vote on more of the same characters to see how much you agree.</p>
                </>
              )}
            </div>
            <Player p={cmp.b} crowd={cmp.b_vs_crowd} side="b" />
          </section>

          {(() => {
            const fights = cmp.rows.filter((r) => r.gap != null && r.gap > 0).sort((x, y) => y.gap! - x.gap!).slice(0, 5);
            return fights.length ? (
              <section aria-labelledby="clash" className="space-y-3">
                <h2 id="clash" className="text-3xl">Biggest disagreements</h2>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {fights.map((r) => (
                    <li key={r.slug} className="card p-3">
                      <Link href={`/c/${r.slug}`} className="block font-bold hover:underline">{r.name}</Link>
                      <p className="text-sm">
                        <span className="font-bold text-accent">#{r.a_rank}</span> vs <span className="font-bold">#{r.b_rank}</span>
                      </p>
                      <p className="text-xs text-muted">{r.gap} places apart</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null;
          })()}

          <section aria-labelledby="side" className="space-y-3">
            <h2 id="side" className="text-3xl">Side by side</h2>
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <caption className="sr-only">Each character&apos;s rank for both players</caption>
                <thead className="bg-ink text-bg font-display text-base tracking-wide">
                  <tr>
                    <th scope="col" className="w-[32%] px-4 py-2 text-right">{cmp.a.display_name || cmp.a.handle}</th>
                    <th scope="col" className="px-4 py-2 text-center">Character</th>
                    <th scope="col" className="w-[32%] px-4 py-2 text-left">{cmp.b.display_name || cmp.b.handle}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {(() => {
                    const ta = cmp.rows.filter((r) => r.a_rank != null).length, tb = cmp.rows.filter((r) => r.b_rank != null).length;
                    return cmp.rows.map((r) => (
                      <tr key={r.slug} className={r.gap != null && r.gap >= 5 ? 'bg-caption/25' : 'hover:bg-raised'}>
                        <td className="px-4 py-2"><Bar rank={r.a_rank} total={ta} side="a" /></td>
                        <td className="px-4 py-2">
                          <Link href={`/c/${r.slug}`} className="flex flex-col items-center gap-1 text-center hover:underline">
                            <span className="block h-11 w-9 overflow-hidden border-2 border-ink bg-raised">
                              {r.image_url && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={r.image_url} alt="" className="h-full w-full object-cover object-top" />
                              )}
                            </span>
                            <span className="font-bold leading-tight">{r.name}</span>
                          </Link>
                        </td>
                        <td className="px-4 py-2"><Bar rank={r.b_rank} total={tb} side="b" /></td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-faint">Agreement counts every pair of characters you both ranked and checks you put them in the same order. Highlighted rows are 5 or more places apart.</p>
          </section>
        </>
      )}
    </div>
  );
}
