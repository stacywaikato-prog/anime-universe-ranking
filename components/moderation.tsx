'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';

export function FeatReview({ id }: { id: number }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const act = async (approve: boolean) => {
    const { error } = await supabaseBrowser().rpc('review_feat', {
      p_id: id, p_approve: approve, p_value_index: approve ? Number(value) : null, p_note: note || null,
    });
    if (error) setErr(error.message); else router.refresh();
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="space-y-1"><span className="label">Power Index</span>
        <input className="input w-28" type="number" min={0} max={100} step={0.5} value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <label className="flex-1 space-y-1"><span className="label">Note</span>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button type="button" className="btn-primary" disabled={!value} onClick={() => act(true)}>Approve</button>
      <button type="button" className="btn-ghost" onClick={() => act(false)}>Reject</button>
      {err && <p className="w-full text-sm text-bad" role="alert">{err}</p>}
    </div>
  );
}

export function AlertActions({ id }: { id: number }) {
  const router = useRouter();
  const act = async (confirm: boolean) => {
    const { error } = await supabaseBrowser().rpc('resolve_brigade_alert', { p_id: id, p_confirm: confirm });
    if (!error) router.refresh();
  };
  return (
    <div className="flex gap-2">
      <button type="button" className="btn-primary" onClick={() => act(true)}>Confirm brigade</button>
      <button type="button" className="btn-ghost" onClick={() => act(false)}>Clear, count votes</button>
    </div>
  );
}
