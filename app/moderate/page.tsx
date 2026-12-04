import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ContactActions } from '@/components/contact';
import { AlertActions, BlockedWords, FeatReview } from '@/components/moderation';
import { IS_LIVE } from '@/lib/config';
import { getRoster, getViewer } from '@/lib/repo';
import { supabaseServer } from '@/lib/supabase/server';
import { DIMENSION_LABELS, type Dimension } from '@/lib/types';

export const metadata: Metadata = { title: 'Moderation', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Moderate() {
  if (!IS_LIVE) return <p className="text-muted">Moderation runs on the live site.</p>;
  const viewer = await getViewer();
  if (!viewer) redirect('/signin?next=/moderate');
  if (viewer.role === 'member') return <p className="text-muted">Moderators only.</p>;

  const db = await supabaseServer();
  const [{ data: feats }, { data: alerts }, { data: reports }, { data: actions }, roster] = await Promise.all([
    db.from('feats').select('id, version_id, dimension, description, source_ref, source_url, created_at')
      .eq('status', 'pending').order('created_at').limit(50),
    db.from('brigade_alerts').select('id, version_id, day, votes, baseline, z').eq('status', 'open').order('created_at'),
    db.from('reports').select('id, target_type, target_id, reason, created_at').eq('status', 'open').order('created_at').limit(50),
    db.from('moderation_actions').select('action, target_type, target_id, reason, created_at').order('created_at', { ascending: false }).limit(20),
    getRoster(),
  ]);
  const [{ data: errors }, { data: terms }, { data: contacts }] = await Promise.all([
    db.from('error_events').select('fingerprint, source, message, url, count, first_seen, last_seen').order('last_seen', { ascending: false }).limit(20),
    db.from('blocked_terms').select('term').order('term'),
    db.from('contact_requests').select('id, created_at, kind, name, email, message, page_url').eq('status', 'open').order('created_at').limit(50),
  ]);
  const name = new Map(roster.characters.flatMap((c) => c.versions.map((v) => [v.id, `${c.name} (${v.label})`] as const)));
  const postIds = (reports ?? []).filter((r) => r.target_type === 'forum_post').map((r) => Number(r.target_id)).filter(Number.isSafeInteger);
  const { data: posts } = postIds.length ? await db.from('forum_posts').select('id, thread_id').in('id', postIds) : { data: [] };
  const postThread = new Map((posts ?? []).map((p: { id: number; thread_id: number }) => [p.id, p.thread_id] as const));
  const evidence = new Map(roster.characters.flatMap((c) => c.versions.map((v) => [v.id, v.entry.dimensions] as const)));

  return (
    <div className="space-y-10">
      <h1 className="text-5xl sm:text-6xl">Moderation</h1>

      <section id="contact" className="scroll-mt-24">
        <h2 className="mb-1 text-xl">Messages ({contacts?.length ?? 0})</h2>
        <p className="mb-3 text-sm text-muted">From the Contact page. Takedown requests come first: remove the content, reply by email, then mark done.</p>
        {contacts?.length ? (
          <ul className="space-y-2 text-sm">
            {[...contacts].sort((a, b) => Number(b.kind === 'takedown') - Number(a.kind === 'takedown')).map((m) => (
              <li key={m.id} className="card space-y-2 p-4">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={`px-1.5 text-xs font-bold ${m.kind === 'takedown' ? 'bg-accent text-accent-ink' : 'bg-ink text-bg'}`}>
                    {m.kind === 'takedown' ? 'Takedown' : m.kind === 'bug' ? 'Bug' : 'Message'}</span>
                  <a className="link font-bold" href={`mailto:${m.email}`}>{m.name ? `${m.name} <${m.email}>` : m.email}</a>
                  <span className="text-xs text-muted">{new Date(m.created_at).toLocaleString('en-NZ')}</span>
                </p>
                <p className="whitespace-pre-wrap break-words">{m.message}</p>
                {m.page_url && <p className="text-xs text-muted break-all">Page: {m.page_url}</p>}
                <ContactActions id={m.id} />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No open messages.</p>}
      </section>

      <section>
        <h2 className="mb-1 text-xl">Evidence queue ({feats?.length ?? 0})</h2>
        <p className="mb-3 text-sm text-muted">Check the chapter or episode. Approve with the Power Index value the feat supports, or reject with a reason.</p>
        <ul className="space-y-3">
          {(feats ?? []).map((f) => (
            <li key={f.id} className="card space-y-2 p-4">
              <p className="font-semibold">{name.get(f.version_id)} · {DIMENSION_LABELS[f.dimension as Dimension]}</p>
              <p className="text-sm">{f.description}</p>
              <p className="text-xs text-faint">{f.source_ref}{f.source_url ? <> · <a className="link" href={f.source_url} rel="nofollow noopener ugc">source</a></> : null}
                {' '}· current evidence score {Math.round(evidence.get(f.version_id)?.[f.dimension as Dimension]?.power ?? 0)}</p>
              <FeatReview id={f.id} />
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-1 text-xl">Vote spikes ({alerts?.length ?? 0})</h2>
        <p className="mb-3 text-sm text-muted">Votes from new accounts and shared links that day are held back. Confirm to keep them out, or clear to count them.</p>
        <ul className="space-y-2">
          {(alerts ?? []).map((a) => (
            <li key={a.id} className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <span>{name.get(a.version_id)} · {a.day}: {a.votes} votes vs baseline {a.baseline.toFixed(1)} (z = {a.z.toFixed(1)})</span>
              <AlertActions id={a.id} />
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-xl">Reports ({reports?.length ?? 0})</h2>
        <ul className="space-y-2 text-sm">
          {(reports ?? []).map((r) => {
            const href = r.target_type === 'forum_thread' ? `/forum/t/${r.target_id}`
              : r.target_type === 'forum_post' && postThread.get(Number(r.target_id)) ? `/forum/t/${postThread.get(Number(r.target_id))}#post-${r.target_id}` : null;
            return (
              <li key={r.id} className="card p-3">
                {href ? <Link className="link" href={href}>{r.target_type.replace('_', ' ')} {r.target_id}</Link> : <span>{r.target_type} {r.target_id}</span>}: {r.reason}
              </li>
            );
          })}
        </ul>
      </section>

      <section id="errors" className="scroll-mt-24">
        <h2 className="mb-1 text-xl">Errors ({errors?.length ?? 0})</h2>
        <p className="mb-3 text-sm text-muted">Site errors from the last 30 days, newest first. Repeats are counted, not listed again.
          Alerts go to Discord when DISCORD_ALERT_WEBHOOK is set in Vercel.</p>
        {errors?.length ? (
          <ul className="card divide-y divide-rule text-sm">
            {errors.map((e) => (
              <li key={e.fingerprint} className="space-y-0.5 px-4 py-2">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="bg-ink px-1.5 text-xs font-bold text-bg">{e.source}</span>
                  <span className="font-bold break-all">{e.message}</span>
                </p>
                <p className="text-xs text-muted">{e.count}× · last {new Date(e.last_seen).toLocaleString('en-NZ')}{e.url ? ` · ${e.url}` : ''}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No errors. Nice.</p>}
      </section>

      <section>
        <h2 className="mb-1 text-xl">Blocked words</h2>
        <p className="mb-3 text-sm text-muted">Posts containing these whole words are refused with a message pointing to the rules. Hover a word to read it.</p>
        <BlockedWords initial={(terms ?? []).map((t) => t.term)} />
      </section>

      <section>
        <h2 className="mb-3 text-xl">Recent actions</h2>
        <ul className="card divide-y divide-rule text-sm">
          {(actions ?? []).map((a, i) => (
            <li key={i} className="px-4 py-2 text-muted">{a.created_at.slice(0, 16)} · {a.action} · {a.target_type} {a.target_id}{a.reason ? ` · ${a.reason}` : ''}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
