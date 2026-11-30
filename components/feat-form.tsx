'use client';
import Link from 'next/link';
import { useState } from 'react';
import { NeedsSignIn, submitFeat } from '@/lib/client';
import { DIMENSIONS, DIMENSION_LABELS, type Dimension } from '@/lib/types';

export function FeatForm({ versionId, live }: { versionId: number; live: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'signin'>('idle');
  const [error, setError] = useState<string | null>(null);

  if (!live) return <p className="mt-3 text-xs text-faint">Evidence submissions open on the live site.</p>;
  if (state === 'sent') return <p className="mt-3 text-sm text-good" role="status">Thanks. A moderator will check the source before it counts.</p>;
  if (state === 'signin') return <p className="mt-3 text-sm"><Link className="link" href="/signin">Sign in</Link> to submit evidence.</p>;
  if (!open) return <button type="button" className="btn-ghost mt-3" onClick={() => setOpen(true)}>Submit a feat</button>;

  return (
    <form className="card mt-3 grid gap-3 p-4 sm:grid-cols-2" onSubmit={async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget);
      setState('sending'); setError(null);
      try {
        await submitFeat({
          version_id: versionId, dimension: f.get('dimension') as Dimension,
          description: String(f.get('description')), source_ref: String(f.get('source_ref')),
          source_url: String(f.get('source_url') ?? ''),
        });
        setState('sent');
      } catch (e) {
        if (e instanceof NeedsSignIn) setState('signin');
        else { setError(e instanceof Error ? e.message : 'Could not submit'); setState('idle'); }
      }
    }}>
      <label className="space-y-1"><span className="label">Dimension</span>
        <select name="dimension" className="input" required>
          {DIMENSIONS.map((d) => <option key={d} value={d}>{DIMENSION_LABELS[d]}</option>)}
        </select></label>
      <label className="space-y-1"><span className="label">Where in canon</span>
        <input name="source_ref" className="input" required minLength={2} maxLength={200} placeholder="Manga ch. 190, LN vol. 4" /></label>
      <label className="space-y-1 sm:col-span-2"><span className="label">What happens</span>
        <textarea name="description" className="input min-h-24" required minLength={10} maxLength={1000}
          placeholder="Describe the feat plainly. Moderators set the Power Index value." /></label>
      <label className="space-y-1 sm:col-span-2"><span className="label">Link (optional)</span>
        <input name="source_url" type="url" className="input" placeholder="https://" /></label>
      {error && <p className="text-sm text-bad sm:col-span-2" role="alert">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Submit for review'}</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
