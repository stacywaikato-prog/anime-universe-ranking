'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';

type Kind = 'takedown' | 'bug' | 'other';
const KINDS: [Kind, string][] = [
  ['takedown', 'Copyright or takedown request'],
  ['bug', 'Something is broken'],
  ['other', 'Something else'],
];
const HINT: Record<Kind, string> = {
  takedown: 'Say what you want removed (a link to the page helps) and what you hold the rights to. We usually act within 48 hours.',
  bug: 'Say what you were doing, what you expected and what happened instead. Your phone or browser helps too.',
  other: 'Questions, ideas or a character you think is missing.',
};

export function ContactForm({ initialKind = 'other' }: { initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [err, setErr] = useState<string | null>(null);

  if (state === 'sent') {
    return (
      <div className="caption-box p-5" role="status">
        <p className="font-bold">Message sent.</p>
        <p className="text-sm">We&apos;ll reply to the email you gave. Takedown requests are handled first.</p>
      </div>
    );
  }

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState('sending'); setErr(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, ...Object.fromEntries(f.entries()) }),
      });
      if (res.ok) { setState('sent'); return; }
      const j = await res.json().catch(() => ({}));
      setErr(j.error ?? 'Your message could not be sent. Try again in a few minutes.');
    } catch {
      setErr('You look offline. Check your connection and try again.');
    }
    setState('idle');
  };

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <fieldset className="space-y-2">
        <legend className="label mb-1">What&apos;s it about?</legend>
        {KINDS.map(([k, label]) => (
          <label key={k} className="flex items-center gap-2">
            <input type="radio" name="kind_choice" checked={kind === k} onChange={() => setKind(k)} />
            {label}
          </label>
        ))}
        <p className="text-sm text-muted">{HINT[kind]}</p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1"><span className="label">Your name (optional)</span>
          <input className="input" name="name" maxLength={100} autoComplete="name" /></label>
        <label className="space-y-1"><span className="label">Email for our reply</span>
          <input className="input" name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      </div>
      <label className="block space-y-1"><span className="label">Page link (optional)</span>
        <input className="input" name="page" maxLength={500} placeholder="https://anime-power-index.vercel.app/c/…" /></label>
      <label className="block space-y-1"><span className="label">Message</span>
        <textarea className="input min-h-36" name="message" required minLength={10} maxLength={4000} /></label>
      {/* Left empty by people; bots fill it in. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {err && <p className="text-sm text-bad" role="alert">{err}</p>}
      <button type="submit" className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send message'}</button>
      <p className="text-xs text-faint">Only moderators see your email. It&apos;s used to reply and nothing else.</p>
    </form>
  );
}

export function ContactActions({ id }: { id: number }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const done = async () => {
    const { error } = await supabaseBrowser().rpc('set_contact_status', { p_id: id, p_status: 'done' });
    if (error) setErr(error.message); else router.refresh();
  };
  return (
    <span className="flex items-center gap-2">
      <button type="button" className="btn-ghost" onClick={done}>Mark done</button>
      {err && <span className="text-sm text-bad" role="alert">{err}</span>}
    </span>
  );
}
