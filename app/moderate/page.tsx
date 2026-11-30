import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AlertActions, FeatReview } from '@/components/moderation';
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
  const name = new Map(roster.characters.flatMap((c) => c.versions.map((v) => [v.id, `${c.name} (${v.label})`] as const)));
  const evidence = new Map(roster.characters.flatMap((c) => c.versions.map((v) => [v.id, v.entry.dimensions] as const)));

  return (
    <div className="space-y-10">
      <h1 className="text-3xl font-bold tracking-tight">Moderation</h1>

      <section>
        <h2 className="mb-1 text-xl font-semibold">Evidence queue ({feats?.length ?? 0})</h2>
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
        <h2 className="mb-1 text-xl font-semibold">Vote spikes ({alerts?.length ?? 0})</h2>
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
        <h2 className="mb-3 text-xl font-semibold">Reports ({reports?.length ?? 0})</h2>
        <ul className="space-y-2 text-sm">
          {(reports ?? []).map((r) => <li key={r.id} className="card p-3">{r.target_type} {r.target_id}: {r.reason}</li>)}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Recent actions</h2>
        <ul className="card divide-y divide-line text-sm">
          {(actions ?? []).map((a, i) => (
            <li key={i} className="px-4 py-2 text-muted">{a.created_at.slice(0, 16)} · {a.action} · {a.target_type} {a.target_id}{a.reason ? ` · ${a.reason}` : ''}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
